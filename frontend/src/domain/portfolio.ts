// Portfolio dashboard rollups, computed live from the project list (GET /projects).
import { TIERS } from "../modules/overview/fields";
import { PROJECT_STATUSES, type ProjectListItem } from "./types";

export { TIERS };
export const REGIONS = ["APA", "EUR", "IMEA", "NAM", "LAM"] as const;
export const NOT_SET = "Not set";

/** One fixed colour per region, used everywhere on the dashboard. */
export const REGION_COLORS: Record<string, string> = {
  APA: "#42B0D5", EUR: "#003B5C", IMEA: "#008C95", NAM: "#7B5EA7", LAM: "#E87722", [NOT_SET]: "#B8C4CC",
};
export const TIER_COLORS: Record<string, string> = {
  "Tier 1": "#1F3A5F", "Tier 2": "#3E6C99", "Tier 3": "#7FA7CC", "Tier 4": "#C3D7EA", [NOT_SET]: "#E3E8EC",
};
export const AUTOMATION_GROUPS = ["Yes", "No", NOT_SET] as const;
export const AUTOMATION_COLORS: Record<string, string> = { Yes: "#008C95", No: "#5A6B78", [NOT_SET]: "#C9D2D8" };

export interface DashboardFilters {
  region: string;
  tier: string;
  status: string;
  automation: string;
  country: string;
  search: string;
}
export const ALL = "All";
export const EMPTY_FILTERS: DashboardFilters = { region: ALL, tier: ALL, status: ALL, automation: ALL, country: ALL, search: "" };

export const regionOf = (p: ProjectListItem) => ((REGIONS as readonly string[]).includes(p.region) ? p.region : NOT_SET);
export const tierOf = (p: ProjectListItem) => ((TIERS as readonly string[]).includes(p.summary?.profile?.tier ?? "") ? p.summary!.profile!.tier : NOT_SET);
export const automationOf = (p: ProjectListItem) => {
  const a = (p.summary?.profile?.automation ?? "").toUpperCase();
  return a === "YES" ? "Yes" : a === "NO" ? "No" : NOT_SET;
};
/** Country = last part of "City, Country". */
export const countryOf = (p: ProjectListItem) => {
  const parts = (p.location ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1]! : NOT_SET;
};
export const isDelayed = (p: ProjectListItem) => (p.summary?.milestonePlan?.overdue ?? 0) > 0;
export const progressOf = (p: ProjectListItem) => p.summary?.overall ?? 0;

/** Completion across projects: every project counts once (not an average of regional averages). */
export const averageProgress = (list: ProjectListItem[]) => (list.length ? list.reduce((a, p) => a + progressOf(p), 0) / list.length : 0);

export function filterProjects(list: ProjectListItem[], f: DashboardFilters): ProjectListItem[] {
  const q = f.search.trim().toLowerCase();
  return list.filter((p) =>
    (f.region === ALL || regionOf(p) === f.region) &&
    (f.tier === ALL || tierOf(p) === f.tier) &&
    (f.status === ALL || p.status === f.status) &&
    (f.automation === ALL || automationOf(p) === f.automation) &&
    (f.country === ALL || countryOf(p) === f.country) &&
    (!q || [p.name, p.customerName, p.fbmId].some((v) => v?.toLowerCase().includes(q))));
}

export interface GroupStat { key: string; count: number; progress: number; share: number }

/** Count + completion per group, in the given key order; groups without projects are kept (count 0). */
export function groupStats(list: ProjectListItem[], keyOf: (p: ProjectListItem) => string, keys: readonly string[]): GroupStat[] {
  const extra = [...new Set(list.map(keyOf))].filter((k) => !keys.includes(k));
  return [...keys, ...extra].map((key) => {
    const items = list.filter((p) => keyOf(p) === key);
    return { key, count: items.length, progress: averageProgress(items), share: list.length ? (100 * items.length) / list.length : 0 };
  });
}

export const statusStats = (list: ProjectListItem[]) => groupStats(list, (p) => p.status, PROJECT_STATUSES);
export const regionStats = (list: ProjectListItem[]) => groupStats(list, regionOf, REGIONS).filter((g) => g.key !== NOT_SET || g.count > 0);
export const tierStats = (list: ProjectListItem[]) => groupStats(list, tierOf, [...TIERS, NOT_SET]);
export const automationStats = (list: ProjectListItem[]) => groupStats(list, automationOf, AUTOMATION_GROUPS);

export function portfolioKpis(list: ProjectListItem[]) {
  return {
    total: list.length,
    progress: averageProgress(list),
    active: list.filter((p) => p.status !== "Cancel" && p.status !== "MS6 - BAU").length,
    delayed: list.filter(isDelayed).length,
    bau: list.filter((p) => p.status === "MS6 - BAU").length,
  };
}

export const countries = (list: ProjectListItem[]) => [...new Set(list.map(countryOf))].filter((c) => c !== NOT_SET).sort();
