"use client";

import { visitorOf } from "@dbtablesketch/usage-analytics";
import { useState, useSyncExternalStore } from "react";

import { buttonClassName } from "@/components/control-styles";
import { currentChoice, giveChoice, subscribeToChoice } from "@/lib/usage/usage-choice-store";

/** Says whether this visitor is counted, and changes it (WS-11.3). */
export function UsageChoiceSetting({ storageName }: { storageName: string }) {
  const choice = useSyncExternalStore(subscribeToChoice, () => currentChoice(storageName));
  const [hasAgreedHere, setHasAgreedHere] = useState(false);
  const isCounted = choice === "accepted";

  if (visitorOf(window, storageName).hasGlobalPrivacyControl) {
    return (
      <p>
        Your browser sends Global Privacy Control. We take that as No thanks: you are not counted,
        and we do not ask.
      </p>
    );
  }

  function changeChoice(): void {
    setHasAgreedHere(!isCounted);
    giveChoice(storageName, isCounted ? "declined" : "accepted");
  }

  return (
    <div className="grid justify-items-start gap-3">
      <p role="status">
        {isCounted ? "You are counted." : "You are not counted."}
        {!isCounted && hasAgreedHere && " Your browser does not let this site keep your answer."}
      </p>
      <button type="button" className={buttonClassName("secondary")} onClick={changeChoice}>
        {isCounted ? "Stop counting me" : "Count me"}
      </button>
    </div>
  );
}
