"""Read-only previews of uploaded source documents for the in-app viewer.

kind = "pdf"            -> page count; pages are served as PNG (…/pages/{n}) and the original via …/file
kind = "image"          -> the client shows the original file (GET …/file)
kind = "html"           -> .docx converted with mammoth (rendered in a sandboxed iframe by the client)
kind = "sheets"         -> .xlsx/.xlsm/.csv cell values per sheet (capped)
kind = "text"           -> .txt
kind = "unsupported"    -> download only
"""
from __future__ import annotations

import csv
import io
import warnings
from datetime import date, datetime
from pathlib import Path

MAX_ROWS = 400
MAX_COLS = 40
MAX_TEXT = 200_000
IMAGE_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"}


def _cell(v) -> str:
    if v is None:
        return ""
    if isinstance(v, datetime):
        return v.strftime("%d/%m/%Y") if v.time() == datetime.min.time() else v.strftime("%d/%m/%Y %H:%M")
    if isinstance(v, date):
        return v.strftime("%d/%m/%Y")
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def _trim(rows: list[list[str]]) -> list[list[str]]:
    while rows and not any(rows[-1]):
        rows.pop()
    width = max((max((i + 1 for i, c in enumerate(r) if c), default=0) for r in rows), default=0)
    return [r[:width] for r in rows]


def _sheets_xlsx(path: Path) -> dict:
    import openpyxl
    warnings.filterwarnings("ignore", module="openpyxl")
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    sheets, truncated = [], False
    for ws in wb.worksheets:
        rows = []
        for i, r in enumerate(ws.iter_rows(values_only=True)):
            if i >= MAX_ROWS:
                truncated = True
                break
            rows.append([_cell(v) for v in r[:MAX_COLS]])
        sheets.append({"name": ws.title, "rows": _trim(rows)})
    wb.close()
    return {"kind": "sheets", "sheets": sheets, "truncated": truncated}


def _sheets_csv(path: Path) -> dict:
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    rows = [r[:MAX_COLS] for r in csv.reader(io.StringIO(text))]
    return {"kind": "sheets", "sheets": [{"name": path.stem, "rows": rows[:MAX_ROWS]}],
            "truncated": len(rows) > MAX_ROWS}


def _html_docx(path: Path) -> dict:
    import mammoth
    with path.open("rb") as f:
        result = mammoth.convert_to_html(f)
    return {"kind": "html", "html": result.value}


def pdf_page_count(path: Path) -> int:
    import pypdfium2 as pdfium
    pdf = pdfium.PdfDocument(str(path))
    try:
        return len(pdf)
    finally:
        pdf.close()


def pdf_page_png(path: Path, page: int) -> bytes:
    """Render one PDF page to PNG (cached next to the upload) so the viewer works without a browser PDF plugin."""
    cache = path.with_name(f"{path.name}.pages") / f"{page}.png"
    if cache.exists():
        return cache.read_bytes()
    import pypdfium2 as pdfium
    pdf = pdfium.PdfDocument(str(path))
    try:
        if not 0 <= page < len(pdf):
            raise IndexError(page)
        image = pdf[page].render(scale=1.6).to_pil()
    finally:
        pdf.close()
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    cache.parent.mkdir(exist_ok=True)
    cache.write_bytes(buf.getvalue())
    return buf.getvalue()


def preview(path: Path, filename: str) -> dict:
    ext = Path(filename).suffix.lower()
    try:
        if ext == ".pdf":
            return {"kind": "pdf", "pages": pdf_page_count(path)}
        if ext in IMAGE_EXT:
            return {"kind": "image"}
        if ext in (".xlsx", ".xlsm"):
            return _sheets_xlsx(path)
        if ext == ".csv":
            return _sheets_csv(path)
        if ext == ".docx":
            return _html_docx(path)
        if ext == ".txt":
            return {"kind": "text", "text": path.read_text(encoding="utf-8", errors="replace")[:MAX_TEXT]}
    except Exception as exc:  # corrupt / protected files
        return {"kind": "unsupported", "error": f"Preview failed: {exc.__class__.__name__}"}
    return {"kind": "unsupported"}
