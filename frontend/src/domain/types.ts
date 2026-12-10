// Mirrors backend/app/schemas.py. Field names follow the Work Package template / master prompt PART A.

export const PROJECT_STATUSES = [
  "Block/ Hold", "Not started", "MS1.1 - PROV OF REQ", "MS1.2 - PROV OF SUP", "MS2 - FAT",
  "MS3 - Commissioning & UT", "MS4 - SIT & UAT", "MS5 - Hypercare", "MS6 - BAU", "Cancel",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const WP_STATUSES = ["Draft", "In Review", "Approved", "Issued"] as const;
export type WpStatus = (typeof WP_STATUSES)[number];

export const DOC_ROLES = ["BOM", "Estimation", "Concept", "BRD", "Layout", "Other"] as const; // B2 precedence order
export type DocRole = (typeof DOC_ROLES)[number];

export const ENGINEERING_MILESTONES = ["MS1.1", "MS1.2", "MS1.3", "MS2", "MS3", "MS4", "MS5", "MS6"] as const;
export type EngineeringMilestone = (typeof ENGINEERING_MILESTONES)[number];

export interface ProjectHeader {
  id: string;
  name: string;
  status: ProjectStatus;
  description: string;
}

/** Page 1 – Project Overview & Warehouse Details (A4 / B6). */
export interface ProjectDetails {
  customerName: string;
  region: string;
  siteAddress: string;
  fbmId: string;
  location: string;
  siteId: string;
  warehouseArea: string;
  contractLength: string;
  product: string;
  operationType: string;
  workingHours: string;
  shifts: string;
  automation: string;
  automationType: string;
  tier: string;
  dailyThroughput: string;
  wms: string;
  wcs: string;
  otherApp: string;
  additionalComments: string;
}

export interface BusinessMilestones {
  loiAward: string;
  siteAccess: string;
  gld: string;
  bau: string;
}

export interface Overview {
  projectDetails: ProjectDetails;
  floorLayoutDocumentId: string;
  businessMilestones: BusinessMilestones;
  engineeringMilestones: Record<string, string>;
  projectContext: string;
}

export interface DocumentControl {
  version: string;
  issueDate: string;
  aotEngineerOwner: string;
}

export const ITEM_STATUSES = ["template", "edited", "deleted", "added"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** A template row the user may edit (pencil), delete (trash) or add. Every change needs a reason. */
export interface EditableItem {
  key: string;
  templateText: string;
  text: string;
  status: ItemStatus;
  reason: string;
  confirmed: boolean;
  editedBy: string;
  editedAt: string;
}

export type ScopeField = "objective" | "coverage" | "standards" | "clarifications" | "exclusions";

export interface ScopeItem extends EditableItem {
  templateCode: string; // T1..T8 or "_combined"
  field: ScopeField;
}

export interface Requirement extends EditableItem {
  templateCode: string;
  kind: "FR" | "TR";
  originalId: string;
}

/** Page 3 row; templateText/text hold the bullet items separated by newlines. */
export interface DeliverableRow extends EditableItem {
  milestoneKey: string;
  milestone: string;
  templatePhase: string;
  phase: string;
  deadlineOverride: string;
}

export interface BomRow {
  id: string;
  category: string;
  hardwareName: string;
  model: string;
  quantity: string;
  templateCode: string;
  source: string;
}

export interface StationRow {
  area: string;
  quantity: string;
}

export interface AppendixAdditions {
  portUrlWhitelist: string;
  barcodeRfidStandards: string;
  diagramAndDocumentLinks: string;
  otherAppendixNotes: string;
}

export interface WorkPackage {
  id: string;
  schemaVersion: number;
  mode: "SEPARATE" | "COMBINED";
  templateCodes: string[];
  combinedTitle: string;
  status: WpStatus;
  templateLibraryVersion: string;
  documentControl: DocumentControl;
  scopeItems: ScopeItem[];
  scopeReviewed: boolean;
  requirements: Requirement[];
  requirementsReviewed: boolean;
  deliverables: DeliverableRow[];
  deliverablesReviewed: boolean;
  bomQuantitySource: "ESTIMATION_DETAILS" | "SCOPE_OF_WORK";
  bom: BomRow[];
  stationDistribution: StationRow[];
  appendixAdditions: AppendixAdditions;
  appendixContent: Record<string, string>;
  deletedAppendices: string[];
  sourceDocumentIds: string[];
}

export interface DeviationEntry {
  id: string;
  key: string;
  wpId: string;
  section: string;
  itemRef: string;
  changeType: "Edited" | "Deleted" | "Added";
  templateText: string;
  newText: string;
  reason: string;
  changedBy: string;
  changedAt: string;
  registeredBy: string;
  registeredAt: string;
  registeredVia: string;
  status: "Active" | "Reverted";
}

export const MS_STATUSES = ["Not Started", "In Progress", "Complete", "Not Applicable"] as const;
export type MsStatus = (typeof MS_STATUSES)[number];

export type DateSource = "loiAward" | "siteAccess" | "gld" | "bau" | EngineeringMilestone;

export type MilestoneRule =
  | { type: "manual" }
  | { type: "date"; source: DateSource; offset: number; fallback?: MilestoneRule }
  | { type: "after"; ref: string; offset: number }
  | { type: "hypercare"; source: DateSource };

export interface MilestoneActivity {
  id: string;
  number: number;
  milestone: string;
  activity: string;
  responsible: string;
  supportedBy: string;
  durationDays: string;
  dueDate: string;
  dueOverridden: boolean;
  plannedCompleteDate: string;
  actualCompleteDate: string;
  status: MsStatus;
  comments: string;
  rule: MilestoneRule;
}

export interface Artefacts {
  overview: Overview;
  workPackages: WorkPackage[];
  milestonePlan: { templateVersion: number; activities: MilestoneActivity[] };
  checklists: unknown[];
  deviationRegister: DeviationEntry[];
}

export interface ProjectDocument {
  project: ProjectHeader;
  artefacts: Artefacts;
}

export interface ProjectMeta {
  revision: number;
  updatedAt: string;
  updatedBy: string;
  createdAt: string;
  createdBy: string;
  createdByEmail: string;
}

export type LoadedProject = ProjectDocument & ProjectMeta;

export interface ProjectSummary {
  workPackages: { count: number; progress: number; byStatus: Record<string, number> };
  milestonePlan: { progress: number; tasks: number; done: number; overdue: number };
  checklists: { count: number; progress: number };
  deviations?: { active: number };
  overall: number;
  nextMilestone: { key: string; date: string } | null;
  profile?: { tier: string; automation: string; automationType: string };
}

export interface ProjectListItem extends ProjectMeta {
  id: string;
  name: string;
  status: ProjectStatus;
  fbmId: string;
  customerName: string;
  region: string;
  location: string;
  summary: ProjectSummary;
}

export interface Suggestion {
  field: string;
  value: string;
  label: string;
  source: string;
  ref: string;
  role: DocRole;
}

export interface ExtractedBomRow {
  category: string;
  hardwareName: string;
  model: string;
  quantity: string;
  source: string;
}

export interface SourceDocument {
  id: string;
  filename: string;
  role: DocRole;
  contentType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
  extraction: {
    suggestions: Suggestion[];
    bom: ExtractedBomRow[];
    isLayoutCandidate: boolean;
    textPreview: string;
    error: string;
  };
}
