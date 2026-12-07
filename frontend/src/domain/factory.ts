import { remapAppendixRefs } from "./appendix";
import type { TemplateLibrary } from "./templates";
import type {
  DeliverableRow, EditableItem, MilestoneActivity, Requirement, ScopeField, ScopeItem, WorkPackage,
} from "./types";

export const COMBINED_CODE = "_combined";
export const SCOPE_FIELDS: { field: ScopeField; label: string }[] = [
  { field: "objective", label: "Objective" },
  { field: "coverage", label: "Coverage" },
  { field: "standards", label: "Standards" },
  { field: "clarifications", label: "Clarifications" },
  { field: "exclusions", label: "Exclusions" },
];
const T_ORDER = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"];

export const sortCodes = (codes: string[]) => [...new Set(codes)].sort((a, b) => T_ORDER.indexOf(a) - T_ORDER.indexOf(b));

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

export function nextId(prefix: string, existing: string[], pad = 2): string {
  const max = existing.reduce((m, id) => {
    const n = Number(id.replace(`${prefix}-`, ""));
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(pad, "0")}`;
}

const editable = (key: string, templateText: string): EditableItem => ({
  key, templateText, text: templateText, status: "template", reason: "", confirmed: false, editedBy: "", editedAt: "",
});

export function combinedStandardsText(lib: TemplateLibrary, codes: string[]): string {
  return lib.combinedStandards + (codes.includes("T8") ? lib.combinedStandardsT8Suffix : "");
}

export function templateScopeItems(lib: TemplateLibrary, code: string): ScopeItem[] {
  const t = lib.templates.find((x) => x.code === code);
  if (!t) return [];
  return SCOPE_FIELDS.filter(({ field }) => t.scope[field]).map(({ field }) => ({
    ...editable(`${code}-${field}`, t.scope[field]!), templateCode: code, field,
  }));
}

export function templateRequirements(lib: TemplateLibrary, code: string): Requirement[] {
  const t = lib.templates.find((x) => x.code === code);
  if (!t) return [];
  const make = (kind: "FR" | "TR") => (r: { id: string; text: string }): Requirement => ({
    ...editable(`${code}-${r.id}`, remapAppendixRefs(r.text, t)), templateCode: code, kind, originalId: r.id,
  });
  return [...t.functionalRequirements.map(make("FR")), ...t.technicalRequirements.map(make("TR"))];
}

export function templateDeliverables(lib: TemplateLibrary): DeliverableRow[] {
  return lib.deliverables.map((d) => ({
    ...editable(d.milestoneKey, d.items.join("\n")), milestoneKey: d.milestoneKey, milestone: d.milestone,
    templatePhase: d.phase, phase: d.phase, deadlineOverride: "",
  }));
}

export function newWorkPackage(
  lib: TemplateLibrary,
  opts: { id: string; mode: "SEPARATE" | "COMBINED"; codes: string[]; combinedTitle?: string; owner?: string },
): WorkPackage {
  const wp: WorkPackage = {
    id: opts.id,
    schemaVersion: 2,
    mode: opts.mode,
    templateCodes: [],
    combinedTitle: opts.combinedTitle ?? "IT-OT Automation",
    status: "Draft",
    templateLibraryVersion: lib.version,
    documentControl: { version: "1.0", issueDate: "", aotEngineerOwner: opts.owner ?? "" },
    scopeItems: [],
    scopeReviewed: false,
    requirements: [],
    requirementsReviewed: false,
    deliverables: templateDeliverables(lib),
    deliverablesReviewed: false,
    bomQuantitySource: "ESTIMATION_DETAILS",
    bom: [],
    stationDistribution: [],
    appendixAdditions: { portUrlWhitelist: "", barcodeRfidStandards: "", diagramAndDocumentLinks: "", otherAppendixNotes: "" },
    appendixContent: {},
    deletedAppendices: [],
    sourceDocumentIds: [],
  };
  syncTemplates(wp, lib, opts.codes);
  return wp;
}

/** Change the selected templates / mode while keeping edits already made for templates that stay. */
export function syncTemplates(wp: WorkPackage, lib: TemplateLibrary, nextCodes: string[]): void {
  const codes = sortCodes(nextCodes);
  const keep = <T extends { templateCode: string }>(items: T[]) => items.filter((i) => codes.includes(i.templateCode));
  const added = codes.filter((c) => !wp.templateCodes.includes(c));
  const reqs = [...keep(wp.requirements), ...added.flatMap((c) => templateRequirements(lib, c))];
  wp.requirements = codes.flatMap((c) => reqs.filter((r) => r.templateCode === c));
  const scope = [...keep(wp.scopeItems), ...added.flatMap((c) => templateScopeItems(lib, c))];
  const ordered = codes.flatMap((c) => scope.filter((s) => s.templateCode === c));
  const combined = wp.scopeItems.find((s) => s.templateCode === COMBINED_CODE)
    ?? { ...editable(`${COMBINED_CODE}-standards`, ""), templateCode: COMBINED_CODE, field: "standards" as const };
  const combinedText = combinedStandardsText(lib, codes);
  if (combined.status === "template" || combined.text === combined.templateText) {
    combined.text = combinedText;
    combined.status = "template";
  }
  combined.templateText = combinedText;
  wp.scopeItems = [...ordered, combined];
  wp.templateCodes = codes;
}

/** Upgrade a work package saved before deviation tracking (KEEP/TAILOR/EXCLUDE/ADD model). */
export function migrateWorkPackage(raw: WorkPackage, lib: TemplateLibrary): WorkPackage {
  if (raw.schemaVersion === 2) return raw;
  const old = raw as unknown as Record<string, any>;
  const fresh = newWorkPackage(lib, { id: raw.id, mode: raw.mode, codes: raw.templateCodes, combinedTitle: raw.combinedTitle });
  const migrated = (text: string): Partial<EditableItem> => ({ text, reason: "Migrated from previous version", confirmed: true });
  for (const r of (old.requirements ?? []) as Record<string, string>[]) {
    const target = fresh.requirements.find((x) => x.key === r.key);
    const t = lib.templates.find((x) => x.code === r.templateCode);
    if (r.action === "TAILOR" && target && r.tailoring?.trim()) {
      const sentence = /^for this project,/i.test(r.tailoring.trim()) ? r.tailoring.trim() : `For this project, ${r.tailoring.trim()}`;
      Object.assign(target, migrated(`${target.templateText} ${sentence}`), { status: "edited", reason: r.source || "Migrated TAILOR" });
    } else if (r.action === "EXCLUDE" && target) {
      Object.assign(target, { status: "deleted", reason: r.source || "Migrated EXCLUDE" });
    } else if (r.action === "ADD") {
      fresh.requirements.push({
        ...editable(r.key || `ADD-${uid()}`, ""), ...migrated(t ? remapAppendixRefs(r.text ?? "", t) : r.text ?? ""),
        status: "added", reason: r.source || "Migrated ADD", templateCode: r.templateCode, kind: r.kind as "FR" | "TR", originalId: "",
      });
    }
  }
  const scope = (old.scope ?? {}) as Record<string, { objectiveNote?: string; coverageNote?: string; exclusions?: { item: string; source: string }[]; reviewed?: boolean }>;
  for (const [code, notes] of Object.entries(scope)) {
    const targetCode = code === COMBINED_CODE ? fresh.templateCodes[0] : code;
    for (const [field, note] of [["objective", notes.objectiveNote], ["coverage", notes.coverageNote]] as const) {
      const item = fresh.scopeItems.find((s) => s.templateCode === targetCode && s.field === field);
      if (item && note?.trim()) Object.assign(item, migrated(`${item.text} ${note.trim()}`), { status: "edited" });
    }
    for (const e of notes.exclusions ?? []) {
      if (!e.item?.trim()) continue;
      fresh.scopeItems.push({
        ...editable(`${targetCode}-exclusion-${uid()}`, ""), ...migrated(`${e.item}${e.source ? ` (Source: ${e.source})` : ""}`),
        status: "added", templateCode: targetCode ?? "", field: "exclusions",
      });
    }
  }
  const codes = Object.keys(scope).filter((c) => c !== COMBINED_CODE);
  return {
    ...fresh,
    status: raw.status,
    templateLibraryVersion: raw.templateLibraryVersion,
    documentControl: raw.documentControl,
    scopeReviewed: codes.length > 0 && codes.every((c) => scope[c]?.reviewed),
    requirementsReviewed: Boolean(old.requirementsReviewed),
    bomQuantitySource: raw.bomQuantitySource,
    bom: raw.bom ?? [],
    stationDistribution: raw.stationDistribution ?? [],
    appendixAdditions: raw.appendixAdditions ?? fresh.appendixAdditions,
    appendixContent: raw.appendixContent ?? {},
    sourceDocumentIds: raw.sourceDocumentIds ?? [],
  };
}

export function newActivity(existing: MilestoneActivity[], milestone: string): MilestoneActivity {
  return {
    id: nextId("MP", existing.map((a) => a.id)), number: existing.reduce((m, a) => Math.max(m, a.number), 0) + 1,
    milestone, activity: "", responsible: "", supportedBy: "", durationDays: "", dueDate: "", dueOverridden: false,
    plannedCompleteDate: "", actualCompleteDate: "", status: "Not Started", comments: "", rule: { type: "manual" },
  };
}

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
