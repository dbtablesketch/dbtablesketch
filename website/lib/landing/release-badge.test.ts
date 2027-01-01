import { describe, expect, test } from "bun:test";

import { releaseBadge } from "./release-badge";

describe("the badge above the landing page's heading", () => {
  test("WS-02.1 it names the release that is out, and calls only a beta a beta", () => {
    expect(releaseBadge({ version: "1.0.0", channel: "stable" })).toEqual({
      text: "version 1.0.0",
      continuation: " is out, see what is in it",
    });
    expect(releaseBadge({ version: "0.1.0-beta.5", channel: "beta" }).text).toBe(
      "in beta: 0.1.0-beta.5",
    );
  });

  test("WS-02.1 without a release it says nothing of one", () => {
    expect(releaseBadge(null)).toEqual({
      text: "open source",
      continuation: ", see what is new",
    });
  });
});
