// The landing page's questions against the docs they lead to (WS-02.1, WS-07.9).
import { expect, test } from "bun:test";
import { join } from "node:path";

import { docsPageOrder } from "../docs/docs-page-order";
import { landingQuestions } from "./questions";

const wikiFolder = join(import.meta.dir, "..", "..", "..", "docs", "wiki");

test("WS-02.1 each question has an id of its own and a docs page that exists", () => {
  const questions = landingQuestions(true);
  const questionIds = questions.map((question) => question.id);
  expect(new Set(questionIds).size).toBe(questionIds.length);
  const docsPaths = docsPageOrder(wikiFolder);
  for (const question of questions) {
    expect(docsPaths).toContain(question.docsPath);
  }
});

test("WS-07.9 without a release no question and no answer is about a server", () => {
  const serverWords = /server\b(?<!SQL Server)|docker|host/i;
  const textOf = (hasServer: boolean) =>
    landingQuestions(hasServer)
      .map((question) => `${question.question} ${question.answer} ${question.docsLabel}`)
      .join("\n");
  expect(textOf(false)).not.toMatch(serverWords);
  expect(textOf(true)).toMatch(serverWords);
  expect(landingQuestions(true).length).toBe(landingQuestions(false).length + 1);
});
