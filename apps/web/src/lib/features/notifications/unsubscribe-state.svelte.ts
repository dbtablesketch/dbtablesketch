// The page of the link that ends each notification (AC-06.6). Nothing changes until `turnOff`. The
// token stays in this object: no address, history entry or storage holds it.
import { isRefusal, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { messages } from "#lib/i18n/en.ts";
import { notificationKindOf, type NotificationKind } from "#lib/server-api/notifications-client.ts";

export type UnsubscribeView =
  | { step: "reading" | "link-missing" | "link-not-working" }
  | { step: "question" | "stopped"; kind: NotificationKind };

export type UnsubscribePorts = {
  unsubscribe(token: string): Promise<void>;
};

export class UnsubscribeState {
  view = $state.raw<UnsubscribeView>({ step: "reading" });
  isTurningOff = $state(false);
  problem = $state<string | null>(null);

  readonly #ports: UnsubscribePorts;
  #token = "";

  constructor(ports: UnsubscribePorts) {
    this.#ports = ports;
  }

  /** Starts with the link's token, which names its kind. */
  open(token: string): void {
    this.#token = token;
    this.problem = null;
    const kind = notificationKindOf(token);
    if (token === "") {
      this.view = { step: "link-missing" };
    } else {
      this.view = kind === null ? { step: "link-not-working" } : { step: "question", kind };
    }
  }

  async turnOff(): Promise<void> {
    const { view } = this;
    if (this.isTurningOff || view.step !== "question") {
      return;
    }
    this.isTurningOff = true;
    this.problem = null;
    const token = this.#token;
    let nextView: UnsubscribeView = view;
    let problem: string | null = null;
    try {
      await this.#ports.unsubscribe(token);
      nextView = { step: "stopped", kind: view.kind };
    } catch (error) {
      if (isRefusal(error, "unsubscribe_link_not_found")) {
        nextView = { step: "link-not-working" };
      } else {
        problem = problemMessageOf(error, messages.accountPages.unexpectedAnswer);
      }
    } finally {
      this.isTurningOff = false;
    }
    // Another link may have been opened meanwhile, which the answer is not about.
    if (token === this.#token) {
      this.view = nextView;
      this.problem = problem;
    }
  }
}
