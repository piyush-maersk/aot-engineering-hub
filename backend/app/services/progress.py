"""Progress rollups for the dashboard. Keep in sync with frontend/src/domain/progress.ts."""
from __future__ import annotations

from datetime import date

PROJECT_DETAIL_FIELDS = (
    "customerName", "region", "siteAddress", "fbmId", "location", "siteId", "warehouseArea",
    "contractLength", "product", "operationType", "workingHours", "shifts", "automation",
    "automationType", "dailyThroughput", "wms", "wcs", "otherApp",
)
BUSINESS_MILESTONES = ("loiAward", "siteAccess", "gld", "bau")
ENGINEERING_MILESTONES = ("MS1.1", "MS1.2", "MS1.3", "MS2", "MS3", "MS4", "MS5", "MS6")
STATUS_PROGRESS = {"Not Started": 0.0, "In Progress": 50.0, "Complete": 100.0}


def _filled(v) -> bool:
    return bool(v.strip()) if isinstance(v, str) else v is not None


def _ratio(values) -> float:
    values = list(values)
    return sum(1 for v in values if v) / len(values) if values else 0.0


def work_package_sections(wp: dict, overview: dict) -> dict[str, float]:
    """Completeness per editor step (0..1). Mirrors the editor steps."""
    details = overview.get("projectDetails", {})
    bm = overview.get("businessMilestones", {})
    em = overview.get("engineeringMilestones", {})
    dc = wp.get("documentControl", {})
    codes = wp.get("templateCodes", [])
    deleted = set(wp.get("deletedAppendices") or [])
    appendix_has_content = bool(wp.get("bom")) or any(
        _filled(v) for k, v in (wp.get("appendixContent") or {}).items() if k not in deleted)
    return {
        "setup": 1.0 if codes and (wp.get("mode") != "COMBINED" or _filled(wp.get("combinedTitle"))) else 0.0,
        "documentControl": _ratio(_filled(dc.get(k)) for k in ("version", "issueDate", "aotEngineerOwner")),
        "projectOverview": _ratio(_filled(details.get(k)) for k in PROJECT_DETAIL_FIELDS),
        "timelines": _ratio([*(_filled(bm.get(k)) for k in BUSINESS_MILESTONES),
                             *(_filled(em.get(k)) for k in ENGINEERING_MILESTONES)]),
        "scope": 1.0 if wp.get("scopeReviewed") else 0.0,
        "requirements": 1.0 if wp.get("requirementsReviewed") else 0.0,
        "deliverables": 1.0 if wp.get("deliverablesReviewed") else 0.0,
        "appendix": 1.0 if appendix_has_content else 0.0,
    }


def work_package_completeness(wp: dict, overview: dict) -> float:
    sections = work_package_sections(wp, overview)
    return round(100 * sum(sections.values()) / len(sections), 1)


def activity_progress(a: dict) -> float | None:
    """0..100, or None when the activity does not count (Not Applicable)."""
    status = a.get("status")
    if isinstance(status, (int, float)):  # legacy plans stored a percentage
        return float(status)
    return STATUS_PROGRESS.get(status or "Not Started")


def milestone_plan_progress(activities: list[dict], today: date | None = None) -> dict:
    today = today or date.today()
    counted = [(a, p) for a in activities if not a.get("isGroup") and (p := activity_progress(a)) is not None]
    overdue = 0
    for a, p in counted:
        due = a.get("dueDate") or a.get("endDate") or ""
        try:
            if due and date.fromisoformat(due) < today and p < 100:
                overdue += 1
        except ValueError:
            pass
    progress = round(sum(p for _, p in counted) / len(counted), 1) if counted else 0.0
    done = sum(1 for _, p in counted if p >= 100)
    return {"progress": progress, "tasks": len(counted), "done": done, "overdue": overdue}


def project_summary(artefacts: dict) -> dict:
    overview = artefacts.get("overview", {})
    wps = artefacts.get("workPackages", [])
    wp_scores = [work_package_completeness(wp, overview) for wp in wps]
    ms = milestone_plan_progress(artefacts.get("milestonePlan", {}).get("activities", []))
    checklists = artefacts.get("checklists", [])
    deviations = [d for d in artefacts.get("deviationRegister", []) if d.get("status") == "Active"]
    parts = [ms["progress"]] + ([round(sum(wp_scores) / len(wp_scores), 1)] if wp_scores else [])
    return {
        "workPackages": {
            "count": len(wps),
            "progress": round(sum(wp_scores) / len(wp_scores), 1) if wp_scores else 0.0,
            "byStatus": {s: sum(1 for w in wps if w.get("status") == s)
                         for s in ("Draft", "In Review", "Approved", "Issued")},
        },
        "milestonePlan": ms,
        "checklists": {"count": len(checklists), "progress": 0.0},
        "deviations": {"active": len(deviations)},
        "overall": round(sum(parts) / len(parts), 1) if parts else 0.0,
        "nextMilestone": _next_milestone(overview),
        "profile": _profile(overview),
    }


def _profile(overview: dict) -> dict:
    """Project attributes the portfolio dashboard groups by (not part of any progress figure)."""
    d = overview.get("projectDetails", {})
    return {"tier": d.get("tier", ""), "automation": d.get("automation", ""),
            "automationType": d.get("automationType", "")}


def _next_milestone(overview: dict) -> dict | None:
    today = date.today().isoformat()
    em = overview.get("engineeringMilestones", {})
    upcoming = sorted((v, k) for k, v in em.items() if v and v >= today)
    return {"key": upcoming[0][1], "date": upcoming[0][0]} if upcoming else None
