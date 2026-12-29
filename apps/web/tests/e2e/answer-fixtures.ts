// The golden and the faulty answers of a chat about the online shop (AI-10.4, AI-10.5); their format
// is in packages/core-protocol/fixtures/answers/README.md.
import { readFileSync } from "node:fs";

import type { Dialect } from "@dbtablesketch/core-protocol";

export type AnswerFixture = {
  file: string;
  dialects: Dialect[];
  added?: Record<string, number>;
  removed?: Record<string, number>;
  /** What is wrong with a faulty answer. */
  problem?: string;
};

const readFixtureText = (path: string): string =>
  readFileSync(
    new URL(`../../../../packages/core-protocol/fixtures/${path}`, import.meta.url),
    "utf8",
  );

export const readAnswerText = (file: string): string => readFixtureText(`answers/${file}`);
export const shopFileText = (dialect: Dialect): string =>
  readFixtureText(`online-shop/${dialect}.dbts.json`);

const answers = JSON.parse(readAnswerText("answers.json")) as AnswerFixture[];
/** The answers with changes that run, for a shop of this dialect. */
export const goldenAnswers = (dialect: Dialect): AnswerFixture[] =>
  answers.filter((answer) => answer.problem === undefined && answer.dialects.includes(dialect));
export const faultyAnswers = answers.filter((answer) => answer.problem !== undefined);
