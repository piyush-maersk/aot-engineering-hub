"""Render export documents (Word, PDF, Excel) from a resolved block model sent by the client.

The client resolves all template rules (numbering, appendix letters, placeholders, deviations) in
frontend/src/domain/exportModel.ts; this module only lays the blocks out following master prompt B12
(A4, 2 cm margins, Aptos/Arial, navy #002B45 headings, #A6A6A6 table borders, header fill #002B45).

Block types:
  heading   {text, level 1-3}
  paragraph {text, bold?, italic?}
  table     {columns?, widths?, rows: [{cells: [{text, label?, colspan?}], kind?: "sub"|"band"}]}
  image     {documentId, caption?}      floor layout (resolved to a file path by the caller)
  plan      {columns, widths, rows: [{band} | {cells, bar: {start, end, status}}], gantt: {start, weeks}}
"""
from __future__ import annotations

import io
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

ASSETS = Path(__file__).resolve().parents[1] / "assets"
LOGO = ASSETS / "maersk-logo.png"
NAVY = "002B45"
BORDER = "A6A6A6"
SUB_FILL = "DCEAF2"
BAND_FILL = "C7E7F4"
STATUS_FILL = {"Complete": "2E9E6A", "In Progress": "42B0D5", "Not Started": "9FD5EA",
               "Overdue": "D64545", "Not Applicable": "A6A6A6"}
RASTER_EXT = {".png", ".jpg", ".jpeg", ".gif"}
MAX_IMAGE_CM = 8.5  # keeps the floor layout, details table and timelines together on Page 1


class Section(BaseModel):
    name: str = "Sheet"
    blocks: list[dict] = Field(default_factory=list)


class ExportRequest(BaseModel):
    kind: Literal["workPackage", "milestonePlan", "deviations"]
    format: Literal["docx", "pdf", "xlsx"]
    fileName: str = Field(min_length=1, max_length=200)
    title: str = ""
    orientation: Literal["portrait", "landscape"] = "portrait"
    sections: list[Section] = Field(default_factory=list)


MEDIA = {
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pdf": "application/pdf",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


def safe_file_name(name: str, fmt: str) -> str:
    base = re.sub(r"\.(docx|pdf|xlsx)$", "", Path(name).name, flags=re.I)
    stem = re.sub(r"[^\w\-. ]", "_", base).strip(" .") or "export"
    return f"{stem[:150]}.{fmt}"


def image_ids(req: ExportRequest) -> set[str]:
    return {b["documentId"] for s in req.sections for b in s.blocks
            if b.get("type") == "image" and b.get("documentId")}


def week_starts(gantt: dict) -> list[date]:
    try:
        start = date.fromisoformat(gantt.get("start", ""))
    except ValueError:
        return []
    return [start + timedelta(days=7 * i) for i in range(max(0, min(int(gantt.get("weeks", 0)), 104)))]


def bar_weeks(bar: dict | None, weeks: list[date]) -> set[int]:
    if not bar or not weeks:
        return set()
    try:
        s = date.fromisoformat(bar.get("start") or bar.get("end"))
        e = date.fromisoformat(bar.get("end") or bar.get("start"))
    except (TypeError, ValueError):
        return set()
    if e < s:
        s, e = e, s
    return {i for i, w in enumerate(weeks) if w <= e and w + timedelta(days=6) >= s}


def gantt_rows(block: dict, weeks: list[date]) -> tuple[list[str], list[dict]]:
    """Header (day of month per week) and rows for the weekly timeline: a month row, then one row per activity."""
    columns = ["Activity"] + [w.strftime("%d") for w in weeks]
    months: list[dict] = [{"text": ""}]
    for i, w in enumerate(weeks):
        if i and w.month == weeks[i - 1].month:
            months[-1]["colspan"] += 1
        else:
            months.append({"text": w.strftime("%b %y"), "colspan": 1})
    rows: list[dict] = [{"kind": "sub", "cells": months}]
    for r in block.get("rows", []):
        if r.get("band"):
            rows.append({"band": r["band"]})
            continue
        filled = bar_weeks(r.get("bar"), weeks)
        fill = STATUS_FILL.get((r.get("bar") or {}).get("status", ""), "9FD5EA")
        label = r.get("label") or " ".join(c.get("text", "") for c in r.get("cells", [])[:2])
        rows.append({"cells": [{"text": label}] + [{"text": "", "fill": fill if i in filled else None} for i in range(len(weeks))]})
    return columns, rows


def render(req: ExportRequest, images: dict[str, Path]) -> bytes:
    if req.format == "docx":
        return _docx(req, images)
    if req.format == "pdf":
        return _pdf(req, images)
    return _xlsx(req, images)


# ----------------------------------------------------------------------------------------------- Word
def _docx(req: ExportRequest, images: dict[str, Path]) -> bytes:
    import docx
    from docx.enum.section import WD_ORIENT
    from docx.enum.table import WD_TABLE_ALIGNMENT
    from docx.enum.text import WD_BREAK, WD_TAB_ALIGNMENT
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt, RGBColor

    d = docx.Document()
    sec = d.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    if req.orientation == "landscape":
        sec.orientation = WD_ORIENT.LANDSCAPE
        sec.page_width, sec.page_height = Cm(29.7), Cm(21.0)
    for m in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(sec, m, Cm(2.0))
    usable = sec.page_width - sec.left_margin - sec.right_margin

    normal = d.styles["Normal"]
    normal.font.name = "Aptos"
    normal.element.rPr.rFonts.set(qn("w:eastAsia"), "Aptos")
    normal.font.size = Pt(10)
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.line_spacing = 1.0

    if LOGO.exists():
        sec.header.paragraphs[0].add_run().add_picture(str(LOGO), height=Cm(1.0))

    def field(run, code: str) -> None:
        for tag, text in (("begin", None), (None, code), ("end", None)):
            if tag:
                el = OxmlElement("w:fldChar")
                el.set(qn("w:fldCharType"), tag)
            else:
                el = OxmlElement("w:instrText")
                el.set(qn("xml:space"), "preserve")
                el.text = text
            run._r.append(el)

    fp = sec.footer.paragraphs[0]
    fp.paragraph_format.tab_stops.add_tab_stop(usable, alignment=WD_TAB_ALIGNMENT.RIGHT)
    for part in ("Classification: Internal\tPage ", "PAGE", " of ", "NUMPAGES"):
        r = fp.add_run()
        r.font.size = Pt(8)
        if part in ("PAGE", "NUMPAGES"):
            field(r, part)
        else:
            r.text = part

    def shade(cell, hex_fill: str) -> None:
        tc_pr = cell._tc.get_or_add_tcPr()
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), hex_fill)
        tc_pr.append(shd)

    def borders(table) -> None:
        tbl_pr = table._tbl.tblPr
        el = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            b = OxmlElement(f"w:{edge}")
            b.set(qn("w:val"), "single")
            b.set(qn("w:sz"), "4")
            b.set(qn("w:color"), BORDER)
            el.append(b)
        tbl_pr.append(el)

    def cell_text(cell, text: str, *, bold=False, color: str | None = None, size=9) -> None:
        cell.text = ""
        lines = (text or "").split("\n")
        p = cell.paragraphs[0]
        for i, line in enumerate(lines):
            run = p.add_run(line)
            run.font.size = Pt(size)
            run.bold = bold
            if color:
                run.font.color.rgb = RGBColor.from_string(color)
            if i < len(lines) - 1:
                run.add_break()
        p.paragraph_format.space_after = Pt(0)

    def add_table(columns: list[str], widths: list[float], rows: list[dict], small: bool = False) -> None:
        size = 7.5 if small else 9
        ncols = len(columns) or max((sum(int(c.get("colspan", 1)) for c in r.get("cells", [])) for r in rows), default=1)
        total_w = sum(widths) or ncols
        widths = widths if len(widths) == ncols else [total_w / ncols] * ncols
        t = d.add_table(rows=0, cols=ncols)
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        borders(t)
        if small:
            mar = OxmlElement("w:tblCellMar")
            for side in ("left", "right"):
                el = OxmlElement(f"w:{side}")
                el.set(qn("w:w"), "28")
                el.set(qn("w:type"), "dxa")
                mar.append(el)
            t._tbl.tblPr.append(mar)
        if columns:
            hdr = t.add_row().cells
            for i, c in enumerate(columns):
                cell_text(hdr[i], c, bold=True, color="FFFFFF", size=size)
                shade(hdr[i], NAVY)
        for r in rows:
            cells = t.add_row().cells
            if r.get("band"):
                merged = cells[0].merge(cells[-1])
                cell_text(merged, r["band"], bold=True, color=NAVY, size=size)
                shade(merged, BAND_FILL)
                continue
            col = 0
            for c in r.get("cells", []):
                span = max(1, int(c.get("colspan", 1)))
                target = cells[col] if span == 1 else cells[col].merge(cells[min(col + span, ncols) - 1])
                is_label = c.get("label") or r.get("kind") == "sub"
                cell_text(target, c.get("text", ""), bold=bool(is_label), color=NAVY if is_label else None, size=size)
                if r.get("kind") == "sub":
                    shade(target, SUB_FILL)
                if c.get("fill"):
                    shade(target, c["fill"])
                col += span
        for row in t.rows:
            for i, cell in enumerate(row.cells):
                cell.width = int(usable * widths[i] / total_w)

    def gantt_table(block: dict) -> None:
        weeks = week_starts(block.get("gantt", {}))
        if not weeks:
            return
        label_w = 26.0
        columns, rows = gantt_rows(block, weeks)
        add_table(columns, [label_w] + [(100 - label_w) / len(weeks)] * len(weeks), rows, small=True)

    first = True
    for section in req.sections:
        if not first:
            d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
        first = False
        for b in section.blocks:
            t = b.get("type")
            if t == "heading":
                level = int(b.get("level", 2))
                p = d.add_paragraph()
                run = p.add_run(b.get("text", ""))
                run.bold = True
                run.font.size = Pt({1: 16, 2: 13}.get(level, 11))
                run.font.color.rgb = RGBColor.from_string(NAVY)
                p.paragraph_format.space_before = Pt(6 if level > 1 else 0)
            elif t == "paragraph":
                p = d.add_paragraph()
                run = p.add_run(b.get("text", ""))
                run.bold = bool(b.get("bold"))
                run.italic = bool(b.get("italic"))
            elif t == "table":
                add_table(b.get("columns") or [], b.get("widths") or [], b.get("rows", []))
                d.add_paragraph()
            elif t == "image":
                path = images.get(b.get("documentId", ""))
                if path and path.suffix.lower() in RASTER_EXT:
                    from PIL import Image as PILImage
                    with PILImage.open(path) as im:
                        ratio = im.height / im.width if im.width else 0.5
                    width = min(usable, int(Cm(MAX_IMAGE_CM) / ratio)) if ratio else usable
                    d.add_picture(str(path), width=width)
                    d.paragraphs[-1].alignment = 1
                else:
                    d.add_paragraph("[Insert floor layout]")
            elif t == "plan":
                if req.title:
                    p = d.add_paragraph()
                    r = p.add_run(req.title)
                    r.bold, r.font.size = True, Pt(13)
                    r.font.color.rgb = RGBColor.from_string(NAVY)
                add_table(b.get("columns") or [], b.get("widths") or [], b.get("rows", []), small=True)
                if b.get("gantt"):
                    d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
                    p = d.add_paragraph()
                    r = p.add_run("Timeline (weekly)")
                    r.bold, r.font.size = True, Pt(11)
                    r.font.color.rgb = RGBColor.from_string(NAVY)
                    gantt_table(b)
    out = io.BytesIO()
    d.save(out)
    return out.getvalue()


# ----------------------------------------------------------------------------------------------- PDF
_PDF_SUBST = {"≤": "<=", "≥": ">=", "↔": "<->", "→": "->", "←": "<-", "‑": "-", "✓": "v"}
_pdf_font: tuple[str, str, str] | None = None


def _register_pdf_font() -> tuple[str, str, str]:
    """Prefer a Unicode TTF (Arial on Windows, DejaVu in the container); fall back to Helvetica."""
    global _pdf_font
    if _pdf_font:
        return _pdf_font
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    candidates = [
        ("Arial", "C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/ariali.ttf"),
        ("DejaVuSans", "/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
         "/usr/share/fonts/dejavu/DejaVuSans-Oblique.ttf"),
        ("DejaVuSans", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
         "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"),
    ]
    for name, regular, bold, italic in candidates:
        if all(Path(p).exists() for p in (regular, bold, italic)):
            pdfmetrics.registerFont(TTFont(name, regular))
            pdfmetrics.registerFont(TTFont(f"{name}-Bold", bold))
            pdfmetrics.registerFont(TTFont(f"{name}-Italic", italic))
            _pdf_font = (name, f"{name}-Bold", f"{name}-Italic")
            return _pdf_font
    _pdf_font = ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique")
    return _pdf_font


def _pdf(req: ExportRequest, images: dict[str, Path]) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfgen import canvas as rl_canvas
    from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    regular, bold, italic = _register_pdf_font()
    unicode_font = regular != "Helvetica"

    def esc(text: str) -> str:
        text = text or ""
        if not unicode_font:
            for k, v in _PDF_SUBST.items():
                text = text.replace(k, v)
        text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        return text.replace("\n", "<br/>")

    navy = colors.HexColor(f"#{NAVY}")
    body = ParagraphStyle("body", fontName=regular, fontSize=10, leading=12.5, spaceAfter=4)
    cell = ParagraphStyle("cell", fontName=regular, fontSize=9, leading=11)
    small = ParagraphStyle("small", fontName=regular, fontSize=7, leading=8.5)
    plan_cell = ParagraphStyle("plan", fontName=regular, fontSize=8, leading=9.5)
    heads = {1: ParagraphStyle("h1", fontName=bold, fontSize=16, leading=19, textColor=navy, spaceAfter=8),
             2: ParagraphStyle("h2", fontName=bold, fontSize=13, leading=16, textColor=navy, spaceBefore=6,
                               spaceAfter=4),
             3: ParagraphStyle("h3", fontName=bold, fontSize=11, leading=14, textColor=navy, spaceBefore=6,
                               spaceAfter=3)}
    page = landscape(A4) if req.orientation == "landscape" else A4
    usable = page[0] - 4 * cm

    class NumberedCanvas(rl_canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved = []

        def showPage(self):
            self._saved.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total = len(self._saved)
            for state in self._saved:
                self.__dict__.update(state)
                self._decorate(total)
                super().showPage()
            super().save()

        def _decorate(self, total: int) -> None:
            w, h = page
            if LOGO.exists():
                lw, lh = ImageReader(str(LOGO)).getSize()
                self.drawImage(str(LOGO), 2 * cm, h - 1.6 * cm, height=0.8 * cm, width=0.8 * cm * lw / lh,
                               mask="auto")
            self.setFont(regular, 8)
            self.setFillColor(colors.HexColor("#5D7180"))
            self.drawString(2 * cm, 1.1 * cm, "Classification: Internal")
            self.drawRightString(w - 2 * cm, 1.1 * cm, f"Page {self._pageNumber} of {total}")

    def table(columns: list[str], widths: list[float], rows: list[dict], style_cell=cell) -> Table:
        ncols = len(columns) or max((sum(int(c.get("colspan", 1)) for c in r.get("cells", [])) for r in rows), default=1)
        total_w = sum(widths) or ncols
        widths = widths if len(widths) == ncols else [total_w / ncols] * ncols
        col_w = [usable * w / total_w for w in widths]
        data, cmds = [], [
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor(f"#{BORDER}")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]
        hstyle = ParagraphStyle("hdr", parent=style_cell, fontName=bold, textColor=colors.white)
        lstyle = ParagraphStyle("lbl", parent=style_cell, fontName=bold, textColor=navy)
        if columns:
            data.append([Paragraph(esc(c), hstyle) for c in columns])
            cmds.append(("BACKGROUND", (0, 0), (-1, 0), navy))
        for r in rows:
            ri = len(data)
            if r.get("band"):
                data.append([Paragraph(esc(r["band"]), lstyle)] + [""] * (ncols - 1))
                cmds += [("SPAN", (0, ri), (-1, ri)), ("BACKGROUND", (0, ri), (-1, ri), colors.HexColor(f"#{BAND_FILL}"))]
                continue
            line, col = [], 0
            for c in r.get("cells", []):
                span = max(1, int(c.get("colspan", 1)))
                is_label = c.get("label") or r.get("kind") == "sub"
                line.append(Paragraph(esc(c.get("text", "")), lstyle if is_label else style_cell))
                line += [""] * (span - 1)
                if span > 1:
                    cmds.append(("SPAN", (col, ri), (col + span - 1, ri)))
                if c.get("fill"):
                    cmds.append(("BACKGROUND", (col, ri), (col + span - 1, ri), colors.HexColor(f"#{c['fill']}")))
                col += span
            line += [""] * (ncols - len(line))
            data.append(line[:ncols])
            if r.get("kind") == "sub":
                cmds.append(("BACKGROUND", (0, ri), (-1, ri), colors.HexColor(f"#{SUB_FILL}")))
        t = Table(data, colWidths=col_w, repeatRows=1 if columns else 0)
        if style_cell is small:
            cmds += [("LEFTPADDING", (0, 0), (-1, -1), 1.5), ("RIGHTPADDING", (0, 0), (-1, -1), 1.5)]
        t.setStyle(TableStyle(cmds))
        return t

    story = []
    for si, section in enumerate(req.sections):
        if si:
            story.append(PageBreak())
        for b in section.blocks:
            t = b.get("type")
            if t == "heading":
                story.append(Paragraph(esc(b.get("text", "")), heads.get(int(b.get("level", 2)), heads[3])))
            elif t == "paragraph":
                text = esc(b.get("text", ""))
                if b.get("bold"):
                    text = f"<b>{text}</b>"
                if b.get("italic"):
                    text = f"<i>{text}</i>"
                story.append(Paragraph(text, body))
            elif t == "table":
                story += [table(b.get("columns") or [], b.get("widths") or [], b.get("rows", [])), Spacer(1, 6)]
            elif t == "image":
                path = images.get(b.get("documentId", ""))
                if path and path.suffix.lower() in RASTER_EXT:
                    img = Image(str(path))
                    ratio = img.imageHeight / img.imageWidth if img.imageWidth else 0.5
                    w = usable
                    h = w * ratio
                    if h > MAX_IMAGE_CM * cm:
                        h = MAX_IMAGE_CM * cm
                        w = h / ratio
                    img.drawWidth, img.drawHeight = w, h
                    story += [img, Spacer(1, 6)]
                else:
                    story.append(Paragraph("[Insert floor layout]", body))
            elif t == "plan":
                if req.title:
                    story.append(Paragraph(esc(req.title), heads[2]))
                story.append(table(b.get("columns") or [], b.get("widths") or [], b.get("rows", []), plan_cell))
                weeks = week_starts(b.get("gantt") or {})
                if weeks:
                    story += [PageBreak(), Paragraph("Timeline (weekly)", heads[3])]
                    label_w = 26.0
                    columns, rows = gantt_rows(b, weeks)
                    story.append(table(columns, [label_w] + [(100 - label_w) / len(weeks)] * len(weeks), rows, small))
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=page, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm,
                            bottomMargin=2 * cm, title=req.title, author="AOT Engineering Hub")
    doc.build(story or [Paragraph("", body)], canvasmaker=NumberedCanvas)
    return out.getvalue()


# ----------------------------------------------------------------------------------------------- Excel
def _xlsx(req: ExportRequest, images: dict[str, Path]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.drawing.image import Image as XlImage
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    wb.remove(wb.active)
    thin = Side(style="thin", color=BORDER)
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    wrap = Alignment(wrap_text=True, vertical="top")
    hdr_font, hdr_fill = Font(bold=True, color="FFFFFF"), PatternFill("solid", fgColor=NAVY)
    label_font = Font(bold=True, color=NAVY)
    used_names: set[str] = set()

    def sheet_name(name: str) -> str:
        base = re.sub(r"[\[\]:*?/\\]", "-", name)[:28] or "Sheet"
        candidate, i = base, 2
        while candidate in used_names:
            candidate, i = f"{base[:25]} {i}", i + 1
        used_names.add(candidate)
        return candidate

    def write_table(ws, row: int, columns: list[str], rows: list[dict], start_col: int = 1) -> tuple[int, int]:
        ncols = len(columns) or max((sum(int(c.get("colspan", 1)) for c in r.get("cells", [])) for r in rows), default=1)
        if columns:
            for i, c in enumerate(columns):
                x = ws.cell(row, start_col + i, c)
                x.font, x.fill, x.border, x.alignment = hdr_font, hdr_fill, border, wrap
            row += 1
        for r in rows:
            if r.get("band"):
                x = ws.cell(row, start_col, r["band"])
                x.font, x.fill = label_font, PatternFill("solid", fgColor=BAND_FILL)
                ws.merge_cells(start_row=row, start_column=start_col, end_row=row, end_column=start_col + ncols - 1)
                row += 1
                continue
            col = start_col
            for c in r.get("cells", []):
                span = max(1, int(c.get("colspan", 1)))
                x = ws.cell(row, col, c.get("text", ""))
                x.border, x.alignment = border, wrap
                if c.get("label") or r.get("kind") == "sub":
                    x.font = label_font
                if r.get("kind") == "sub":
                    x.fill = PatternFill("solid", fgColor=SUB_FILL)
                if span > 1:
                    ws.merge_cells(start_row=row, start_column=col, end_row=row, end_column=col + span - 1)
                col += span
            row += 1
        return row, ncols

    for section in req.sections:
        ws = wb.create_sheet(sheet_name(section.name))
        row, max_cols, widths = 1, 1, []
        for b in section.blocks:
            t = b.get("type")
            if t == "heading":
                x = ws.cell(row, 1, b.get("text", ""))
                x.font = Font(bold=True, color=NAVY, size={1: 16, 2: 13}.get(int(b.get("level", 2)), 11))
                row += 1
            elif t == "paragraph":
                x = ws.cell(row, 1, b.get("text", ""))
                x.font = Font(bold=bool(b.get("bold")), italic=bool(b.get("italic")))
                row += 1
            elif t == "table":
                row, n = write_table(ws, row, b.get("columns") or [], b.get("rows", []))
                max_cols = max(max_cols, n)
                widths = widths or b.get("widths") or []
                row += 1
            elif t == "image":
                path = images.get(b.get("documentId", ""))
                if path and path.suffix.lower() in RASTER_EXT:
                    img = XlImage(str(path))
                    scale = min(1.0, 700 / max(img.width, 1))
                    img.width, img.height = img.width * scale, img.height * scale
                    ws.add_image(img, f"A{row}")
                    row += int(img.height / 20) + 2
                else:
                    ws.cell(row, 1, "[Insert floor layout]")
                    row += 1
            elif t == "plan":
                if req.title:
                    ws.cell(row, 1, req.title).font = Font(bold=True, color=NAVY, size=14)
                    row += 2
                columns = b.get("columns") or []
                weeks = week_starts(b.get("gantt") or {})
                header_row = row + (1 if weeks else 0)
                if weeks:
                    # Month labels above the weekly columns, as in the AOT milestone plan workbook.
                    first = len(columns) + 1
                    for i, w in enumerate(weeks):
                        if i == 0 or w.month != weeks[i - 1].month:
                            ws.cell(row, first + i, w.strftime("%b %Y")).font = label_font
                end_row, _ = write_table(ws, header_row, columns, [r for r in b.get("rows", [])])
                if weeks:
                    first = len(columns) + 1
                    for i, w in enumerate(weeks):
                        x = ws.cell(header_row, first + i, w)
                        x.number_format = "dd/mm"
                        x.font, x.fill, x.border = hdr_font, hdr_fill, border
                        x.alignment = Alignment(text_rotation=90, horizontal="center")
                        ws.column_dimensions[get_column_letter(first + i)].width = 3.2
                    r_i = header_row + 1
                    for r in b.get("rows", []):
                        if not r.get("band"):
                            fill = STATUS_FILL.get((r.get("bar") or {}).get("status", ""), "9FD5EA")
                            filled = bar_weeks(r.get("bar"), weeks)
                            for i in range(len(weeks)):
                                x = ws.cell(r_i, first + i)
                                x.border = border
                                if i in filled:
                                    x.fill = PatternFill("solid", fgColor=fill)
                        r_i += 1
                ws.freeze_panes = f"C{header_row + 1}"
                max_cols = max(max_cols, len(columns))
                widths = b.get("widths") or []
                row = end_row + 1
        total = sum(widths) or 0
        for i in range(max_cols):
            w = (widths[i] / total * 160) if total and i < len(widths) else 28
            ws.column_dimensions[get_column_letter(i + 1)].width = max(8, min(w, 90))
    if not wb.worksheets:
        wb.create_sheet("Sheet")
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
