"""Typed project document. Field names mirror the Work Package template / master prompt PART A.

The document is stored as one JSON snapshot ({project, artefacts}). Models are lenient (extra fields are
kept) so a newer client never loses data on an older server, but known fields are validated.
"""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

PROJECT_STATUSES = (
    "Block/ Hold", "Not started", "MS1.1 - PROV OF REQ", "MS1.2 - PROV OF SUP", "MS2 - FAT",
    "MS3 - Commissioning & UT", "MS4 - SIT & UAT", "MS5 - Hypercare", "MS6 - BAU", "Cancel",
)
LEGACY_PROJECT_STATUSES = {
    "Planning": "Not started", "Execution": "MS2 - FAT", "Go Live": "MS4 - SIT & UAT",
    "Hypercare": "MS5 - Hypercare", "Completed (BAU)": "MS6 - BAU", "On Hold": "Block/ Hold",
}
WP_STATUSES = ("Draft", "In Review", "Approved", "Issued")
ITEM_STATUSES = ("template", "edited", "deleted", "added")
MS_STATUSES = ("Not Started", "In Progress", "Complete", "Not Applicable")
DOC_ROLES = ("BOM", "Estimation", "Concept", "BRD", "Layout", "Other")  # B2 precedence order (after PART A)
ENGINEERING_MILESTONES = ("MS1.1", "MS1.2", "MS1.3", "MS2", "MS3", "MS4", "MS5", "MS6")


class Lenient(BaseModel):
    model_config = ConfigDict(extra="allow", populate_by_name=True)


class ProjectHeader(Lenient):
    id: str
    name: str = Field(min_length=1, max_length=200)
    status: Literal[PROJECT_STATUSES] = "Not started"  # type: ignore[valid-type]
    description: str = ""


class ProjectDetails(Lenient):
    """Page 1 – Project Overview & Warehouse Details (master prompt A4 / B6), exact row order."""
    customerName: str = ""
    region: str = ""
    siteAddress: str = ""
    fbmId: str = ""
    location: str = ""
    siteId: str = ""
    warehouseArea: str = ""
    contractLength: str = ""
    product: str = ""
    operationType: str = ""
    workingHours: str = ""
    shifts: str = ""
    automation: str = ""          # "YES" / "NO"
    automationType: str = ""
    tier: str = ""                # "Tier 1" .. "Tier 4" (estimation "TIER Assigned"); dashboard only
    dailyThroughput: str = ""
    wms: str = ""
    wcs: str = ""
    otherApp: str = ""
    additionalComments: str = ""


class BusinessMilestones(Lenient):
    """Page 1 – Business Milestones (A5). Dates are ISO yyyy-mm-dd; rendered DD/MM/YYYY."""
    loiAward: str = ""
    siteAccess: str = ""
    gld: str = ""
    bau: str = ""


class Overview(Lenient):
    """Shared by every deliverable of the project (Page 1 is identical across work packages)."""
    projectDetails: ProjectDetails = Field(default_factory=ProjectDetails)
    floorLayoutDocumentId: str = ""
    businessMilestones: BusinessMilestones = Field(default_factory=BusinessMilestones)
    engineeringMilestones: dict[str, str] = Field(
        default_factory=lambda: {k: "" for k in ENGINEERING_MILESTONES})
    projectContext: str = ""      # A8 – free text treated as a source document


class DocumentControl(Lenient):
    """A3."""
    version: str = "1.0"
    issueDate: str = ""
    aotEngineerOwner: str = ""


class EditableItem(Lenient):
    """A template row the user may edit, delete or add. Every change needs a reason (deviation tracking)."""
    key: str
    templateText: str = ""        # template text (requirements: appendix letters already canonical)
    text: str = ""                # current text
    status: Literal[ITEM_STATUSES] = "template"  # type: ignore[valid-type]
    reason: str = ""
    confirmed: bool = False       # "done editing" checkbox
    editedBy: str = ""
    editedAt: str = ""


class ScopeItem(EditableItem):
    templateCode: str = ""        # T1..T8, or "_combined" for the fixed COMBINED standards text
    field: Literal["objective", "coverage", "standards", "clarifications", "exclusions"] = "objective"


class Requirement(EditableItem):
    templateCode: str = ""
    kind: Literal["FR", "TR"]
    originalId: str = ""          # template id, e.g. FR-03 ("" for added rows)


class DeliverableRow(EditableItem):
    """Page 3 row. templateText/text hold the bullet items joined by newlines."""
    milestoneKey: str = ""
    milestone: str = ""
    templatePhase: str = ""
    phase: str = ""
    deadlineOverride: str = ""    # ISO date; empty = engineering milestone date


class BomRow(Lenient):
    id: str
    category: str = ""
    hardwareName: str = ""
    model: str = ""
    quantity: str = ""
    templateCode: str = ""
    source: str = ""


class AppendixAdditions(Lenient):
    """A7."""
    portUrlWhitelist: str = ""
    barcodeRfidStandards: str = ""
    diagramAndDocumentLinks: str = ""
    otherAppendixNotes: str = ""


class WorkPackage(Lenient):
    id: str                                         # WP-01
    schemaVersion: int = 2
    mode: Literal["SEPARATE", "COMBINED"] = "SEPARATE"
    templateCodes: list[str] = Field(default_factory=list)
    combinedTitle: str = "IT-OT Automation"
    status: Literal[WP_STATUSES] = "Draft"  # type: ignore[valid-type]
    templateLibraryVersion: str = ""
    documentControl: DocumentControl = Field(default_factory=DocumentControl)
    scopeItems: list[ScopeItem] = Field(default_factory=list)
    scopeReviewed: bool = False
    requirements: list[Requirement] = Field(default_factory=list)
    requirementsReviewed: bool = False
    deliverables: list[DeliverableRow] = Field(default_factory=list)
    deliverablesReviewed: bool = False
    bomQuantitySource: Literal["ESTIMATION_DETAILS", "SCOPE_OF_WORK"] = "ESTIMATION_DETAILS"
    bom: list[BomRow] = Field(default_factory=list)
    stationDistribution: list[dict] = Field(default_factory=list)  # [{area, quantity}]
    appendixAdditions: AppendixAdditions = Field(default_factory=AppendixAdditions)
    appendixContent: dict[str, str] = Field(default_factory=dict)  # canonical letter A..J -> text
    deletedAppendices: list[str] = Field(default_factory=list)     # canonical letters removed by the user
    sourceDocumentIds: list[str] = Field(default_factory=list)


class DeviationEntry(Lenient):
    """Registered deviation from the template (written when a work package is previewed or exported)."""
    id: str                                         # DEV-001
    key: str                                        # <wpId>:<section>:<itemKey>
    wpId: str
    section: str
    itemRef: str = ""
    changeType: Literal["Edited", "Deleted", "Added"]
    templateText: str = ""
    newText: str = ""
    reason: str = ""
    changedBy: str = ""
    changedAt: str = ""
    registeredBy: str = ""
    registeredAt: str = ""
    registeredVia: str = ""
    status: Literal["Active", "Reverted"] = "Active"


class MilestoneActivity(Lenient):
    """One row of the AOT Milestone Plan (optimized template, 29 rows)."""
    id: str                                         # MP-01
    number: int = 0
    milestone: str = ""                             # MS1.1 … MS6
    activity: str = ""
    responsible: str = ""
    supportedBy: str = ""
    durationDays: str = ""
    dueDate: str = ""                               # ISO; calculated from the rule unless overridden
    dueOverridden: bool = False
    plannedCompleteDate: str = ""
    actualCompleteDate: str = ""
    status: Literal[MS_STATUSES] = "Not Started"  # type: ignore[valid-type]
    comments: str = ""
    rule: dict = Field(default_factory=lambda: {"type": "manual"})


class MilestonePlan(Lenient):
    templateVersion: int = 2
    activities: list[MilestoneActivity] = Field(default_factory=list)



class Artefacts(Lenient):
    overview: Overview = Field(default_factory=Overview)
    workPackages: list[WorkPackage] = Field(default_factory=list)
    milestonePlan: MilestonePlan = Field(default_factory=MilestonePlan)
    checklists: list[dict] = Field(default_factory=list)  # reserved – checklist module not defined yet
    deviationRegister: list[DeviationEntry] = Field(default_factory=list)


class ProjectDocument(Lenient):
    project: ProjectHeader
    artefacts: Artefacts = Field(default_factory=Artefacts)


class SaveRequest(ProjectDocument):
    baseRevision: int | None = None


class CreateProjectRequest(Lenient):
    name: str = Field(min_length=1, max_length=200)
    status: Literal[PROJECT_STATUSES] = "Not started"  # type: ignore[valid-type]
    description: str = ""
    projectDetails: ProjectDetails = Field(default_factory=ProjectDetails)
    seedMilestonePlan: bool = True


class PresenceRequest(BaseModel):
    mode: Literal["viewing", "editing"] = "viewing"
