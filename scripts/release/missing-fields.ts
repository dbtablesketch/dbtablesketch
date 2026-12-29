// What an upgrade lost (DR-08.1, DR-08.3; docs/plans/08-releases.md, Before 1.0.0): every value
// the old side had has to be in the new one at its place. Fields the format has got since may be
// there too, so the two sides are not compared as equal texts.

/** A change an upgrade makes on purpose, so it is not reported. */
export type ChangeOnPurpose = {
  /** The path as `missingFields` gives it, such as `/settings/autosave_seconds`. */
  path: string;
  reason: string;
  isExpected: (before: unknown, after: unknown) => boolean;
};

type JsonObject = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(entry: unknown): string | null {
  return isJsonObject(entry) && (typeof entry.id === "string" || typeof entry.id === "number")
    ? String(entry.id)
    : null;
}

/** The ids of a list whose entries all have one, otherwise null. */
function idsOf(list: unknown[]): string[] | null {
  const ids = list.map(idOf);
  return ids.every((id): id is string => id !== null) ? ids : null;
}

/**
 * The path of every value of `before` that is gone from `after` or different there, such as
 * `/schema/tables/<id>/name: different`. List entries are matched by `id` and have to keep their
 * order; entries without one are matched by position, and their list has to keep its length. The
 * values themselves are never given, since settings may hold secrets.
 */
export function missingFields(
  before: unknown,
  after: unknown,
  changesOnPurpose: readonly ChangeOnPurpose[] = [],
): string[] {
  const problems: string[] = [];

  function compareLists(beforeList: unknown[], afterList: unknown[], path: string): void {
    const beforeIds = idsOf(beforeList);
    const afterIds = idsOf(afterList);
    if (beforeIds === null || afterIds === null) {
      if (beforeList.length !== afterList.length) {
        problems.push(`${path}: different length`);
      }
      beforeList.forEach((entry, index) => {
        if (index < afterList.length) {
          compare(entry, afterList[index], `${path}/${index}`);
        } else {
          problems.push(`${path}/${index}: gone`);
        }
      });
      return;
    }
    beforeIds.forEach((id, index) => {
      const afterIndex = afterIds.indexOf(id);
      if (afterIndex < 0) {
        problems.push(`${path}/${id}: gone`);
      } else {
        compare(beforeList[index], afterList[afterIndex], `${path}/${id}`);
      }
    });
    const keptBefore = beforeIds.filter((id) => afterIds.includes(id));
    const keptAfter = afterIds.filter((id) => beforeIds.includes(id));
    if (keptBefore.join("\n") !== keptAfter.join("\n")) {
      problems.push(`${path}: different order`);
    }
  }

  function compare(beforeValue: unknown, afterValue: unknown, path: string): void {
    const isOnPurpose = changesOnPurpose.some(
      (change) => change.path === path && change.isExpected(beforeValue, afterValue),
    );
    if (isOnPurpose) {
      return;
    }
    if (Array.isArray(beforeValue) && Array.isArray(afterValue)) {
      compareLists(beforeValue, afterValue, path);
    } else if (isJsonObject(beforeValue) && isJsonObject(afterValue)) {
      for (const [name, value] of Object.entries(beforeValue)) {
        if (Object.hasOwn(afterValue, name)) {
          compare(value, afterValue[name], `${path}/${name}`);
        } else {
          problems.push(`${path}/${name}: gone`);
        }
      }
    } else if (beforeValue !== afterValue) {
      problems.push(`${path === "" ? "/" : path}: different`);
    }
  }

  compare(before, after, "");
  return problems;
}

/** What the upgrade steps change on purpose in a diagram saved in `formatVersion`. */
export function diagramChangesOnPurpose(formatVersion: number): ChangeOnPurpose[] {
  const changes: ChangeOnPurpose[] = [
    {
      path: "/format_version",
      reason: "an older document is upgraded to the current version",
      isExpected: (before, after) => Number(after) > Number(before),
    },
  ];
  if (formatVersion < 6) {
    changes.push({
      path: "/settings/autosave_seconds",
      reason: "no app could turn autosave off before version 6, so null becomes the default",
      isExpected: (before, after) => before === null && after === 20,
    });
  }
  return changes;
}
