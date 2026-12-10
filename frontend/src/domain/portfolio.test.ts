import { describe, expect, it } from "vitest";
import { averageProgress, countryOf, EMPTY_FILTERS, filterProjects, portfolioKpis, regionStats, tierOf } from "./portfolio";
import type { ProjectListItem } from "./types";

const project = (over: Partial<ProjectListItem> & { overall?: number; overdue?: number; tier?: string; automation?: string }): ProjectListItem => ({
  id: over.id ?? Math.random().toString(36), name: over.name ?? "P", status: over.status ?? "Not started", fbmId: "", customerName: "",
  region: over.region ?? "", location: over.location ?? "", revision: 1, updatedAt: "", updatedBy: "", createdAt: "", createdBy: "", createdByEmail: "",
  summary: {
    workPackages: { count: 0, progress: 0, byStatus: {} }, milestonePlan: { progress: 0, tasks: 0, done: 0, overdue: over.overdue ?? 0 },
    checklists: { count: 0, progress: 0 }, overall: over.overall ?? 0, nextMilestone: null,
    profile: { tier: over.tier ?? "", automation: over.automation ?? "", automationType: "" },
  },
});

describe("portfolio dashboard rollups", () => {
  const list = [
    project({ region: "APA", overall: 90 }),
    project({ region: "EUR", overall: 10 }),
    project({ region: "EUR", overall: 20, overdue: 2, status: "MS6 - BAU", tier: "Tier 2", location: "Fredericia, Denmark" }),
  ];

  it("weights global progress by project, not by region", () => {
    expect(averageProgress(list)).toBe(40);                     // (90 + 10 + 20) / 3, not (90 + 15) / 2
    const eur = regionStats(list).find((r) => r.key === "EUR")!;
    expect([eur.count, eur.progress]).toEqual([2, 15]);
  });

  it("counts delayed / active projects and reads tier and country", () => {
    expect(portfolioKpis(list)).toMatchObject({ total: 3, delayed: 1, active: 2, bau: 1 });
    expect(tierOf(list[2]!)).toBe("Tier 2");
    expect(tierOf(list[0]!)).toBe("Not set");
    expect(countryOf(list[2]!)).toBe("Denmark");
  });

  it("filters by region and tier together", () => {
    expect(filterProjects(list, { ...EMPTY_FILTERS, region: "EUR", tier: "Tier 2" })).toHaveLength(1);
  });
});
