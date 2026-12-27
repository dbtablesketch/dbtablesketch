// The switches of /settings/notifications (AC-06.5). Each change is sent at once, one after another, so
// the last one is also the one that stays.
import { isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { messages } from "#lib/i18n/en.ts";
import type {
  NotificationKind,
  NotificationSwitches,
} from "#lib/server-api/notifications-client.ts";

export type NotificationSettingsPorts = {
  readSwitches(): Promise<NotificationSwitches>;
  changeSwitch(kind: NotificationKind, isOn: boolean): Promise<void>;
  /** The session ended while the page was open. */
  onSignedOut(): void;
};

export class NotificationSettingsState {
  /** Null until they are read. */
  switches = $state<NotificationSwitches | null>(null);
  problem = $state<string | null>(null);
  isSavedNoticeShown = $state(false);

  readonly #ports: NotificationSettingsPorts;
  #lastChange: Promise<void> = Promise.resolve();

  constructor(ports: NotificationSettingsPorts) {
    this.#ports = ports;
  }

  async load(): Promise<void> {
    this.problem = null;
    try {
      this.switches = await this.#ports.readSwitches();
    } catch (error) {
      this.#showProblem(error);
    }
  }

  /** Shows the change at once and sends it when the ones before it are done. */
  change(kind: NotificationKind, isOn: boolean): Promise<void> {
    if (this.switches === null) {
      return Promise.resolve();
    }
    this.switches[kind] = isOn;
    this.problem = null;
    this.isSavedNoticeShown = false;
    this.#lastChange = this.#lastChange.then(() => this.#send(kind, isOn));
    return this.#lastChange;
  }

  async #send(kind: NotificationKind, isOn: boolean): Promise<void> {
    try {
      await this.#ports.changeSwitch(kind, isOn);
      this.isSavedNoticeShown = this.problem === null;
    } catch (error) {
      // A later change of the same switch is still to be sent and stays as it is.
      if (this.switches?.[kind] === isOn) {
        this.switches[kind] = !isOn;
      }
      this.isSavedNoticeShown = false;
      this.#showProblem(error);
    }
  }

  #showProblem(error: unknown): void {
    if (isSignedOut(error)) {
      this.#ports.onSignedOut();
    } else {
      this.problem = problemMessageOf(error, messages.accountPages.unexpectedAnswer);
    }
  }
}
