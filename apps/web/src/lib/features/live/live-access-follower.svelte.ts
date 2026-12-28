// What the editor does when the person's level or session changes while they are connected (RT-04.3,
// RT-04.4). It turns read-only and back without a reload, and what was not sent stays on the screen.
// After a sign-out it asks who is signed in each time the person comes back to this tab: signing in
// happens in another one.
import type { LiveAccess } from "@dbtablesketch/core-protocol";

import type { EndedAccess } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import { messages } from "#lib/i18n/en.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";

import { canChange, type LiveEndReason, type LiveSession } from "./live-session.svelte.ts";

/** `signed_out`, or `other_account` once somebody else signed in in this browser. */
export type SignedOutState = "signed_out" | "other_account";

export type LiveAccessPorts = {
  /** Whether the editor lets the person change the diagram now. */
  mayChange: () => boolean;
  /** Turns the editor read-only and says why (TM-03.5). */
  endAccess: (endedAccess: EndedAccess) => void;
  /** The person may change the diagram again, after `endAccess("lowered")`. */
  regainAccess: () => void;
  /** Shows the level that the storage has now. */
  showLevel: () => void;
  /** Asks the server for the level and who can look at the diagram, and shows both. */
  readAccess: () => Promise<void>;
  /** The id of whoever is signed in in this browser, null for nobody; the server's but for tests. */
  readUserId?: () => Promise<string | null>;
  /** Tells that the person comes back to the page; the window and the document but for tests. */
  returnEvents?: readonly { target: EventTarget; type: string }[];
};

export async function readSignedInUserId(): Promise<string | null> {
  const user = await new AuthClient(messages.accountPages).currentUser();
  return user?.id ?? null;
}

export class LiveAccessFollower {
  /** What the banner says; null while the person is signed in. */
  signedOut = $state<SignedOutState | null>(null);

  readonly #ports: LiveAccessPorts;
  readonly #returnEvents: readonly { target: EventTarget; type: string }[];
  /** The connection that waits for the person to sign in. */
  #waiting: Pick<LiveSession, "userId" | "connectAgain"> | null = null;
  #isAsking = false;

  constructor(ports: LiveAccessPorts) {
    this.#ports = ports;
    this.#returnEvents = ports.returnEvents ?? [
      { target: globalThis, type: "focus" },
      { target: document, type: "visibilitychange" },
    ];
  }

  /** The server said what the person may do. */
  levelTold(access: LiveAccess): void {
    if (!canChange(access) && this.#ports.mayChange()) {
      // Asks the server for the rest by itself.
      this.#ports.endAccess("lowered");
      return;
    }
    if (canChange(access)) {
      this.#ports.regainAccess();
    }
    this.#ports.showLevel();
    void this.#ports.readAccess();
  }

  /** The connection ended for good, or until the person signs in. */
  ended(reason: LiveEndReason, live: Pick<LiveSession, "userId" | "connectAgain">): void {
    if (reason === "diagram_missing") {
      this.#ports.endAccess("gone");
    } else if (reason === "diagram_deleted") {
      this.#ports.endAccess("deleted");
    } else if (reason === "signed_out") {
      this.stop();
      this.signedOut = "signed_out";
      this.#waiting = live;
      for (const { target, type } of this.#returnEvents) {
        target.addEventListener(type, this.#askWhoIsSignedIn);
      }
    }
  }

  /** The diagram is left, or live again. */
  stop(): void {
    this.signedOut = null;
    this.#waiting = null;
    for (const { target, type } of this.#returnEvents) {
      target.removeEventListener(type, this.#askWhoIsSignedIn);
    }
  }

  readonly #askWhoIsSignedIn = async (): Promise<void> => {
    if (this.#isAsking) {
      return;
    }
    this.#isAsking = true;
    const asked = this.#waiting;
    let userId: string | null;
    try {
      userId = await (this.#ports.readUserId ?? readSignedInUserId)();
    } catch {
      // Without an answer the banner stays as it is, and the next return asks again.
      return;
    } finally {
      this.#isAsking = false;
    }
    const waiting = this.#waiting;
    if (waiting === null || waiting !== asked) {
      return;
    }
    if (userId === null) {
      this.signedOut = "signed_out";
    } else if (userId === waiting.userId) {
      this.stop();
      waiting.connectAgain();
    } else {
      // Their waiting changes are not this account's to send.
      this.signedOut = "other_account";
    }
  };
}
