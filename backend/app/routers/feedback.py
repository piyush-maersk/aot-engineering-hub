from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from ..auth import User, get_current_user
from ..services import feedback as feedback_svc

router = APIRouter(prefix="/feedback", tags=["feedback"])

Category = Literal["Bug / something is broken", "Difficult to use", "Missing or wrong data", "Slow performance", "Suggestion", "Other"]
Severity = Literal["Blocking my work", "Major", "Minor"]


@router.post("", status_code=201)
async def submit(
    category: Category = Form(...),
    severity: Severity = Form("Minor"),
    page: str = Form("", max_length=200),
    summary: str = Form(..., min_length=3, max_length=200),
    description: str = Form("", max_length=5000),
    contactEmail: str = Form("", max_length=200),
    url: str = Form("", max_length=500),
    userAgent: str = Form("", max_length=500),
    screenshots: list[UploadFile] = File(default=[]),
    user: User = Depends(get_current_user),
):
    files = [(f.filename or "screenshot.png", await f.read()) for f in screenshots if f.filename]
    data = {"category": category, "severity": severity, "page": page, "summary": summary, "description": description,
            "contactEmail": contactEmail, "url": url, "userAgent": userAgent}
    try:
        return await feedback_svc.submit_feedback(data, files, user)
    except feedback_svc.InvalidAttachment as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
