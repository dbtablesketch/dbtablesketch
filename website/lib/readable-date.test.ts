import { describe, expect, test } from "bun:test";

import { readableDate } from "./readable-date";

describe("Readable date", () => {
  test("keeps the day whatever the time zone of the computer", () => {
    expect(readableDate("2026-12-29")).toBe("Dec 29, 2026");
    expect(readableDate("2027-01-01")).toBe("Jan 1, 2027");
  });
});
