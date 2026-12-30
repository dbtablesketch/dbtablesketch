/** `Dec 29, 2026` from `2026-12-29`, the same on every computer. */
export function readableDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
