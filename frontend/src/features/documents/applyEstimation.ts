import type { ProjectDocument, Suggestion } from "../../domain/types";
import { BUSINESS_FIELDS, DETAIL_FIELDS } from "../../modules/overview/fields";

/**
 * Writes the values found in the estimation workbook into the shared project overview (immer draft).
 * Estimation values win for the fields it provides; fields it leaves blank keep what is already on the page.
 * Returns the number of fields written.
 */
export function applyEstimation(draft: ProjectDocument, suggestions: Suggestion[]): number {
  const overview = draft.artefacts.overview;
  let written = 0;
  const first = (field: string) => suggestions.find((s) => s.field === field && s.role === "Estimation" && s.value.trim());
  for (const f of DETAIL_FIELDS) {
    const s = first(`projectDetails.${f.key}`);
    if (s && overview.projectDetails[f.key] !== s.value) {
      overview.projectDetails[f.key] = s.value;
      written++;
    }
  }
  for (const f of BUSINESS_FIELDS) {
    const s = first(`businessMilestones.${f.key}`);
    if (s && overview.businessMilestones[f.key] !== s.value) {
      overview.businessMilestones[f.key] = s.value;
      written++;
    }
  }
  return written;
}
