from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import and_, select

from ..auth import User, get_current_user
from ..db import documents, get_engine, projects
from ..services.export import MEDIA, ExportRequest, image_ids, render, safe_file_name
from ..services.preview import pdf_page_png
from ..services.projects import _audit

router = APIRouter(prefix="/projects/{project_id}/export", tags=["export"])


def _rasterize_pdfs(images: dict[str, Path]) -> dict[str, Path]:
    """A PDF floor layout is exported as its first page, rendered to PNG (cached next to the upload)."""
    out: dict[str, Path] = {}
    for doc_id, path in images.items():
        if path.suffix.lower() == ".pdf":
            try:
                pdf_page_png(path, 0)
                path = path.with_name(f"{path.name}.pages") / "0.png"
            except Exception:
                continue
        out[doc_id] = path
    return out


@router.post("")
async def export_document(project_id: str, body: ExportRequest, user: User = Depends(get_current_user)):
    ids = image_ids(body)
    async with get_engine().connect() as conn:
        live = (await conn.execute(select(projects.c.deleted_at).where(projects.c.id == project_id))).first()
        if live is None or live[0] is not None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
        rows = (await conn.execute(select(documents.c.id, documents.c.storage_path).where(and_(
            documents.c.project_id == project_id, documents.c.id.in_(ids),
            documents.c.deleted_at.is_(None))))).all() if ids else []
    images = {r.id: Path(r.storage_path) for r in rows if Path(r.storage_path).exists()}
    images = await run_in_threadpool(_rasterize_pdfs, images)
    data = await run_in_threadpool(render, body, images)
    file_name = safe_file_name(body.fileName, body.format)
    async with get_engine().begin() as conn:
        await _audit(conn, project_id, user, "exported", body.kind, "", f"{body.format.upper()}: {file_name}")
    return Response(content=data, media_type=MEDIA[body.format],
                    headers={"Content-Disposition": f'attachment; filename="{file_name}"'})
