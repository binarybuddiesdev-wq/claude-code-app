import type { Answers, Question } from "../../../shared/chat";

/** What the user has chosen or written for one question so far. */
export interface Choice {
  readonly labels: readonly string[];
  readonly own: string;
}

export const noChoice: Choice = { labels: [], own: "" };

/** The choices in the order offered, then the user's own words. */
export function answerOf(question: Question, choice: Choice): string {
  const picked = question.options
    .map((option) => option.label)
    .filter((label) => choice.labels.includes(label));
  const own = choice.own.trim();
  return [...picked, ...(own === "" ? [] : [own])].join(", ");
}

/** A question left out reads to Claude as not answered. */
export function answersOf(
  questions: readonly Question[],
  choices: readonly Choice[],
): Answers {
  return Object.fromEntries(
    questions.flatMap((question, index) => {
      const answer = answerOf(question, choices[index] ?? noChoice);
      return answer === "" ? [] : [[question.question, answer]];
    }),
  );
}
