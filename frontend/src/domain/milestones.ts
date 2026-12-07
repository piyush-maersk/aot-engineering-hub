// AOT Milestone Plan (optimized 29-row template): due-date rules, schedule recompute, bands and Gantt window.
import type { Artefacts, DateSource, MilestoneActivity, MilestoneRule, MsStatus, Overview } from "./types";

export const BANDS = [
  { key: "MS1", label: "MS1 - PLANNING", milestones: ["MS1.1", "MS1.2", "MS1.3"] },
  { key: "MS2-4", label: "MS2-4 EXECUTE", milestones: ["MS2", "MS3", "MS4"] },
  { key: "MS5", label: "MS5 - MONITORING", milestones: ["MS5"] },
  { key: "MS6", label: "MS6 - BAU", milestones: ["MS6"] },
] as const;

export const MILESTONES = [
  { key: "MS1.1", name: "MS1.1 Prov. Requirements" },
  { key: "MS1.2", name: "MS1.2 Prov. of Suppliers" },
  { key: "MS1.3", name: "MS1.3 Prov. of Designs" },
  { key: "MS2", name: "MS2 FAT & Delivery" },
  { key: "MS3", name: "MS3 Commissioning & Unit Testing" },
  { key: "MS4", name: "MS4 Integration & User Acceptance" },
  { key: "MS5", name: "MS5 Close/Hypercare" },
  { key: "MS6", name: "MS6 BAU" },
] as const;

export const SOURCE_LABEL: Record<string, string> = {
  loiAward: "LOI/ Award", siteAccess: "Site access", gld: "GLD", bau: "BAU",
  "MS1.1": "MS1.1", "MS1.2": "MS1.2", "MS1.3": "MS1.3", MS2: "MS2", MS3: "MS3", MS4: "MS4", MS5: "MS5", MS6: "MS6",
};

const BUSINESS_SOURCES = ["loiAward", "siteAccess", "gld", "bau"];

export const STATUS_PROGRESS: Record<MsStatus, number | null> = {
  "Not Started": 0, "In Progress": 50, Complete: 100, "Not Applicable": null,
};

export function addDays(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

export function sourceDate(overview: Overview, source: DateSource): string {
  if (BUSINESS_SOURCES.includes(source)) return overview.businessMilestones[source as keyof Overview["businessMilestones"]] ?? "";
  return overview.engineeringMilestones[source] ?? "";
}

/** Hypercare rows: GLD + 30 days with automation, + 7 days without (empty Automation counts as YES). */
export const hypercareDays = (overview: Overview) => (overview.projectDetails.automation === "NO" ? 7 : 30);

export function ruleLabel(rule: MilestoneRule, activities: MilestoneActivity[], overview?: Overview): string {
  const num = (id: string) => activities.find((a) => a.id === id)?.number;
  const off = (n: number) => (n ? ` ${n > 0 ? "+" : "−"} ${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"}` : "");
  switch (rule.type) {
    case "date":
      return `${SOURCE_LABEL[rule.source] ?? rule.source}${off(rule.offset)}${rule.fallback ? ` (else ${ruleLabel(rule.fallback, activities, overview)})` : ""}`;
    case "after": {
      const n = num(rule.ref);
      return n ? `#${n}${off(rule.offset)}` : "manual (linked activity removed)";
    }
    case "hypercare":
      return `${SOURCE_LABEL[rule.source]} + ${overview ? hypercareDays(overview) : "30 / 7"} days (automation ${overview?.projectDetails.automation === "NO" ? "NO" : "YES"})`;
    default:
      return "manual entry";
  }
}

/** Due date per activity id. Overridden rows keep the user's value and still feed rows that depend on them. */
export function computeDueDates(activities: MilestoneActivity[], overview: Overview): Record<string, string> {
  const byId = new Map(activities.map((a) => [a.id, a]));
  const memo = new Map<string, string>();
  const visiting = new Set<string>();

  const evalRule = (rule: MilestoneRule): string => {
    switch (rule.type) {
      case "date": {
        const base = sourceDate(overview, rule.source);
        if (base) return addDays(base, rule.offset ?? 0);
        return rule.fallback ? evalRule(rule.fallback) : "";
      }
      case "after": {
        const base = due(rule.ref);
        return base ? addDays(base, rule.offset ?? 0) : "";
      }
      case "hypercare": {
        const base = sourceDate(overview, rule.source);
        return base ? addDays(base, hypercareDays(overview)) : "";
      }
      default:
        return "";
    }
  };

  const due = (id: string): string => {
    if (memo.has(id)) return memo.get(id)!;
    const a = byId.get(id);
    if (!a || visiting.has(id)) return "";
    visiting.add(id);
    const value = a.dueOverridden || a.rule?.type === "manual" || !a.rule ? a.dueDate : evalRule(a.rule);
    visiting.delete(id);
    memo.set(id, value);
    return value;
  };

  return Object.fromEntries(activities.map((a) => [a.id, due(a.id)]));
}

/** Mutates (immer draft) – writes calculated due dates for rows that are not overridden or manual. */
export function applySchedule(artefacts: Artefacts): void {
  const activities = artefacts.milestonePlan?.activities;
  if (!activities?.length) return;
  const due = computeDueDates(activities, artefacts.overview);
  for (const a of activities) {
    if (a.dueOverridden || a.rule?.type === "manual") continue;
    const next = due[a.id] ?? "";
    if (a.dueDate !== next) a.dueDate = next;
  }
}

export const isCalculated = (a: MilestoneActivity) => !!a.rule && a.rule.type !== "manual";

export function isOverdue(a: MilestoneActivity, today = new Date().toISOString().slice(0, 10)): boolean {
  return !!a.dueDate && a.dueDate < today && a.status !== "Complete" && a.status !== "Not Applicable";
}

export function barStatus(a: MilestoneActivity): string {
  return isOverdue(a) ? "Overdue" : a.status;
}

export function barRange(a: MilestoneActivity): { start: string; end: string } | null {
  const end = a.dueDate || a.plannedCompleteDate;
  if (!end) return null;
  const days = Number(a.durationDays);
  const start = Number.isFinite(days) && days > 1 ? addDays(end, -(days - 1)) : end;
  return { start, end };
}

/** Weekly Gantt window: Monday before the earliest bar to the last bar (max 104 weeks). */
export function ganttWindow(activities: MilestoneActivity[]): { start: string; weeks: number } | null {
  const ranges = activities.map(barRange).filter((r): r is { start: string; end: string } => !!r);
  if (!ranges.length) return null;
  const min = ranges.map((r) => r.start).sort()[0]!;
  const max = ranges.map((r) => r.end).sort().at(-1)!;
  const d = new Date(`${min}T00:00:00Z`);
  const start = addDays(min, -((d.getUTCDay() + 6) % 7));
  const weeks = Math.min(104, Math.floor((Date.parse(`${max}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / (7 * 86_400_000)) + 1);
  return { start, weeks };
}

export function milestoneName(key: string): string {
  return MILESTONES.find((m) => m.key === key)?.name ?? key;
}

export function bandOf(milestone: string): string {
  return BANDS.find((b) => (b.milestones as readonly string[]).includes(milestone))?.label ?? "";
}
