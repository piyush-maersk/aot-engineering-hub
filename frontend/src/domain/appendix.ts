// Appendix letter handling: template letter -> canonical A–J (B11) -> displayed letter after deletions.
import type { WorkPackageTemplate } from "./templates";

export const CANONICAL_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
export const REMOVED = "[REMOVED]";

const REF = /\b(Appendix|Appendices|Appx)(\s+)([A-J](?:\s*(?:,|and|&|–|-)\s*[A-J])*)\b/g;

/** Rewrite every appendix letter in references like "Appendix A", "(Appx B)", "Appendices A and C". */
export function mapAppendixLetters(text: string, fn: (letter: string) => string): string {
  return text.replace(REF, (_, word: string, space: string, letters: string) =>
    `${word}${space}${letters.replace(/\b[A-J]\b/g, (l) => fn(l))}`);
}

/** B9 step 5 – template appendix letter -> canonical appendix letter. */
export function remapAppendixRefs(text: string, t: WorkPackageTemplate): string {
  const map = Object.fromEntries(t.appendices.map((a) => [a.letter, a.canonical]));
  return mapAppendixLetters(text, (l) => map[l] ?? l);
}

/** Canonical letter -> displayed letter once deleted appendices are removed and the rest re-lettered. */
export function displayLetterMap(deleted: string[]): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  let i = 0;
  for (const l of CANONICAL_LETTERS) out[l] = deleted.includes(l) ? null : CANONICAL_LETTERS[i++]!;
  return out;
}

export function toDisplayLetters(text: string, deleted: string[]): string {
  if (!deleted.length) return text;
  const map = displayLetterMap(deleted);
  return mapAppendixLetters(text, (l) => (l in map ? map[l] ?? REMOVED : l));
}

/** Inverse of toDisplayLetters for text typed by the user (displayed letters -> canonical). */
export function toCanonicalLetters(text: string, deleted: string[]): string {
  if (!deleted.length) return text;
  const inverse = Object.fromEntries(Object.entries(displayLetterMap(deleted)).filter(([, v]) => v).map(([k, v]) => [v!, k]));
  return mapAppendixLetters(text, (l) => inverse[l] ?? l);
}

export function referencesDeleted(text: string, deleted: string[]): string[] {
  if (!deleted.length) return [];
  const hits = new Set<string>();
  mapAppendixLetters(text, (l) => {
    if (deleted.includes(l)) hits.add(l);
    return l;
  });
  return [...hits];
}
