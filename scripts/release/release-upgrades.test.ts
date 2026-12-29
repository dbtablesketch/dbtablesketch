import { describe, expect, test } from "bun:test";

import { parseVersion, type Version } from "../version";
import {
  answerDifferences,
  hasSharing,
  type ServerAnswers,
  settingsToChange,
  withoutSecrets,
} from "./release-upgrades";

function versionOf(text: string): Version {
  const version = parseVersion(text);
  if (version === null) {
    throw new Error(`${text} is not a version`);
  }
  return version;
}

const answersBefore = {
  "the admin's session": { user: { id: "admin", email: "admin@example.com" } },
  "the instance settings": { sign_up_open: true },
  "the admin's list": [
    { id: "shop", name: "Shop" },
    { id: "blog", name: "Blog" },
  ],
  "diagram shop": {
    revision: 3,
    document: {
      format_version: 6,
      name: "Shop",
      settings: { autosave_seconds: null },
      schema: { tables: [{ id: "users", name: "users" }] },
    },
  },
};

function changedAnswers(change: (answers: typeof answersBefore) => void): ServerAnswers {
  const answers = structuredClone(answersBefore);
  change(answers);
  return answers;
}

describe("DR-08.1 what an upgraded server answers", () => {
  test("DR-08.1 equal answers and new fields are no difference", () => {
    expect(answerDifferences(answersBefore, structuredClone(answersBefore))).toEqual([]);
    const withNewFields = {
      ...structuredClone(answersBefore),
      "the instance settings": { sign_up_open: true, audit_days: 365 },
      "the teams": [],
    };
    expect(answerDifferences(answersBefore, withNewFields)).toEqual([]);
  });

  test("DR-08.1 a lost or changed value fails with its path and without the value", () => {
    const answersAfter = changedAnswers((answers) => {
      answers["the admin's session"].user.email = "someone@example.com";
      answers["the instance settings"].sign_up_open = false;
      answers["the admin's list"].pop();
      answers["diagram shop"].revision = 4;
      answers["diagram shop"].document.schema.tables = [{ id: "users", name: "people" }];
    });
    expect(answerDifferences(answersBefore, answersAfter)).toEqual([
      "the admin's session /user/email: different",
      "the instance settings /sign_up_open: different",
      "the admin's list /blog: gone",
      "diagram shop /revision: different",
      "diagram shop /document/schema/tables/users/name: different",
    ]);
  });

  test("DR-08.1 an answer or a document that is gone is a difference", () => {
    const withoutSession: ServerAnswers = structuredClone(answersBefore);
    delete withoutSession["the admin's session"];
    expect(answerDifferences(answersBefore, withoutSession)).toEqual(["the admin's session: gone"]);
    const withoutDocument = { ...structuredClone(answersBefore), "diagram shop": { revision: 3 } };
    expect(answerDifferences(answersBefore, withoutDocument)).toEqual([
      "diagram shop /document: gone",
    ]);
  });

  test("DR-08.1 what a document's upgrade changes on purpose is no difference", () => {
    const upgraded = changedAnswers((answers) => {
      answers["diagram shop"].document.format_version = 8;
    });
    expect(answerDifferences(answersBefore, upgraded)).toEqual([]);
    const downgraded = changedAnswers((answers) => {
      answers["diagram shop"].document.format_version = 5;
    });
    expect(answerDifferences(answersBefore, downgraded)).toEqual([
      "diagram shop /document/format_version: different",
    ]);
  });
});

describe("DR-08.1 what is made in the old server", () => {
  test("DR-08.1 releases from 0.1.0-beta.2 on have share links and snapshots", () => {
    expect(hasSharing(versionOf("0.1.0-beta.1"))).toBe(false);
    for (const version of ["0.1.0-beta.2", "0.1.0-beta.3", "0.1.0", "1.0.0"]) {
      expect(hasSharing(versionOf(version)), version).toBe(true);
    }
  });

  test("DR-08.1 only settings the release has are changed, and unknown ones are named", () => {
    expect(settingsToChange({ sign_up_open: false, update_check: "off" })).toEqual({
      changes: { sign_up_open: true, update_check: "manual" },
      unknownKeys: [],
    });
    expect(settingsToChange({ sign_up_open: false, later_setting: 1 })).toEqual({
      changes: { sign_up_open: true },
      unknownKeys: ["later_setting"],
    });
  });

  test("DR-08.1 passwords and cookies are taken out of what is printed", () => {
    expect(withoutSecrets("cookie=abc and password abc or def", ["abc", "", "def"])).toBe(
      "cookie=[secret] and password [secret] or [secret]",
    );
  });
});
