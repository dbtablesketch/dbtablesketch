"use client";

import {
  createUsageSender,
  loadContainer,
  stopUsageAnalytics,
} from "@dbtablesketch/usage-analytics";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { countedPageName } from "@/lib/usage/counted-page-name";
import type { UsageSettings } from "@/lib/usage/site-usage-settings";
import { currentChoice, giveChoice, subscribeToChoice } from "@/lib/usage/usage-choice-store";

import { UsageQuestion } from "./usage-question";

/** Asks once, and counts the pages of a visitor who agreed (WS-11.2 to WS-11.4). */
export function UsageVisit({ googleIds, storageName, siteVersion, docsPaths }: UsageSettings) {
  const pagePath = usePathname();
  const choice = useSyncExternalStore(subscribeToChoice, () => currentChoice(storageName));
  const wasAccepted = useRef(false);
  const [usageSender] = useState(() =>
    createUsageSender({
      page: window,
      choice: () => currentChoice(storageName),
      referrer: document.referrer,
      siteVersion,
      docsPaths,
    }),
  );

  useEffect(() => {
    if (choice === "accepted") {
      wasAccepted.current = loadContainer(window, googleIds, choice);
    } else if (wasAccepted.current) {
      // Taken back, here or in another tab.
      wasAccepted.current = false;
      stopUsageAnalytics(window, googleIds);
    }
  }, [choice, googleIds]);

  useEffect(() => {
    if (choice === "accepted") {
      usageSender.countPage(countedPageName(pagePath, docsPaths));
    }
  }, [choice, pagePath, docsPaths, usageSender]);

  return choice === null ? (
    <UsageQuestion onAnswer={(answer) => giveChoice(storageName, answer)} />
  ) : null;
}
