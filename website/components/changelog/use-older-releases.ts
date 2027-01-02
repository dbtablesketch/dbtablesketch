"use client";

import { useRef, useState } from "react";

import { basePath } from "@/lib/base-path";
import { olderPageFileName } from "@/lib/changelog/changelog-pages";
import type { ShownChangelogRelease } from "@/lib/changelog/load-changelog";

async function fetchPage(page: number): Promise<ShownChangelogRelease[]> {
  const response = await fetch(`${basePath}/changelog/older/${olderPageFileName(page)}`);
  if (!response.ok) {
    throw new Error(`The older releases answered ${response.status}`);
  }
  return (await response.json()) as ShownChangelogRelease[];
}

export type OlderReleases = {
  /** The files loaded so far, without a gap, each with its releases. */
  pages: ShownChangelogRelease[][];
  isLoading: boolean;
  hasFailed: boolean;
  /** Loads the first files up to this many; those that are here already are not loaded again. */
  loadPages: (pageCount: number) => Promise<void>;
};

/** The older releases, loaded from the site's own files when they are asked for. */
export function useOlderReleases(): OlderReleases {
  const requests = useRef(new Map<number, Promise<ShownChangelogRelease[]>>());
  const [pages, setPages] = useState<ShownChangelogRelease[][]>([]);
  const [runningLoads, setRunningLoads] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);

  const requestPage = (page: number) => {
    const request = requests.current.get(page) ?? fetchPage(page);
    requests.current.set(page, request);
    // A failed file is asked for again the next time.
    request.catch(() => requests.current.delete(page));
    return request;
  };

  const loadPages = async (pageCount: number) => {
    if (pageCount <= pages.length) {
      return;
    }
    setRunningLoads((count) => count + 1);
    setHasFailed(false);
    try {
      const loaded = await Promise.all(
        Array.from({ length: pageCount }, (_, index) => requestPage(index + 1)),
      );
      setPages((current) => (loaded.length > current.length ? loaded : current));
    } catch {
      setHasFailed(true);
    } finally {
      setRunningLoads((count) => count - 1);
    }
  };

  return { pages, isLoading: runningLoads > 0, hasFailed, loadPages };
}
