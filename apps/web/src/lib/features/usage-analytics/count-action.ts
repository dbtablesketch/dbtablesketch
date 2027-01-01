// Counts an action where it has succeeded (WS-11.4), by a name and a kind of the fixed lists. What
// sends it is loaded when the page is idle, so an action before that waits for it. Only its types
// come from the package here, which keeps the first load small.
import type { ActionName, KindOfAction, UsageSender } from "@dbtablesketch/usage-analytics";

type CountAction = <Name extends ActionName>(
  name: Name,
  ...kind: [KindOfAction<Name>] extends [never] ? [] : [kind: KindOfAction<Name>]
) => void;

let usageSender: UsageSender | null = null;
const waitingCounts: ((readySender: UsageSender) => void)[] = [];

/** Undefined in a build without the usage analytics, which then has no trace of the call. */
export const countAction: CountAction | undefined = __HAS_USAGE_ANALYTICS__
  ? (name, ...kind) => {
      const count = (readySender: UsageSender) => void readySender.countAction(name, ...kind);
      if (usageSender === null) {
        waitingCounts.push(count);
      } else {
        count(usageSender);
      }
    }
  : undefined;

/** Hands over the sender, which drops what waited when the visitor has not agreed. */
export function startCountingActions(readySender: UsageSender): void {
  usageSender = readySender;
  for (const count of waitingCounts.splice(0)) {
    count(readySender);
  }
}
