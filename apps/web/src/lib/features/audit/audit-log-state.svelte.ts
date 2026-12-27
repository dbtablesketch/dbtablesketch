// The state of an audit log's page (SV-12.7): the events that match the filters, the newest first, with
// more on request. The requests come in as functions, so the pages on the server and the design preview
// share it.
import { isRefusal, isSignedOut, problemMessageOf } from "#lib/features/teams/request-problem.ts";
import type {
  AuditEvent,
  AuditExportFormat,
  AuditFilter,
  AuditLogName,
  AuditPage,
  AuditPerson,
  AuditPersonChoice,
} from "#lib/server-api/audit-client.ts";

import {
  areSameAuditFilters,
  auditFilterOf,
  noAuditFilters,
  type AuditFilters,
} from "./audit-filters.ts";

export type AuditLogView =
  | { kind: "loading" }
  /** No such team, or the person is not in it: the server does not say which (TM-02.1). */
  | { kind: "not-found" }
  /** A member of the team who does not run it, with the server's words. */
  | { kind: "refused"; reason: string }
  | { kind: "failed"; reason: string }
  | { kind: "ready"; events: AuditEvent[]; nextCursor: string | null };

/** What the page asks for and tells, about one log. */
export type AuditLogPorts = {
  logKind: AuditLogName["kind"];
  /** The name of the team whose log it is; not there for the instance's. */
  readTeamName?(): Promise<string>;
  readPage(filter: AuditFilter, cursor: string | null): Promise<AuditPage>;
  findPeople(searchedName: string): Promise<AuditPersonChoice[]>;
  /** The address of the file with these events. */
  exportAddress(filter: AuditFilter, format: AuditExportFormat): string;
  onSignedOut(): void;
  /** Not there where the page itself says that the person may not read the log. */
  onForbidden?(): void;
};

export class AuditLogState {
  view = $state.raw<AuditLogView>({ kind: "loading" });
  teamName = $state<string | null>(null);
  filters = $state.raw<AuditFilters>(noAuditFilters);
  /** Whether the first page of these filters is on its way; what was there before still shows. */
  isReading = $state(false);
  isReadingMore = $state(false);
  /** Why the next page did not come. */
  moreProblem = $state<string | null>(null);

  readonly logKind: AuditLogName["kind"];
  /**
   * The person filtered by: as chosen on the page, or as an event names them. Null when neither tells
   * the name.
   */
  readonly filteredPerson = $derived.by((): AuditPerson | null => {
    const { personId } = this.filters;
    return this.#chosenPerson?.id === personId
      ? this.#chosenPerson
      : (this.#namedPeople.find(({ id }) => id === personId) ?? null);
  });

  #chosenPerson = $state.raw<AuditPersonChoice | null>(null);
  readonly #namedPeople = $derived.by(() =>
    this.view.kind === "ready"
      ? this.view.events.flatMap(({ person, subject, concernedPerson }) =>
          [person, subject.type === "user" ? subject : null, concernedPerson].filter(
            (named) => named !== null,
          ),
        )
      : [],
  );

  readonly #ports: AuditLogPorts;
  readonly #unexpectedAnswer: string;
  /** Counts the first pages asked for, since only the answer to the last one counts. */
  #readCount = 0;

  constructor(ports: AuditLogPorts, unexpectedAnswer: string) {
    this.#ports = ports;
    this.logKind = ports.logKind;
    this.#unexpectedAnswer = unexpectedAnswer;
  }

  /** Shows the events these filters leave, and asks for nothing when they show already. */
  async showFilters(filters: AuditFilters): Promise<void> {
    if (this.#readCount === 0 || !areSameAuditFilters(filters, this.filters)) {
      this.filters = filters;
      await this.load();
    }
  }

  /** Reads the first page. */
  async load(): Promise<void> {
    this.#readCount += 1;
    const readNumber = this.#readCount;
    this.isReading = true;
    this.isReadingMore = false;
    this.moreProblem = null;
    try {
      const [{ events, nextCursor }] = await Promise.all([
        this.#ports.readPage(auditFilterOf(this.filters), null),
        this.#readTeamName(),
      ]);
      if (readNumber === this.#readCount) {
        this.view = { kind: "ready", events, nextCursor };
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        this.#showUnreadable(error);
      }
    } finally {
      if (readNumber === this.#readCount) {
        this.isReading = false;
      }
    }
  }

  /** Adds the next page below the events that show; answers how many came. */
  async showMore(): Promise<number> {
    const { view } = this;
    if (view.kind !== "ready" || view.nextCursor === null || this.isReading || this.isReadingMore) {
      return 0;
    }
    const readNumber = this.#readCount;
    this.isReadingMore = true;
    this.moreProblem = null;
    try {
      const { events, nextCursor } = await this.#ports.readPage(
        auditFilterOf(this.filters),
        view.nextCursor,
      );
      if (readNumber !== this.#readCount) {
        return 0;
      }
      this.view = { kind: "ready", events: [...view.events, ...events], nextCursor };
      return events.length;
    } catch (error) {
      if (readNumber === this.#readCount) {
        if (isSignedOut(error) || isRefusal(error, "not_found") || isRefusal(error, "forbidden")) {
          this.#showUnreadable(error);
        } else {
          this.moreProblem = problemMessageOf(error, this.#unexpectedAnswer);
        }
      }
      return 0;
    } finally {
      if (readNumber === this.#readCount) {
        this.isReadingMore = false;
      }
    }
  }

  findPeople(searchedName: string): Promise<AuditPersonChoice[]> {
    return this.#ports.findPeople(searchedName);
  }

  /** Remembers the name of the person whose id goes into the filters. */
  rememberPerson(person: AuditPersonChoice): void {
    this.#chosenPerson = person;
  }

  exportAddress(format: AuditExportFormat): string {
    return this.#ports.exportAddress(auditFilterOf(this.filters), format);
  }

  async #readTeamName(): Promise<void> {
    if (this.teamName === null && this.#ports.readTeamName !== undefined) {
      this.teamName = await this.#ports.readTeamName();
    }
  }

  #showUnreadable(error: unknown): void {
    if (isSignedOut(error)) {
      this.#ports.onSignedOut();
    } else if (isRefusal(error, "not_found")) {
      this.view = { kind: "not-found" };
    } else if (isRefusal(error, "forbidden")) {
      if (this.#ports.onForbidden !== undefined) {
        this.#ports.onForbidden();
      } else {
        this.view = { kind: "refused", reason: problemMessageOf(error, this.#unexpectedAnswer) };
      }
    } else {
      this.view = { kind: "failed", reason: problemMessageOf(error, this.#unexpectedAnswer) };
    }
  }
}
