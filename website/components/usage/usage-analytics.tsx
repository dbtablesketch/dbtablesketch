"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import type { UsageSettings } from "@/lib/usage/site-usage-settings";

/** A part that does not load leaves the page as it is: nothing is asked and nothing counted. */
const Nothing = () => null;

const UsageVisit = dynamic<UsageSettings>(
  () =>
    import("./usage-visit").then(
      (loaded) => loaded.UsageVisit,
      () => Nothing,
    ),
  { ssr: false },
);

const UsageChoiceSetting = dynamic<Pick<UsageSettings, "storageName">>(
  () =>
    import("./usage-choice-setting").then(
      (loaded) => loaded.UsageChoiceSetting,
      () => Nothing,
    ),
  { ssr: false },
);

/** Runs once the browser has nothing more urgent to do; Safari has no such call. */
function whenIdle(callback: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(callback, { timeout: 4000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(callback, 1000);
  return () => window.clearTimeout(timer);
}

/**
 * The question and the counting of pages (WS-11), loaded when the page is idle so that neither
 * slows its first look. Rendered only by a build that has both IDs.
 */
export function UsageAnalytics(settings: UsageSettings) {
  const [isIdle, setIsIdle] = useState(false);
  useEffect(() => whenIdle(() => setIsIdle(true)), []);
  return isIdle ? <UsageVisit {...settings} /> : null;
}

/** The choice on the page about it, loaded only there. */
export function UsageChoice({ storageName }: Pick<UsageSettings, "storageName">) {
  return <UsageChoiceSetting storageName={storageName} />;
}
