"""Build backend/app/template_library/milestone_plan_template.json from the optimized AOT Milestone Plan workbook.

    python tools/extract_milestone_plan.py [path-to-xlsx]

Copies the activity list (Phase, Activity, Responsible, Supported by, Comments) and attaches the agreed
Due Date rule to each row. Project-specific values (dates, status) are dropped so every project starts clean.
Rows are renumbered 1..n (the source workbook numbers row 24 twice).
"""
from __future__ import annotations

import json
import re
import sys
import warnings
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC = ROOT.parent / "Knowledgebase" / "Workpackage templates" / "Milestone Plan example 1DC 1.xlsx"
OUT = ROOT / "backend" / "app" / "template_library" / "milestone_plan_template.json"

BANDS = [
    {"key": "MS1", "label": "MS1 - PLANNING", "milestones": ["MS1.1", "MS1.2", "MS1.3"]},
    {"key": "MS2-4", "label": "MS2-4 EXECUTE", "milestones": ["MS2", "MS3", "MS4"]},
    {"key": "MS5", "label": "MS5 - MONITORING", "milestones": ["MS5"]},
    {"key": "MS6", "label": "MS6 - BAU", "milestones": ["MS6"]},
]
MILESTONES = [
    {"key": "MS1.1", "name": "MS1.1 Prov. Requirements"},
    {"key": "MS1.2", "name": "MS1.2 Prov. of Suppliers"},
    {"key": "MS1.3", "name": "MS1.3 Prov. of Designs"},
    {"key": "MS2", "name": "MS2 FAT & Delivery"},
    {"key": "MS3", "name": "MS3 Commissioning & Unit Testing"},
    {"key": "MS4", "name": "MS4 Integration & User Acceptance"},
    {"key": "MS5", "name": "MS5 Close/Hypercare"},
    {"key": "MS6", "name": "MS6 BAU"},
]


def ref(n: int, offset: int = 0) -> dict:
    return {"type": "after", "ref": f"MP-{n:02d}", "offset": offset}


def date(source: str, offset: int = 0, fallback: dict | None = None) -> dict:
    rule = {"type": "date", "source": source, "offset": offset}
    if fallback:
        rule["fallback"] = fallback
    return rule


# Agreed mapping (confirmed by the AOT team): row number -> Due Date rule.
RULES: dict[int, dict] = {
    1: date("loiAward"), 2: ref(1, 1), 3: ref(1, 7), 4: ref(3), 5: ref(4, 5), 6: ref(5),
    7: date("MS1.2"), 8: ref(7, 10), 9: ref(6, 7), 10: date("MS1.3", fallback=ref(9)),
    11: ref(9, 14), 12: ref(11, 5), 13: ref(12, 56),
    14: date("MS2"), 15: date("MS2"), 16: date("siteAccess"), 17: date("MS2"), 18: date("MS2"),
    19: {"type": "manual"}, 20: date("MS3"), 21: ref(23, -5), 22: ref(24, -5),
    23: date("MS4", -5), 24: date("MS4"), 25: date("gld"), 26: date("gld"),
    27: {"type": "hypercare", "source": "gld"}, 28: {"type": "hypercare", "source": "gld"},
    29: {"type": "hypercare", "source": "gld"},
}


def text(v) -> str:
    if v is None:
        return ""
    s = str(v).replace("\u00a0", " ").strip()
    s = re.sub(r"\s+", " ", s)
    return s.replace("Comissioning", "Commissioning")


def milestone_key(label: str) -> str:
    compact = label.replace(" ", "").upper()
    for m in sorted((m["key"] for m in MILESTONES), key=len, reverse=True):
        if compact.startswith(m.upper()):
            return m
    return ""


def main() -> None:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    warnings.filterwarnings("ignore")
    ws = openpyxl.load_workbook(src, data_only=False).worksheets[0]
    merged_phase = {}
    for rng in ws.merged_cells.ranges:
        if rng.min_col == 3 == rng.max_col:
            for r in range(rng.min_row, rng.max_row + 1):
                merged_phase[r] = text(ws.cell(rng.min_row, 3).value)

    rows, milestone = [], ""
    for r in range(5, ws.max_row + 1):
        activity = text(ws[f"D{r}"].value)
        if not activity:
            continue  # band header rows (MS1 - PLANNING, …) are generated from BANDS
        phase = merged_phase.get(r) or text(ws[f"C{r}"].value)
        if phase:
            milestone = milestone_key(phase) or milestone
        n = len(rows) + 1
        rows.append({
            "id": f"MP-{n:02d}",
            "number": n,
            "milestone": milestone,
            "activity": activity,
            "responsible": text(ws[f"E{r}"].value),
            "supportedBy": text(ws[f"F{r}"].value),
            "comments": text(ws[f"M{r}"].value),
            "rule": RULES.get(n, {"type": "manual"}),
        })
    if len(rows) != len(RULES):
        raise SystemExit(f"Expected {len(RULES)} activities, found {len(rows)} – update RULES")
    data = {
        "templateVersion": 2,
        "source": src.name,
        "bands": BANDS,
        "milestones": MILESTONES,
        "statuses": ["Not Started", "In Progress", "Complete", "Not Applicable"],
        "activities": rows,
    }
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{len(rows)} activities -> {OUT}")


if __name__ == "__main__":
    main()
