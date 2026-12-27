// The filters of the audit log's pages in the address, and what the server is asked for (SV-12.7).
import { expect, test } from "vitest";

import {
  addressSearchOf,
  auditFilterOf,
  auditFiltersInAddress,
  isAuditDay,
  noAuditFilters,
} from "./audit-filters.ts";

const filters = {
  personId: "0193c2a0-0000-7000-8000-000000000001",
  kind: "member_joined",
  fromDay: "2026-12-01",
  toDay: "2026-12-27",
};

test("SV-12.7 the address keeps the filters", () => {
  const search = addressSearchOf(filters);
  expect(auditFiltersInAddress(new URLSearchParams(search), "team")).toEqual(filters);
  expect(addressSearchOf(noAuditFilters)).toBe("");
});

test("SV-12.7 what nobody can choose on the page is left out of an address", () => {
  const search = new URLSearchParams("person=ada&kind=signed_in&from=2026-02-30&until=soon");
  expect(auditFiltersInAddress(search, "team")).toEqual(noAuditFilters);
  expect(auditFiltersInAddress(search, "instance").kind).toBe("signed_in");
});

test("SV-12.7 a year that is still being typed is no day", () => {
  expect(["0002-12-27", "0202-12-27", "", "2026-12-27"].map(isAuditDay)).toEqual([
    false,
    false,
    false,
    true,
  ]);
});

test("SV-12.7 the days go from midnight to midnight where the reader is, the last one included", () => {
  const { from, to, personId, kind } = auditFilterOf(filters);
  expect(from).toBe(new Date(2026, 11, 1).toISOString());
  expect(to).toBe(new Date(2026, 11, 28).toISOString());
  expect({ personId, kind }).toEqual({ personId: filters.personId, kind: filters.kind });
  expect(auditFilterOf(noAuditFilters)).toEqual({});
  expect(auditFilterOf({ ...noAuditFilters, toDay: "2026-12-31" }).to).toBe(
    new Date(2027, 0, 1).toISOString(),
  );
});
