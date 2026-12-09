"""Feedback form: store every submission (with screenshots), then email it to the configured recipients (SMTP)."""
from __future__ import annotations

import logging
import mimetypes
import re
import smtplib
import uuid
from email.message import EmailMessage
from pathlib import Path

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import insert, update

from ..auth import User
from ..config import get_settings
from ..db import feedback, get_engine, utcnow

log = logging.getLogger(__name__)

IMAGE_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
MAX_IMAGES = 3
MAX_IMAGE_BYTES = 5 * 1024 * 1024


class InvalidAttachment(ValueError):
    pass


def check_attachments(files: list[tuple[str, bytes]]) -> list[tuple[str, bytes]]:
    if len(files) > MAX_IMAGES:
        raise InvalidAttachment(f"At most {MAX_IMAGES} screenshots can be attached")
    out = []
    for name, data in files:
        safe = re.sub(r"[^\w.\- ()]", "_", Path(name).name)[:100] or "screenshot.png"
        if Path(safe).suffix.lower() not in IMAGE_EXT:
            raise InvalidAttachment(f"{safe}: only image files (png, jpg, gif, webp) can be attached")
        if len(data) > MAX_IMAGE_BYTES:
            raise InvalidAttachment(f"{safe}: larger than {MAX_IMAGE_BYTES // (1024 * 1024)} MB")
        out.append((safe, data))
    return out


def build_message(data: dict, user: User, feedback_id: str, files: list[tuple[str, bytes]]) -> EmailMessage:
    s = get_settings()
    msg = EmailMessage()
    msg["Subject"] = f"[AOT Engineering Hub] {data['category']} ({data['severity']}): {data['summary']}"
    msg["From"] = s.smtp_from or s.smtp_user
    msg["To"] = ", ".join(s.feedback_recipients)
    if data["contactEmail"]:
        msg["Reply-To"] = data["contactEmail"]
    msg.set_content("\n".join([
        f"Type:        {data['category']}",
        f"Severity:    {data['severity']}",
        f"Page/area:   {data['page'] or '-'}",
        f"Summary:     {data['summary']}",
        *(["", "Details:", data["description"]] if data["description"] else []),
        "",
        f"Reported by: {user.name} <{user.email}>",
        f"Contact:     {data['contactEmail'] or user.email}",
        f"URL:         {data['url'] or '-'}",
        f"Browser:     {data['userAgent'] or '-'}",
        f"Screenshots: {len(files)}",
        f"Reference:   {feedback_id}",
    ]))
    for name, content in files:
        mime = (mimetypes.guess_type(name)[0] or "image/png").split("/")
        msg.add_attachment(content, maintype=mime[0], subtype=mime[1], filename=name)
    return msg


def _send(msg: EmailMessage) -> None:
    s = get_settings()
    with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=15) as smtp:
        if s.smtp_starttls:
            smtp.starttls()
        if s.smtp_user:
            smtp.login(s.smtp_user, s.smtp_password)
        smtp.send_message(msg)


async def submit_feedback(data: dict, files: list[tuple[str, bytes]], user: User) -> dict:
    s = get_settings()
    files = check_attachments(files)
    fid = str(uuid.uuid4())
    if files:
        folder = s.upload_dir / "feedback" / fid
        folder.mkdir(parents=True, exist_ok=True)
        for name, content in files:
            (folder / name).write_bytes(content)
    async with get_engine().begin() as conn:
        await conn.execute(insert(feedback).values(
            id=fid, created_at=utcnow(), user_name=user.name, user_email=user.email,
            contact_email=data["contactEmail"], category=data["category"], severity=data["severity"],
            page=data["page"], summary=data["summary"], description=data["description"], steps="",
            url=data["url"], user_agent=data["userAgent"], emailed=0))
    emailed = False
    if s.smtp_host and s.feedback_recipients:
        try:
            await run_in_threadpool(_send, build_message(data, user, fid, files))
            emailed = True
            async with get_engine().begin() as conn:
                await conn.execute(update(feedback).where(feedback.c.id == fid).values(emailed=1))
        except Exception:
            log.exception("Could not email feedback %s", fid)
    else:
        log.warning("SMTP_HOST is not set: feedback %s was stored but not emailed", fid)
    return {"id": fid, "emailed": emailed}
