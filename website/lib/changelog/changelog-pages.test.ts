import { expect, test } from "bun:test";

import {
  newestReleaseCount,
  olderPageCount,
  olderPageReleases,
  olderPageSize,
} from "./changelog-pages";

test("the page and the older files hold every release once, in order", () => {
  for (const releaseCount of [0, 1, 2, 3, 5, 6, 40]) {
    const releases = Array.from({ length: releaseCount }, (_, index) => `release ${index}`);
    const pages = Array.from({ length: olderPageCount(releaseCount) }, (_, index) =>
      olderPageReleases(releases, index + 1),
    );
    expect([...releases.slice(0, newestReleaseCount), ...pages.flat()]).toEqual(releases);
    expect(pages.every((page) => page.length > 0 && page.length <= olderPageSize)).toBe(true);
  }
});
