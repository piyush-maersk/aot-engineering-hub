// Assembles the 4-page Work Package (master prompt B3–B11) and its deviations from the templates.
// Used by the editor, the preview and the export model (exportModel.ts).
import { CANONICAL_LETTERS, displayLetterMap, referencesDeleted, toDisplayLetters } from "./appendix";
import { COMBINED_CODE, SCOPE_FIELDS, sortCodes } from "./factory";
import type { TemplateLibrary } from "./templates";
import type {
  DeliverableRow, DeviationEntry, EditableItem, Overview, ProjectDetails, Requirement, ScopeItem, SourceDocument, WorkPackage,
} from "./types";

export const TBC = "[TBC]";
export const NO_DATE = "[DD/MM/YYYY]";
export const TO_BE_PROVIDED = "[TO BE PROVIDED]";
export const NOT_APPLICABLE = "Not applicable to this work package.";

export function fmtDate(iso: string | undefined): string {
  if (!iso) return NO_DATE;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export const orTbc = (v: string | undefined) => (v && v.trim() ? v.trim() : TBC);

/** Exact label/value order of the Page 1 details table (B6). */
export const DETAIL_ROWS: [keyof ProjectDetails, string][][] = [
  [["customerName", "Customer Name"], ["region", "Region"], ["siteAddress", "Site Address"]],
  [["fbmId", "FbM ID"], ["location", "Location"], ["siteId", "Site ID"]],
  [["warehouseArea", "Warehouse area"], ["contractLength", "Contract length"], ["product", "Product"]],
  [["operationType", "Operation Type"], ["workingHours", "Working hours"], ["shifts", "Nº Shifts"]],
  [["automation", "Automation"], ["automationType", "Automation Type"], ["dailyThroughput", "Daily Throughput"]],
  [["wms", "WMS"], ["wcs", "WCS"], ["otherApp", "Other App"]],
];

export const ENGINEERING_GROUPS = [
  { label: "PLAN", items: [["MS1.1", "MS1.1 – Prov. Requirements"], ["MS1.2", "MS1.2 – Prov. Suppliers"], ["MS1.3", "MS1.3 – Prov. Design"]] },
  { label: "EXECUTE", items: [["MS2", "MS2 – FAT & Delivery"], ["MS3", "MS3 – Commissioning & UT"], ["MS4", "MS4 – Integration & UAT"]] },
  { label: "CLOSE/ HYPERCARE", items: [["MS5", "MS5 – Hypercare"], ["MS6", "MS6 – Business as Usual Support"]] },
] as const;

export function packageName(wp: WorkPackage, lib: TemplateLibrary): string {
  if (wp.mode === "COMBINED") return wp.combinedTitle || TBC;
  return lib.templates.find((t) => t.code === wp.templateCodes[0])?.name ?? TBC;
}

export const documentTitle = (wp: WorkPackage, lib: TemplateLibrary) =>
  `Automation & Operational Technology: ${packageName(wp, lib)} – Work Package`;

export function fileName(wp: WorkPackage, lib: TemplateLibrary, d: ProjectDetails): string {
  const part = (s: string) => orTbc(s).replace("[TBC]", "TBC").replace(/[&()/]/g, "").trim().replace(/\s+/g, "_");
  return `${part(d.customerName)}_${part(d.fbmId)}_${part(packageName(wp, lib))}_Work_Package_v${wp.documentControl.version || "1.0"}.docx`;
}

export const isDeviation = (i: EditableItem) => i.status !== "template";

// ------------------------------------------------------------------------------------------- Scope
export function visibleScopeItems(wp: WorkPackage): ScopeItem[] {
  const combined = wp.mode === "COMBINED";
  return wp.scopeItems.filter((s) =>
    s.templateCode === COMBINED_CODE ? combined : wp.templateCodes.includes(s.templateCode) && !(combined && s.field === "standards"));
}

export interface ScopeRow { label: string; lines: string[] }

export function buildScope(wp: WorkPackage, lib: TemplateLibrary): ScopeRow[] {
  const combined = wp.mode === "COMBINED";
  const items = visibleScopeItems(wp).filter((s) => s.status !== "deleted");
  const name = (code: string) => lib.templates.find((t) => t.code === code)?.name ?? code;
  const rows: ScopeRow[] = [];
  for (const { field, label } of SCOPE_FIELDS) {
    const lines: string[] = [];
    for (const code of [...sortCodes(wp.templateCodes), COMBINED_CODE]) {
      for (const s of items.filter((x) => x.templateCode === code && x.field === field)) {
        const text = s.text.trim();
        if (!text) continue;
        if (s.status === "added") lines.push(`• ${text}`);
        else if (combined && code !== COMBINED_CODE) lines.push(`• ${name(code)}: ${text}`);
        else lines.push(text);
      }
    }
    if (lines.length) rows.push({ label, lines });
  }
  return rows;
}

// ------------------------------------------------------------------------------------ Requirements
export interface ReqRow { id: string; text: string; header?: boolean; key?: string }

export function orderedRequirements(wp: WorkPackage, code: string, kind: "FR" | "TR"): Requirement[] {
  const reqs = wp.requirements.filter((r) => r.templateCode === code && r.kind === kind);
  return [...reqs.filter((r) => r.status !== "added"), ...reqs.filter((r) => r.status === "added")];
}

/** Final numbering (B9 step 4) after deletions; displayed appendix letters after appendix deletions. */
export function finalRequirementIds(wp: WorkPackage, lib: TemplateLibrary): Record<string, string> {
  const combined = wp.mode === "COMBINED";
  const out: Record<string, string> = {};
  for (const code of sortCodes(wp.templateCodes)) {
    const t = lib.templates.find((x) => x.code === code);
    if (!t) continue;
    for (const kind of ["FR", "TR"] as const) {
      orderedRequirements(wp, code, kind).filter((r) => r.status !== "deleted").forEach((r, i) => {
        const n = String(i + 1).padStart(2, "0");
        out[r.key] = combined ? `${kind}-${t.short}-${n}` : `${kind}-${n}`;
      });
    }
  }
  return out;
}

export function buildRequirements(wp: WorkPackage, lib: TemplateLibrary, kind: "FR" | "TR"): ReqRow[] {
  const ids = finalRequirementIds(wp, lib);
  const rows: ReqRow[] = [];
  for (const code of sortCodes(wp.templateCodes)) {
    const t = lib.templates.find((x) => x.code === code);
    if (!t) continue;
    if (wp.mode === "COMBINED") rows.push({ id: "", text: t.name, header: true });
    for (const r of orderedRequirements(wp, code, kind).filter((x) => x.status !== "deleted")) {
      rows.push({ id: ids[r.key] ?? "", text: toDisplayLetters(r.text.trim(), wp.deletedAppendices), key: r.key });
    }
  }
  return rows;
}

// ------------------------------------------------------------------------------------ Deliverables
export interface DeliverableView { key: string; milestone: string; phase: string; items: string[]; deadline: string }

export const deliverableItems = (text: string) => text.split("\n").map((l) => l.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean);

export function deliverableChanged(d: DeliverableRow): boolean {
  return d.text.trim() !== d.templateText.trim() || d.phase.trim() !== d.templatePhase.trim() || !!d.deadlineOverride;
}

export function buildDeliverables(wp: WorkPackage, overview: Overview): DeliverableView[] {
  return wp.deliverables.filter((d) => d.status !== "deleted").map((d) => ({
    key: d.key,
    milestone: d.milestone,
    phase: d.phase,
    items: deliverableItems(d.text),
    deadline: d.deadlineOverride || overview.engineeringMilestones[d.milestoneKey] || "",
  }));
}

// ---------------------------------------------------------------------------------------- Appendix
export interface AppendixView {
  letter: string; canonical: string; number: string; title: string; scope: string; body: string[]; placeholder?: string;
}

export function buildAppendix(wp: WorkPackage, lib: TemplateLibrary, overview: Overview, docs: SourceDocument[], includeDeleted = false): AppendixView[] {
  const templates = sortCodes(wp.templateCodes).map((c) => lib.templates.find((t) => t.code === c)!).filter(Boolean);
  const add = wp.appendixAdditions;
  const sourceDocs = docs.filter((d) => wp.sourceDocumentIds.includes(d.id));
  const map = displayLetterMap(wp.deletedAppendices ?? []);
  const out: AppendixView[] = [];
  for (const { letter: canonical, title } of lib.canonicalAppendix) {
    const deleted = map[canonical] === null;
    if (deleted && !includeDeleted) continue;
    const letter = map[canonical] ?? canonical;
    const idx = CANONICAL_LETTERS.indexOf(letter);
    const scope = templates.flatMap((t) => t.appendices.filter((a) => a.canonical === canonical).map((a) => a.summary)).join("; ");
    // T7 TR-08 references Appendix H without a template appendix summary (B9 step 5).
    const referenced = Boolean(scope) || (canonical === "H" && wp.templateCodes.includes("T7"));
    const content = (wp.appendixContent[canonical] ?? "").trim();
    const body: string[] = [];
    if (canonical === "A") wp.bom.forEach((b, i) => body.push(`${i + 1} | ${b.category || "–"} | ${b.hardwareName} | ${b.model || "–"} | ${b.quantity}`));
    if (canonical === "B" && overview.floorLayoutDocumentId) body.push("Figure 1: Floor layout");
    if (canonical === "D" && add.portUrlWhitelist.trim()) body.push(add.portUrlWhitelist.trim());
    if (canonical === "E" && add.barcodeRfidStandards.trim()) body.push(add.barcodeRfidStandards.trim());
    if (content) body.push(content);
    if (canonical === "J") {
      body.push(...sourceDocs.map((d) => `• ${d.filename}`));
      if (add.diagramAndDocumentLinks.trim()) body.push(add.diagramAndDocumentLinks.trim());
      if (add.otherAppendixNotes.trim()) body.push(add.otherAppendixNotes.trim());
    }
    const placeholder = body.length ? undefined : referenced ? TO_BE_PROVIDED : NOT_APPLICABLE;
    out.push({ letter, canonical, number: deleted ? "–" : `4.${idx + 1}`, title, scope, body, placeholder });
  }
  return out;
}

// -------------------------------------------------------------------------------------- Deviations
export interface LiveDeviation {
  key: string;
  section: string;
  itemRef: string;
  changeType: "Edited" | "Deleted" | "Added";
  templateText: string;
  newText: string;
  reason: string;
  changedBy: string;
  changedAt: string;
  missingReason: boolean;
  unconfirmed: boolean;
}

const FIELD_LABEL = Object.fromEntries(SCOPE_FIELDS.map((f) => [f.field, f.label]));
const CHANGE: Record<string, LiveDeviation["changeType"]> = { edited: "Edited", deleted: "Deleted", added: "Added" };

function deviationOf(i: EditableItem, section: string, itemRef: string, templateText: string, newText: string): LiveDeviation {
  return {
    key: i.key, section, itemRef, changeType: CHANGE[i.status]!, templateText, newText: i.status === "deleted" ? "" : newText,
    reason: i.reason.trim(), changedBy: i.editedBy, changedAt: i.editedAt,
    missingReason: !i.reason.trim(), unconfirmed: !i.confirmed,
  };
}

/**
 * Commit open edits of a list (immer draft): rows with a reason are confirmed (a typed reason is never discarded);
 * untouched edits (text back to the template, no reason) are reverted. Used by the "Done" checkbox and before export.
 */
export function finalizeEdits<T extends EditableItem>(items: T[], changed: (i: T) => boolean, reset: (i: T) => Partial<T>) {
  for (const i of items) {
    if (i.status === "template" || i.confirmed) continue;
    if (i.reason.trim()) i.confirmed = true;
    else if (i.status === "edited" && !changed(i)) Object.assign(i, reset(i), { status: "template", reason: "", confirmed: false });
  }
}

const textChanged = (i: { text: string; templateText: string }) => i.text.trim() !== i.templateText.trim();

export function finalizeWorkPackageEdits(wp: WorkPackage) {
  finalizeEdits(wp.scopeItems, textChanged, (i) => ({ text: i.templateText }));
  finalizeEdits(wp.requirements, textChanged, (i) => ({ text: i.templateText }));
  finalizeEdits(wp.deliverables, deliverableChanged, (i) => ({ text: i.templateText, phase: i.templatePhase, deadlineOverride: "" }));
}

export function liveDeviations(wp: WorkPackage, lib: TemplateLibrary): LiveDeviation[] {
  const out: LiveDeviation[] = [];
  const name = (code: string) => (code === COMBINED_CODE ? "Combined" : lib.templates.find((t) => t.code === code)?.short ?? code);
  for (const s of visibleScopeItems(wp).filter(isDeviation)) {
    out.push(deviationOf(s, "1. Scope of Work", `${name(s.templateCode)} – ${FIELD_LABEL[s.field]}`, s.templateText, s.text));
  }
  for (const kind of ["FR", "TR"] as const) {
    for (const code of sortCodes(wp.templateCodes)) {
      for (const r of orderedRequirements(wp, code, kind).filter(isDeviation)) {
        out.push(deviationOf(r, kind === "FR" ? "2.1 Functional Requirements" : "2.2 Technical Requirements",
          r.originalId ? `${code} ${r.originalId}` : `${code} new ${kind}`, r.templateText, r.text));
      }
    }
  }
  for (const d of wp.deliverables.filter(isDeviation)) {
    const show = (phase: string, text: string, deadline: string) =>
      [`Phase: ${phase}`, ...deliverableItems(text).map((l) => `• ${l}`), deadline ? `Deadline: ${fmtDate(deadline)}` : ""].filter(Boolean).join("\n");
    out.push(deviationOf(d, "3. Deliverables", d.milestone, show(d.templatePhase, d.templateText, ""), show(d.phase, d.text, d.deadlineOverride)));
  }
  return out;
}

/**
 * Upsert the work package's live deviations into the project register (immer draft). Only committed deviations
 * with a reason are registered; rows still being edited keep their existing entry. Registered deviations that no
 * longer exist are marked "Reverted". Returns the number of register changes.
 */
export function registerDeviations(
  register: DeviationEntry[], wpId: string, live: LiveDeviation[], via: string, user: string, now = new Date().toISOString(),
): number {
  let changes = 0;
  const liveKeys = new Set<string>();
  for (const d of live.filter((x) => !x.missingReason && !x.unconfirmed)) {
    const key = `${wpId}:${d.key}`;
    liveKeys.add(key);
    const existing = register.find((e) => e.key === key);
    const fields = {
      section: d.section, itemRef: d.itemRef, changeType: d.changeType, templateText: d.templateText, newText: d.newText,
      reason: d.reason, changedBy: d.changedBy, changedAt: d.changedAt,
    };
    if (existing) {
      const same = existing.status === "Active" && (Object.keys(fields) as (keyof typeof fields)[])
        .every((k) => k === "changedAt" || existing[k] === fields[k]);
      if (same) continue;
      Object.assign(existing, fields, { status: "Active", registeredAt: now, registeredBy: user || d.changedBy, registeredVia: via });
    } else {
      const n = register.reduce((m, e) => Math.max(m, Number(e.id.replace("DEV-", "")) || 0), 0) + 1;
      register.push({ id: `DEV-${String(n).padStart(3, "0")}`, key, wpId, ...fields, status: "Active",
        registeredAt: now, registeredBy: user || d.changedBy, registeredVia: via });
    }
    changes++;
  }
  const pending = new Set(live.filter((x) => x.missingReason || x.unconfirmed).map((x) => `${wpId}:${x.key}`));
  for (const e of register) {
    if (e.wpId === wpId && e.status === "Active" && !liveKeys.has(e.key) && !pending.has(e.key)) {
      Object.assign(e, { status: "Reverted", registeredAt: now, registeredBy: user || e.changedBy, registeredVia: via });
      changes++;
    }
  }
  return changes;
}

/** Keep the deviation tracker in step with every work package (called on each edit and on load). */
export function syncDeviationRegister(artefacts: { workPackages: WorkPackage[]; deviationRegister: DeviationEntry[] }, lib: TemplateLibrary): number {
  artefacts.deviationRegister ??= [];
  return artefacts.workPackages.reduce((n, wp) =>
    n + registerDeviations(artefacts.deviationRegister, wp.id, liveDeviations(wp, lib), "Auto-save", ""), 0);
}

// ---------------------------------------------------------------------------------- Gaps & issues
export interface PlaceholderItem { section: string; item: string; value: string; severity?: "warning" | "blocking" }

/** Remaining placeholders by section, plus warnings and blocking issues for export. */
export function remainingPlaceholders(wp: WorkPackage, lib: TemplateLibrary, overview: Overview, docs: SourceDocument[]): PlaceholderItem[] {
  const out: PlaceholderItem[] = [];
  const dc = wp.documentControl;
  if (!dc.issueDate) out.push({ section: "Document Control", item: "WP Issue Date", value: TBC });
  if (!dc.aotEngineerOwner) out.push({ section: "Document Control", item: "AOT Engineer Owner", value: TBC });
  for (const row of DETAIL_ROWS) for (const [k, label] of row) if (!overview.projectDetails[k]?.trim()) out.push({ section: "Project Details", item: label, value: TBC });
  const bm = overview.businessMilestones;
  ([["loiAward", "LOI/ Award"], ["siteAccess", "Site access"], ["gld", "GLD"], ["bau", "BAU"]] as const).forEach(([k, l]) => {
    if (!bm[k]) out.push({ section: "Business Milestones", item: l, value: NO_DATE });
  });
  for (const g of ENGINEERING_GROUPS) for (const [k, l] of g.items) if (!overview.engineeringMilestones[k]) out.push({ section: "Engineering Milestones", item: l, value: NO_DATE });
  for (const a of buildAppendix(wp, lib, overview, docs)) if (a.placeholder === TO_BE_PROVIDED) out.push({ section: "Appendix", item: `${a.number} Appendix ${a.letter}: ${a.title}`, value: TO_BE_PROVIDED });
  return out;
}

export function exportIssues(wp: WorkPackage, lib: TemplateLibrary): PlaceholderItem[] {
  const out: PlaceholderItem[] = [];
  for (const d of liveDeviations(wp, lib)) {
    if (d.missingReason) out.push({ section: d.section, item: d.itemRef, value: "Reason for the change is missing", severity: "blocking" });
  }
  const ids = finalRequirementIds(wp, lib);
  for (const r of wp.requirements.filter((x) => x.status !== "deleted")) {
    const hits = referencesDeleted(r.text, wp.deletedAppendices ?? []);
    if (hits.length) out.push({ section: "Requirements", item: ids[r.key] ?? r.originalId, value: `References a deleted appendix (${hits.join(", ")}) – shown as ${"[REMOVED]"}`, severity: "warning" });
  }
  return out;
}
