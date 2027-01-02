import type { Dialect } from "@dbtablesketch/core-protocol";
// The names a link has are in the rules the prompts for a chat read too (AL-02.4).
import { driverOfDialect, driverSearchParameter } from "@dbtablesketch/core-protocol/link-rules";

export { driverOfDialect, driverSearchParameter };

/** `?driver=` values (DB-05.1, DB-02.2, DB-10.1, DB-15.1, plan D5); matched without case. */
const dialectsByDriver: Record<string, Dialect> = {
  ...Object.fromEntries(
    Object.entries(driverOfDialect).map(([dialect, driver]) => [driver, dialect as Dialect]),
  ),
  postgresql: "postgresql",
};

export type DriverLink = {
  dialect: Dialect;
  /** Whether the value is one this app knows; an unknown one gives MySQL with a notice. */
  isKnown: boolean;
  /** The value as typed. */
  driver: string;
};

/** The dialect a driver link asks for; null when there is no link. An unknown value is MySQL. */
export function dialectOfDriverLink(url: {
  searchParams: Pick<URLSearchParams, "get">;
}): DriverLink | null {
  const driver = url.searchParams.get(driverSearchParameter);
  if (driver === null) {
    return null;
  }
  const dialect = dialectsByDriver[driver.toLowerCase()];
  if (dialect === undefined) {
    return { dialect: "mysql", isKnown: false, driver };
  }
  return { dialect, isKnown: true, driver };
}
