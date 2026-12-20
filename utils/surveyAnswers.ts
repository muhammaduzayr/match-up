// utils/surveyAnswers.ts
// Checks and converts the tester survey's answers (app/survey.tsx) to and from what is saved
// in surveyResponses/<uid>. No screen code here, so it can be tested on its own.
import { SURVEY_SECTIONS, SurveyQuestion } from "./uatSurvey";

// stands for the "Other" choice until the answer is saved as "Other: <what they typed>"
export const OTHER = "__other__";
export const OTHER_PREFIX = "Other: ";

export type Answer = string | number | string[] | Record<string, string>;
export type Answers = Record<string, Answer>;

export const draftKey = (uid: string) => `matchup.surveyDraft.${uid}`;

export function isAnswered(q: SurveyQuestion, a: Answer | undefined, other: string | undefined): boolean {
  if (a === undefined || a === null) return false;
  switch (q.type) {
    case "text":
    case "paragraph":
      return typeof a === "string" && a.trim().length > 0;
    case "single":
      return typeof a === "string" && a !== "" && (a !== OTHER || !!other?.trim());
    case "multi":
      return Array.isArray(a) && a.length > 0 && (!a.includes(OTHER) || !!other?.trim());
    case "grid":
      return (q.rows || []).every((_, i) => typeof (a as Record<string, string>)[`r${i}`] === "string");
    case "scale":
      return typeof a === "number";
  }
}

// sections a "skip" answer leaves out, so their answers are not sent
export function skippedSections(answers: Answers): Set<number> {
  const skipped = new Set<number>();
  SURVEY_SECTIONS.forEach((section, i) => {
    if (section.items.some((q) => q.skipNextSectionIf && answers[q.id] === q.skipNextSectionIf)) {
      skipped.add(i + 1);
    }
  });
  return skipped;
}

// turns the screen's answers into what is saved
export function toSaved(answers: Answers, other: Record<string, string>): Answers {
  const skipped = skippedSections(answers);
  const out: Answers = {};
  SURVEY_SECTIONS.forEach((section, si) => {
    if (skipped.has(si)) return;
    for (const q of section.items) {
      const a = answers[q.id];
      if (!isAnswered(q, a, other[q.id])) continue;
      const otherText = OTHER_PREFIX + (other[q.id] || "").trim();
      if (q.type === "single" && a === OTHER) out[q.id] = otherText;
      else if (q.type === "multi") out[q.id] = (a as string[]).map((c) => (c === OTHER ? otherText : c));
      else if (typeof a === "string") out[q.id] = a.trim();
      else out[q.id] = a;
    }
  });
  return out;
}

// turns a saved response back into the screen's answers, so a tester can change them
export function fromSaved(saved: Answers): { answers: Answers; other: Record<string, string> } {
  const answers: Answers = {};
  const other: Record<string, string> = {};
  for (const section of SURVEY_SECTIONS) {
    for (const q of section.items) {
      const a = saved?.[q.id];
      if (a === undefined) continue;
      const isOther = (c: unknown) =>
        typeof c === "string" && c.startsWith(OTHER_PREFIX) && !(q.choices || []).includes(c);
      if (q.type === "single" && isOther(a)) {
        answers[q.id] = OTHER;
        other[q.id] = (a as string).slice(OTHER_PREFIX.length);
      } else if (q.type === "multi") {
        const list = Array.isArray(a) ? a : Object.values(a as object);
        answers[q.id] = list.map((c) => {
          if (isOther(c)) {
            other[q.id] = (c as string).slice(OTHER_PREFIX.length);
            return OTHER;
          }
          return c as string;
        });
      } else {
        answers[q.id] = a;
      }
    }
  }
  return { answers, other };
}
