from __future__ import annotations

import io
import zipfile

import docx
import openpyxl
from pypdf import PdfReader

WP_MODEL = {
    "kind": "workPackage",
    "title": "Automation & Operational Technology: WAN & Perimeter – Work Package",
    "fileName": "On_Running_4661_WAN_Perimeter_Work_Package_v1.0",
    "sections": [
        {"name": "Page 1", "blocks": [
            {"type": "heading", "level": 1, "text": "Automation & Operational Technology: WAN & Perimeter – Work Package"},
            {"type": "table", "rows": [{"cells": [{"text": "Version No.", "label": True}, {"text": "1.0"}]}]},
            {"type": "image", "documentId": "missing"},
        ]},
        {"name": "Page 2", "blocks": [
            {"type": "heading", "level": 2, "text": "2. Requirements"},
            {"type": "table", "columns": ["ID", "Requirement"], "widths": [15, 85], "rows": [
                {"kind": "sub", "cells": [{"text": "WAN & Perimeter", "colspan": 2}]},
                {"cells": [{"text": "TR-02", "label": True}, {"text": "IDF placement meeting ≤90 m (MDF↔IDF)."}]},
            ]},
        ]},
    ],
}

PLAN_MODEL = {
    "kind": "milestonePlan", "title": "ON RUNNING TIMELINE", "fileName": "Milestone_Plan", "orientation": "landscape",
    "sections": [{"name": "Milestone Plan", "blocks": [{
        "type": "plan", "columns": ["#", "Activity", "Due Date"], "widths": [5, 60, 35],
        "gantt": {"start": "2026-07-06", "weeks": 4},
        "rows": [{"band": "MS1 - PLANNING"},
                 {"cells": [{"text": "1"}, {"text": "Contract Signing"}, {"text": "14/07/2026"}],
                  "bar": {"start": "2026-07-14", "end": "2026-07-14", "status": "Complete"}}],
    }]}],
}


def _export(client, pid, model, fmt):
    r = client.post(f"/projects/{pid}/export", json={**model, "format": fmt})
    assert r.status_code == 200, r.text
    return r


def test_work_package_exports_in_all_formats(client, project):
    pid = project["project"]["id"]
    d = docx.Document(io.BytesIO(_export(client, pid, WP_MODEL, "docx").content))
    text = "\n".join(p.text for p in d.paragraphs)
    assert "WAN & Perimeter – Work Package" in text and "[Insert floor layout]" in text
    assert d.tables[1].rows[2].cells[1].text == "IDF placement meeting ≤90 m (MDF↔IDF)."
    footer_xml = d.sections[0].footer._element.xml
    assert "Classification: Internal" in footer_xml and "NUMPAGES" in footer_xml

    pdf = _export(client, pid, WP_MODEL, "pdf")
    assert pdf.headers["content-disposition"].endswith('v1.0.pdf"')
    reader = PdfReader(io.BytesIO(pdf.content))
    assert len(reader.pages) == 2 and "Page 1 of 2" in reader.pages[0].extract_text()

    wb = openpyxl.load_workbook(io.BytesIO(_export(client, pid, WP_MODEL, "xlsx").content))
    assert wb.sheetnames == ["Page 1", "Page 2"]
    assert wb["Page 2"]["B4"].value.startswith("IDF placement")


def test_milestone_plan_excel_has_gantt_columns(client, project):
    wb = openpyxl.load_workbook(io.BytesIO(_export(client, project["project"]["id"], PLAN_MODEL, "xlsx").content))
    ws = wb.active
    header = [c.value for c in ws[4]]
    assert header[:3] == ["#", "Activity", "Due Date"] and len(header) == 7  # 3 columns + 4 weeks
    assert ws.cell(6, 5).fill.fgColor.rgb.endswith("2E9E6A")    # week of 13/07 filled for 14/07
    assert ws.cell(6, 4).fill.fgColor.rgb in ("00000000", None)
    assert zipfile.is_zipfile(io.BytesIO(_export(client, project["project"]["id"], PLAN_MODEL, "docx").content))


def test_document_preview_returns_sheets_and_html(client, project):
    pid = project["project"]["id"]
    wb = openpyxl.Workbook()
    wb.active.append(["Description", "Quantity"])
    wb.active.append(["Laptop", 5])
    buf = io.BytesIO()
    wb.save(buf)
    doc_id = client.post(f"/projects/{pid}/documents", data={"role": "BOM"},
                         files={"file": ("bom.xlsx", buf.getvalue(), "application/octet-stream")}).json()["id"]
    pv = client.get(f"/projects/{pid}/documents/{doc_id}/preview").json()
    assert pv["kind"] == "sheets" and pv["sheets"][0]["rows"] == [["Description", "Quantity"], ["Laptop", "5"]]

    d = docx.Document()
    d.add_paragraph("Go Live: 01/07/2026")
    buf = io.BytesIO()
    d.save(buf)
    doc_id = client.post(f"/projects/{pid}/documents", data={"role": "BRD"},
                         files={"file": ("brd.docx", buf.getvalue(), "application/octet-stream")}).json()["id"]
    pv = client.get(f"/projects/{pid}/documents/{doc_id}/preview").json()
    assert pv["kind"] == "html" and "Go Live: 01/07/2026" in pv["html"]


def test_pdf_preview_renders_pages_as_png(client, project):
    from reportlab.pdfgen import canvas
    pid = project["project"]["id"]
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(100, 750, "Floor layout")
    c.showPage()
    c.save()
    doc_id = client.post(f"/projects/{pid}/documents", data={"role": "Layout"},
                         files={"file": ("layout.pdf", buf.getvalue(), "application/pdf")}).json()["id"]
    assert client.get(f"/projects/{pid}/documents/{doc_id}/preview").json() == {"kind": "pdf", "pages": 1}
    page = client.get(f"/projects/{pid}/documents/{doc_id}/pages/0")
    assert page.status_code == 200 and page.content.startswith(b"\x89PNG")
    assert client.get(f"/projects/{pid}/documents/{doc_id}/pages/1").status_code == 404
