// Resolved export documents (blocks) sent to POST /projects/{id}/export. Layout is rendered by the backend.
import { bandOf, barRange, barStatus, BANDS, ganttWindow, milestoneName } from "./milestones";
import {
  buildAppendix, buildDeliverables, buildRequirements, buildScope, DETAIL_ROWS, documentTitle, ENGINEERING_GROUPS, fileName,
  fmtDate, orTbc,
} from "./render";
import type { TemplateLibrary } from "./templates";
import type { DeviationEntry, ProjectDocument, SourceDocument, WorkPackage } from "./types";

export type ExportFormat = "docx" | "pdf" | "xlsx";
export const FORMAT_LABEL: Record<ExportFormat, string> = { docx: "Word", pdf: "PDF", xlsx: "Excel" };

interface Cell { text: string; label?: boolean; colspan?: number }
interface Row { cells?: Cell[]; kind?: "sub"; band?: string; bar?: { start: string; end: string; status: string }; label?: string }
type Block =
  | { type: "heading"; text: string; level: 1 | 2 | 3 }
  | { type: "paragraph"; text: string; bold?: boolean; italic?: boolean }
  | { type: "table"; columns?: string[]; widths?: number[]; rows: Row[] }
  | { type: "image"; documentId: string }
  | { type: "plan"; columns: string[]; widths: number[]; rows: Row[]; gantt: { start: string; weeks: number } | null };

export interface ExportModel {
  kind: "workPackage" | "milestonePlan" | "deviations";
  title: string;
  fileName: string;
  orientation?: "portrait" | "landscape";
  sections: { name: string; blocks: Block[] }[];
}

const c = (text: string, extra: Partial<Cell> = {}): Cell => ({ text, ...extra });
const label = (text: string) => c(text, { label: true });

export function workPackageExport(doc: ProjectDocument, wp: WorkPackage, lib: TemplateLibrary, docs: SourceDocument[]): ExportModel {
  const overview = doc.artefacts.overview;
  const d = overview.projectDetails;
  const bm = overview.businessMilestones;
  const em = overview.engineeringMilestones;
  const title = documentTitle(wp, lib);
  const groups = ENGINEERING_GROUPS.map((g) => ({ ...g, items: g.items.filter(([k]) => k !== "MS6") }));

  const page1: Block[] = [
    { type: "heading", level: 1, text: title },
    { type: "heading", level: 3, text: "Document Control" },
    { type: "table", rows: [{ cells: [label("Version No."), c(orTbc(wp.documentControl.version)), label("WP Issue Date"),
      c(fmtDate(wp.documentControl.issueDate)), label("AOT Engineer Owner"), c(orTbc(wp.documentControl.aotEngineerOwner))] }] },
    { type: "heading", level: 3, text: "Project Overview & Warehouse Details" },
    overview.floorLayoutDocumentId ? { type: "image", documentId: overview.floorLayoutDocumentId } : { type: "paragraph", text: "[Insert floor layout]" },
    { type: "table", widths: [1, 1, 1, 1, 1, 1], rows: [
      ...DETAIL_ROWS.map((row) => ({ cells: row.flatMap(([k, l]) => [label(l), c(orTbc(d[k]))]) })),
      { cells: [label("Additional Comments"), c(d.additionalComments ?? "", { colspan: 5 })] },
    ] },
    ...(overview.projectContext.trim() ? [
      { type: "heading", level: 3, text: "Additional Project Context" } as Block,
      { type: "paragraph", text: overview.projectContext.trim() } as Block,
    ] : []),
    { type: "heading", level: 3, text: "Project Timelines" },
    { type: "paragraph", text: "Business Milestones:", bold: true },
    { type: "table", rows: [{ cells: [c(`LOI/ Award: ${fmtDate(bm.loiAward)}`), c(`Site access: ${fmtDate(bm.siteAccess)}`),
      c(`GLD: ${fmtDate(bm.gld)}`), c(`BAU: ${fmtDate(bm.bau)}`)] }] },
    { type: "paragraph", text: "Engineering Milestones:", bold: true },
    { type: "table", widths: [22, 11.3, 22, 11.3, 22, 11.4], rows: [
      { kind: "sub", cells: groups.map((g) => c(g.label, { colspan: 2 })) },
      // One milestone per row so every date sits next to its label.
      ...[0, 1, 2].map((i) => ({ cells: groups.flatMap((g) => {
        const item = g.items[i];
        return item ? [c(item[1]), c(fmtDate(em[item[0]]))] : [c(""), c("")];
      }) })),
    ] },
    { type: "heading", level: 2, text: "1. Scope of Work" },
    { type: "table", columns: ["Classification", "Description"], widths: [20, 80],
      rows: buildScope(wp, lib).map((r) => ({ cells: [label(r.label), c(r.lines.join("\n"))] })) },
  ];

  const reqTable = (kind: "FR" | "TR"): Block => ({
    type: "table", columns: ["ID", "Requirement"], widths: [15, 85],
    rows: buildRequirements(wp, lib, kind).map((r) => (r.header
      ? { kind: "sub" as const, cells: [c(r.text, { colspan: 2 })] }
      : { cells: [label(r.id), c(r.text)] })),
  });

  const page4: Block[] = [{ type: "heading", level: 2, text: "4. Appendix" }];
  for (const a of buildAppendix(wp, lib, overview, docs)) {
    page4.push({ type: "heading", level: 3, text: `${a.number} Appendix ${a.letter}: ${a.title}` });
    if (a.scope) page4.push({ type: "paragraph", text: `Scope: ${a.scope}`, italic: true });
    if (a.canonical === "A" && wp.bom.length) {
      page4.push({ type: "table", columns: ["#", "Category", "Hardware Name", "Model / Part Number", "Quantity"], widths: [6, 22, 34, 26, 12],
        rows: wp.bom.map((b, i) => ({ cells: [c(String(i + 1)), c(b.category || "–"), c(b.hardwareName), c(b.model || "–"), c(b.quantity)] })) });
      if (wp.stationDistribution.length) {
        page4.push({ type: "table", columns: ["Area / Station Type", "Quantity"], widths: [70, 30],
          rows: wp.stationDistribution.map((s) => ({ cells: [c(s.area), c(s.quantity)] })) });
      }
      if (wp.appendixContent.A?.trim()) page4.push({ type: "paragraph", text: wp.appendixContent.A.trim() });
    } else if (a.placeholder) {
      page4.push({ type: "paragraph", text: a.placeholder });
    } else {
      a.body.forEach((line) => page4.push({ type: "paragraph", text: line }));
    }
  }

  return {
    kind: "workPackage",
    title,
    fileName: fileName(wp, lib, d).replace(/\.docx$/, ""),
    sections: [
      { name: "Page 1 – Overview & Scope", blocks: page1 },
      { name: "Page 2 – Requirements", blocks: [
        { type: "heading", level: 2, text: "2. Requirements" },
        { type: "heading", level: 3, text: "2.1 Functional Requirements" }, reqTable("FR"),
        { type: "heading", level: 3, text: "2.2 Technical Requirements" }, reqTable("TR"),
      ] },
      { name: "Page 3 – Deliverables", blocks: [
        { type: "heading", level: 2, text: "3. Deliverables" },
        { type: "table", columns: ["Milestone", "Phase", "Task / Deliverables", "Deadline"], widths: [12, 20, 53, 15],
          rows: buildDeliverables(wp, overview).map((r) => ({ cells: [c(r.milestone), c(r.phase), c(r.items.map((i) => `• ${i}`).join("\n")), c(fmtDate(r.deadline))] })) },
      ] },
      { name: "Page 4 – Appendix", blocks: page4 },
    ],
  };
}

export const MILESTONE_COLUMNS = ["#", "Phase", "Activity", "Responsible", "Supported by", "Duration (days)", "Due Date",
  "Planned Complete Date", "Actual Complete Date", "Status", "Comments"];

export function milestonePlanExport(doc: ProjectDocument): ExportModel {
  const activities = doc.artefacts.milestonePlan.activities;
  const d = doc.artefacts.overview.projectDetails;
  const rows: Row[] = [];
  for (const band of BANDS) {
    rows.push({ band: band.label });
    for (const a of activities.filter((x) => bandOf(x.milestone) === band.label)) {
      const range = barRange(a);
      rows.push({
        cells: [c(String(a.number)), c(milestoneName(a.milestone)), c(a.activity), c(a.responsible), c(a.supportedBy), c(a.durationDays),
          c(a.dueDate ? fmtDate(a.dueDate) : ""), c(a.plannedCompleteDate ? fmtDate(a.plannedCompleteDate) : ""),
          c(a.actualCompleteDate ? fmtDate(a.actualCompleteDate) : ""), c(a.status), c(a.comments)],
        bar: range ? { ...range, status: barStatus(a) } : undefined,
        label: `${a.number}. ${a.activity}`,
      });
    }
  }
  const name = [d.customerName, doc.project.name].filter(Boolean)[0] ?? doc.project.name;
  return {
    kind: "milestonePlan",
    title: `${name.toUpperCase()} – AOT MILESTONE PLAN`,
    fileName: `${(d.customerName || doc.project.name).replace(/\s+/g, "_")}_${d.fbmId || "TBC"}_AOT_Milestone_Plan`,
    orientation: "landscape",
    sections: [{ name: "Milestone Plan", blocks: [
      { type: "plan", columns: MILESTONE_COLUMNS, widths: [3, 10, 17, 9, 10, 6, 8, 8, 8, 8, 13], rows, gantt: ganttWindow(activities) },
    ] }],
  };
}

export function deviationsExport(doc: ProjectDocument, entries: DeviationEntry[]): ExportModel {
  const d = doc.artefacts.overview.projectDetails;
  return {
    kind: "deviations",
    title: `${doc.project.name} – Deviation tracker`,
    fileName: `${(d.customerName || doc.project.name).replace(/\s+/g, "_")}_${d.fbmId || "TBC"}_Deviation_Tracker`,
    orientation: "landscape",
    sections: [{ name: "Deviations", blocks: [
      { type: "heading", level: 2, text: `${doc.project.name} – Deviation tracker` },
      { type: "table", widths: [5, 5, 10, 9, 6, 17, 17, 13, 9, 9],
        columns: ["ID", "WP", "Section", "Item", "Change", "Template text", "New text", "Reason", "Changed by", "Registered"],
        rows: entries.map((e) => ({ cells: [c(e.id), c(e.wpId), c(e.section), c(e.itemRef), c(`${e.changeType}${e.status === "Reverted" ? " (reverted)" : ""}`),
          c(e.templateText), c(e.newText), c(e.reason), c(e.changedBy), c(`${fmtDate(e.registeredAt.slice(0, 10))} · ${e.registeredVia}`)] })) },
    ] }],
  };
}
