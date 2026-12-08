import { describe, expect, it } from "vitest";
import libJson from "../../../backend/app/template_library/work_package_templates.json";
import planJson from "../../../backend/app/template_library/milestone_plan_template.json";
import { remapAppendixRefs, toCanonicalLetters, toDisplayLetters } from "./appendix";
import { newWorkPackage } from "./factory";
import { applySchedule } from "./milestones";
import {
  buildAppendix, buildRequirements, buildScope, fileName, finalizeWorkPackageEdits, liveDeviations, registerDeviations, syncDeviationRegister, TO_BE_PROVIDED,
} from "./render";
import type { TemplateLibrary } from "./templates";
import type { Artefacts, DeviationEntry, MilestoneActivity, Overview, ProjectDetails } from "./types";

const lib = libJson as unknown as TemplateLibrary;
const tpl = (code: string) => lib.templates.find((t) => t.code === code)!;
const overview = (over: Partial<Overview> = {}) => ({
  projectDetails: { automation: "" }, businessMilestones: { loiAward: "", siteAccess: "", gld: "", bau: "" },
  engineeringMilestones: {}, floorLayoutDocumentId: "", projectContext: "", ...over,
}) as unknown as Overview;

describe("work package rendering (master prompt B3–B11)", () => {
  it("renumbers requirements after a delete and uses edited text", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    Object.assign(wp.requirements.find((r) => r.originalId === "FR-02")!, { status: "deleted", reason: "Out of scope" });
    Object.assign(wp.requirements.find((r) => r.originalId === "FR-03")!, { status: "edited", text: "Edited FR-03.", reason: "BRD", confirmed: true });
    const rows = buildRequirements(wp, lib, "FR");
    expect(rows.map((r) => r.id)).toEqual(["FR-01", "FR-02", "FR-03", "FR-04", "FR-05", "FR-06", "FR-07"]);
    expect(rows[1]!.text).toBe("Edited FR-03.");
  });

  it("uses template codes and sub-headers in COMBINED mode", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "COMBINED", codes: ["T4", "T1"], combinedTitle: "IT-OT Automation" });
    const rows = buildRequirements(wp, lib, "TR");
    expect(rows[0]).toEqual({ id: "", text: "WAN & Perimeter", header: true });
    expect(rows[1]!.id).toBe("TR-WAN-01");
    expect(buildScope(wp, lib).find((r) => r.label === "Standards")!.lines).toEqual([lib.combinedStandards]);
  });

  it("maps template appendix letters to canonical letters and re-letters after deletions", () => {
    expect(remapAppendixRefs("as defined in Appendix A.", tpl("T1"))).toBe("as defined in Appendix C.");
    expect(remapAppendixRefs("(Appx B)", tpl("T4"))).toBe("(Appx A)");
    expect(remapAppendixRefs("per Appendices A and C.", tpl("T6"))).toBe("per Appendices A and F.");
    expect(toDisplayLetters("see Appendix D and Appendix B", ["B"])).toBe("see Appendix C and Appendix [REMOVED]");
    expect(toCanonicalLetters("see Appendix C", ["B"])).toBe("see Appendix D");

    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    wp.deletedAppendices = ["A", "B"];
    const sections = buildAppendix(wp, lib, overview(), []);
    expect(sections[0]).toMatchObject({ letter: "A", canonical: "C", number: "4.1" });
    expect(sections).toHaveLength(8);
    expect(buildRequirements(wp, lib, "TR")[0]!.text).toContain("Appendix A");   // canonical C is now A
  });

  it("builds the file name per B3 and keeps Appendix H referenced for T7", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    expect(fileName(wp, lib, { customerName: "On Running", fbmId: "4661" } as ProjectDetails)).toBe("On_Running_4661_WAN_Perimeter_Work_Package_v1.0.docx");
    const t7 = newWorkPackage(lib, { id: "WP-02", mode: "SEPARATE", codes: ["T7"] });
    expect(buildAppendix(t7, lib, overview(), []).find((a) => a.canonical === "H")!.placeholder).toBe(TO_BE_PROVIDED);
  });
});

describe("deviation tracking", () => {
  it("registers only deviations with a reason and marks removed ones as reverted", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    const fr1 = wp.requirements[0]!;
    Object.assign(fr1, { status: "edited", text: `${fr1.text} More.`, reason: "Customer request", confirmed: true });
    Object.assign(wp.deliverables[0]!, { status: "edited", phase: "Design", reason: "" });
    const live = liveDeviations(wp, lib);
    expect(live.map((d) => [d.section, d.missingReason])).toEqual([["2.1 Functional Requirements", false], ["3. Deliverables", true]]);

    const register: DeviationEntry[] = [];
    expect(registerDeviations(register, "WP-01", live, "Preview", "Dev")).toBe(1);
    expect(register[0]).toMatchObject({ id: "DEV-001", itemRef: "T1 FR-01", changeType: "Edited", reason: "Customer request", status: "Active" });
    expect(registerDeviations(register, "WP-01", live, "Preview", "Dev")).toBe(0);   // idempotent

    Object.assign(fr1, { status: "template", text: fr1.templateText, reason: "" });
    registerDeviations(register, "WP-01", liveDeviations(wp, lib), "Export (Word)", "Dev");
    expect(register[0]!.status).toBe("Reverted");
  });

  it("keeps the register in step while editing and registers committed reasons automatically", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    const artefacts = { workPackages: [wp], deviationRegister: [] as DeviationEntry[] };
    const fr1 = wp.requirements[0]!;
    Object.assign(fr1, { status: "edited", text: `${fr1.text} More.`, reason: "Customer request", confirmed: false, editedBy: "Ana" });
    expect(syncDeviationRegister(artefacts, lib)).toBe(0);                     // still being edited
    fr1.confirmed = true;                                                       // focus left the row
    expect(syncDeviationRegister(artefacts, lib)).toBe(1);
    expect(artefacts.deviationRegister[0]).toMatchObject({ reason: "Customer request", registeredBy: "Ana", registeredVia: "Auto-save", status: "Active" });
    fr1.confirmed = false;                                                      // re-opened with the pencil
    expect(syncDeviationRegister(artefacts, lib)).toBe(0);
    expect(artefacts.deviationRegister[0]!.status).toBe("Active");
  });

  it("never discards a typed reason when an edit leaves the text unchanged", () => {
    const wp = newWorkPackage(lib, { id: "WP-01", mode: "SEPARATE", codes: ["T1"] });
    const [withReason, untouched] = wp.scopeItems;
    Object.assign(withReason!, { status: "edited", reason: "Clarified with customer", confirmed: false });
    Object.assign(untouched!, { status: "edited", reason: "", confirmed: false });
    finalizeWorkPackageEdits(wp);
    expect(withReason).toMatchObject({ status: "edited", reason: "Clarified with customer", confirmed: true });
    expect(untouched).toMatchObject({ status: "template", confirmed: false });
  });
});

describe("milestone plan schedule", () => {
  const plan = () => (planJson.activities as unknown as MilestoneActivity[]).map((a) => ({
    ...a, durationDays: "", dueDate: "", dueOverridden: false, plannedCompleteDate: "", actualCompleteDate: "", status: "Not Started" as const,
  }));

  it("prefills due dates from the timelines with the agreed rules", () => {
    const artefacts = {
      milestonePlan: { templateVersion: 2, activities: plan() },
      overview: overview({
        businessMilestones: { loiAward: "2026-07-14", siteAccess: "2026-10-01", gld: "2026-12-02", bau: "" },
        engineeringMilestones: { "MS1.2": "2026-07-31", "MS1.3": "", MS2: "2026-10-25", MS3: "2026-11-18", MS4: "2026-11-30" },
      }),
    } as unknown as Artefacts;
    applySchedule(artefacts);
    const due = Object.fromEntries(artefacts.milestonePlan.activities.map((a) => [a.number, a.dueDate]));
    expect(due[1]).toBe("2026-07-14");
    expect(due[2]).toBe("2026-07-15");          // #1 + 1
    expect(due[5]).toBe("2026-07-26");          // #4 + 5 (= #1 + 7 + 5)
    expect(due[10]).toBe(due[9]);               // MS1.3 empty -> falls back to #9
    expect(due[9]).toBe("2026-08-02");          // #6 + 7 (as in the AOT workbook)
    expect(due[11]).toBe("2026-08-16");         // #9 + 14
    expect(due[13]).toBe("2026-10-16");         // #12 + 8 weeks
    expect(due[16]).toBe("2026-10-01");         // Site access
    expect(due[21]).toBe("2026-11-20");         // #23 − 5 = MS4 − 10
    expect(due[19]).toBe("");                   // manual
    expect(due[27]).toBe("2027-01-01");         // GLD + 30 (automation not NO)
  });

  it("keeps a manually changed date and uses +7 hypercare without automation", () => {
    const activities = plan();
    activities[0]!.dueDate = "2026-08-01";
    activities[0]!.dueOverridden = true;
    const artefacts = {
      milestonePlan: { templateVersion: 2, activities },
      overview: overview({ projectDetails: { automation: "NO" } as ProjectDetails, businessMilestones: { loiAward: "2026-07-14", siteAccess: "", gld: "2026-12-02", bau: "" } }),
    } as unknown as Artefacts;
    applySchedule(artefacts);
    expect(activities[0]!.dueDate).toBe("2026-08-01");
    expect(activities[1]!.dueDate).toBe("2026-08-02");   // follows the overridden #1
    expect(activities[26]!.dueDate).toBe("2026-12-09");  // GLD + 7
  });
});
