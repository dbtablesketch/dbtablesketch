/**
 * Whether two pieces of plain data (JSON) say the same, whatever fields they have. It makes nothing
 * to throw away, since it runs over a whole answer of the core at once (CM-03.6).
 */
export function isSame(one: unknown, other: unknown): boolean {
  if (one === other) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null) {
    return false;
  }
  if (Array.isArray(one)) {
    if (!Array.isArray(other) || one.length !== other.length) {
      return false;
    }
    for (let position = 0; position < one.length; position++) {
      if (!isSame(one[position], other[position])) {
        return false;
      }
    }
    return true;
  }
  let fieldCount = 0;
  for (const field in one) {
    fieldCount += 1;
    if (
      !isSame((one as Record<string, unknown>)[field], (other as Record<string, unknown>)[field])
    ) {
      return false;
    }
  }
  return fieldCount === Object.keys(other).length && !Array.isArray(other);
}
