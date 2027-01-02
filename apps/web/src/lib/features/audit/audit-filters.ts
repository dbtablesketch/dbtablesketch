// The filters of the audit log's pages (SV-12.7) as they stand in the page's address, so a reload keeps
// them. The days are those of the reader's time zone; the server is asked for moments.
import type { AuditFilter, AuditLogName } from "#lib/server-api/audit-client.ts";

import { auditKindsOf } from "./describe-audit-event.ts";

/** What the page is filtered by; the empty text for no filter. */
export type AuditFilters = {
  personId: string;
  kind: string;
  /** The first and the last day, such as `2026-12-27`. */
  fromDay: string;
  toDay: string;
};

export const noAuditFilters: AuditFilters = { personId: "", kind: "", fromDay: "", toDay: "" };

const searchParameters = {
  personId: "person",
  kind: "kind",
  fromDay: "from",
  toDay: "until",
} as const satisfies Record<keyof AuditFilters, string>;

const filterNames = Object.keys(searchParameters) as (keyof AuditFilters)[];

export const hasAuditFilters = (filters: AuditFilters) =>
  filterNames.some((name) => filters[name] !== "");

export const areSameAuditFilters = (some: AuditFilters, others: AuditFilters) =>
  filterNames.every((name) => some[name] === others[name]);

/** The filters of an address. What nobody could have chosen on the page is left out. */
export function auditFiltersInAddress(
  search: Pick<URLSearchParams, "get">,
  log: AuditLogName["kind"],
): AuditFilters {
  const read = (name: keyof AuditFilters, isValid: (text: string) => boolean) => {
    const text = search.get(searchParameters[name]) ?? "";
    return isValid(text) ? text : "";
  };
  return {
    personId: read("personId", (text) => /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(text)),
    kind: read("kind", (text) => auditKindsOf(log).some((kind) => kind === text)),
    fromDay: read("fromDay", isAuditDay),
    toDay: read("toDay", isAuditDay),
  };
}

/** The search part of the address with these filters; the empty text without any. */
export function addressSearchOf(filters: AuditFilters): string {
  const search = new URLSearchParams();
  for (const name of filterNames) {
    if (filters[name] !== "") {
      search.set(searchParameters[name], filters[name]);
    }
  }
  return search.size === 0 ? "" : `?${search}`;
}

/** What the server is asked for: from the start of the first day to the start of the day after the last. */
export function auditFilterOf({ personId, kind, fromDay, toDay }: AuditFilters): AuditFilter {
  return {
    ...(personId === "" ? {} : { personId }),
    ...(kind === "" ? {} : { kind }),
    ...(fromDay === "" ? {} : { from: startOfDay(fromDay, 0) }),
    ...(toDay === "" ? {} : { to: startOfDay(toDay, 1) }),
  };
}

/** Whether it is a whole day of this log's times; a year that is still being typed is none. */
export function isAuditDay(text: string): boolean {
  if (!/^2\d{3}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const time = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(text);
}

/** The moment the day, or one some days later, starts where the reader is. */
function startOfDay(day: string, laterDays: number): string {
  const [year = 0, month = 1, dayOfMonth = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, dayOfMonth + laterDays).toISOString();
}
