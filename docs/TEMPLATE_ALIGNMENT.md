# Template alignment

How every element of the AOT templates maps to data collected by AOT Engineering Hub. Source of truth for the rules:
`Knowledgebase/Workpackage templates/AOT_Workpackage_Master_Prompt.md` (sections referenced as A1–A8, B1–B13).

## Work Package (4 pages)

| Template element | Rule | Stored in (`artefacts…`) | Collected in |
|---|---|---|---|
| Generation mode SEPARATE / COMBINED, COMBINED_TITLE | A1 | `workPackages[].mode`, `.combinedTitle` | WP → Setup |
| Selected Page-2 templates T1–T8 | A2, B1 | `workPackages[].templateCodes` (always T-order) | WP → Setup |
| Title "Automation & Operational Technology: <NAME> – Work Package" | B3 | derived (`render.ts › documentTitle`) | – |
| File name `<Customer>_<FbMID>_<NAME>_Work_Package_v<VERSION>` | B3 | derived (`render.ts › fileName`) | – |
| Document Control: Version No., WP Issue Date, AOT Engineer Owner | A3, B4 | `workPackages[].documentControl` | WP → Document control |
| Floor layout image | B5 | `overview.floorLayoutDocumentId` (uploaded image) | Project Information / WP → Project overview |
| Project details table (7 rows × 3 label/value pairs) | A4, B6 | `overview.projectDetails` (shared by all WPs) | Project Information / WP → Project overview |
| Business Milestones: LOI/ Award, Site access, GLD, BAU | A5, B7 | `overview.businessMilestones` | Project Information / WP → Project timelines |
| Engineering Milestones MS1.1 – MS6 | A5, B7 | `overview.engineeringMilestones` | Project Information / WP → Project timelines |
| 1. Scope of Work – Objective, Coverage, Standards, Clarifications, Exclusions | B8 | `workPackages[].scopeItems[]` (template text + edits; `_combined` item holds the fixed COMBINED standards text) | WP → 1. Scope of work |
| 2.1 / 2.2 Functional & Technical Requirements | B9 | `workPackages[].requirements[]` (template text with canonical appendix letters + edits) | WP → 2. Requirements |
| Requirement numbering FR-01… / FR-WAN-01… | B9 step 4 | derived after deletions (`render.ts › finalRequirementIds`) | – |
| Appendix reference rewrite (template letter → canonical A–J → displayed letter) | B9 step 5, B11 | `appendix.ts` (canonical at creation, re-lettered on display/export) | – |
| 3. Deliverables (MS 1.3 – MS 6) | B10 | `workPackages[].deliverables[]` (template rows + edits, optional deadline override); Deadline = `overview.engineeringMilestones` | WP → 3. Deliverables |
| 4.1 Appendix A BOM (# · Category · Hardware Name · Model / Part Number · Quantity) | A6, B11 | `workPackages[].bom[]`, `.bomQuantitySource`, `.stationDistribution[]` | WP → 4. Appendix (manual or import from documents) |
| PORT_URL_WHITELIST → D, BARCODE_RFID_STANDARDS → E, DIAGRAM_AND_DOCUMENT_LINKS / OTHER_APPENDIX_NOTES → J | A7 | `workPackages[].appendixAdditions` | WP → 4. Appendix |
| Appendices B – J content | B11 | `workPackages[].appendixContent[canonical letter]` | WP → 4. Appendix |
| Deleted appendix sections (remaining ones re-lettered A, B, C …) | – | `workPackages[].deletedAppendices` (canonical letters) | WP → 4. Appendix (delete / undo) |
| Appendix J reference document list | B11 | `workPackages[].sourceDocumentIds` | WP → Sources & context |
| PROJECT_CONTEXT | A8 | `overview.projectContext` | Project Information / WP → Sources & context |
| Placeholders `[TBC]`, `[DD/MM/YYYY]`, `[TO BE PROVIDED]`, "Not applicable to this work package." | R2, B11 | derived for empty fields | WP → Review & export |

The template library (`backend/app/template_library/work_package_templates.json`) is generated from the `.docx`
templates by `tools/extract_templates.py`. Templates are identified by their Objective text (B1), the known text
corrections are applied, and the appendix mapping (B11) is stored with each template appendix.

### Deviations from the template

Scope rows, requirements and deliverables are *editable items* (`templateText`, `text`, `status`
template / edited / deleted / added, `reason`, `confirmed`, `editedBy`, `editedAt`). Every change needs a reason;
edits are confirmed with "Done editing". Changes are flagged in the editor and written to
`artefacts.deviationRegister[]` (DEV-001 …) when the work package is previewed or exported. Deviations that are
undone are kept in the register with status "Reverted". Export is blocked while a change has no reason or is not
confirmed. Appendix deletions are not tracked as deviations (agreed).

## Milestone Plan

Seeded from the optimized AOT plan `Milestone Plan example 1DC 1.xlsx` by `tools/extract_milestone_plan.py`
(29 activities, numbered 1–29, in bands MS1 - PLANNING · MS2-4 EXECUTE · MS5 - MONITORING · MS6 - BAU).

| Workbook column | Field (`milestonePlan.activities[]`) |
|---|---|
| # | `number` |
| Phase | `milestone` (MS1.1 … MS6) |
| Activity | `activity` |
| Responsible / Supported by | `responsible` / `supportedBy` |
| Duration (days) | `durationDays` (Gantt bar = due date − duration … due date) |
| Due Date | `dueDate` – calculated from `rule` unless `dueOverridden` |
| Planned Complete Date / Actual Complete date | `plannedCompleteDate` / `actualCompleteDate` |
| Status | `status`: Not Started, In Progress, Complete, Not Applicable |
| Comments (estimated Due Dates direction) | `comments` |
| AOT | dropped (agreed) |

Due-date rules (agreed mapping; "#n" = activity number):

| # | Activity | Rule |
|---|---|---|
| 1 | Contract Signing | LOI/ Award |
| 2 / 3 / 4 / 5 / 6 | Cost Center / Layout / SoW / AOT Milestone Plan / Workpackages | #1 + 1 · #1 + 7 · #3 · #4 + 5 · #5 |
| 7 / 8 | Automation Contract Awarded / Detail Engineering | MS1.2 · #7 + 10 |
| 9 / 10 | BOM & Design Finalization / Confirmation AOT Milestone Plan | #6 + 7 · MS1.3 (else #9) |
| 11 / 12 / 13 | Vendor Quote / PO Release / FAT Testing & HW Delivery | #9 + 14 · #11 + 5 · #12 + 56 |
| 14, 15, 17, 18 | Automation FAT, SIMT, Cabling & Network HW, Automation Installation | MS2 |
| 16 | Site Readiness | Site access |
| 19 / 20 | Network Commissioning Phase 1 / Phase 2 | manual · MS3 |
| 21 / 22 | Automation Commissioning & UT / IT-OT Device Commissioning | #23 − 5 · #24 − 5 |
| 23 / 24 | Automation SIT / UAT Sign Off | MS4 − 5 · MS4 |
| 25, 26 | Automation support contract, Go-Live | GLD |
| 27, 28, 29 | Hypercare, Reliability Testing, Sign Off | GLD + 30 days (Automation YES or empty) / + 7 days (NO) |

A manual change locks a row's due date (lock icon, "reset to calculated"); rows calculated from a locked row follow
the manual date. Plans created before this template (133 rows, `templateVersion` missing) are replaced on load.

## Checklists

Not defined yet. `artefacts.checklists` is reserved and the module is registered as "coming soon". The optimized
workbook also contains an "AOT Checklist" sheet (MS0 – MS6 items) that can seed this module later.

## Known open point

The SOP (`SOP_AOT_Work_Package_Generation_v1.0.docx`) refers to Master Prompt **v1.1** with a 4-section appendix
(A–D). The attached master prompt is **v1.0** with the canonical 10-section appendix (A–J), which this tool follows.
Regenerate the library if the appendix structure changes.
