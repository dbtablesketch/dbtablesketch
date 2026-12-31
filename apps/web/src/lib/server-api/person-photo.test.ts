import { describe, expect, test } from "vitest";

import { photoOf } from "./person-photo.ts";

describe("the photo beside a name", () => {
  test("AC-07.6 an id is where the photo is read", () => {
    expect(photoOf("5f0c2a9be1d4473f8a6b0c9d2e7f1a34")).toEqual({
      photoAddress: "/api/avatars/5f0c2a9be1d4473f8a6b0c9d2e7f1a34",
    });
  });

  test("AC-07.6 an id that is null or missing is no photo", () => {
    expect(photoOf(null)).toEqual({});
    expect(photoOf(undefined)).toEqual({});
  });
});
