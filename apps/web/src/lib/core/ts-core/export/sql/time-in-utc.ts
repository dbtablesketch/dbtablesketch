// A time with an offset in UTC without it. PostgreSQL writes `2026-02-03 10:15:00+00`, MySQL reads
// an offset only as `+00:00` and brings the time to the session's zone, and MariaDB reads none.

const timeWithOffset =
  /^([1-9]\d{3})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})((?::\d{2}(?:\.\d+)?)?) ?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;

const twoDigits = (number: number) => String(number).padStart(2, "0");

/** The time in UTC, its seconds as they were, or the text itself when it is no time with an offset. */
export function timeInUtc(text: string): string {
  const match = timeWithOffset.exec(text);
  if (!match) {
    return text;
  }
  const [year, month, day, hour, minute] = match.slice(1, 6).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const seconds = match[6]!;
  const offsetHours = Number(match[8] ?? 0);
  const offsetMinutes = Number(match[9] ?? 0);
  const isDate = new Date(Date.UTC(year, month - 1, day)).getUTCMonth() === month - 1 && day > 0;
  if (!isDate || hour > 23 || minute > 59 || offsetHours > 23 || offsetMinutes > 59) {
    return text;
  }
  const offset = (match[7] === "-" ? -1 : 1) * (offsetHours * 60 + offsetMinutes);
  const utc = new Date(Date.UTC(year, month - 1, day, hour, minute - offset));
  const date = `${utc.getUTCFullYear()}-${twoDigits(utc.getUTCMonth() + 1)}-${twoDigits(utc.getUTCDate())}`;
  return `${date} ${twoDigits(utc.getUTCHours())}:${twoDigits(utc.getUTCMinutes())}${seconds}`;
}
