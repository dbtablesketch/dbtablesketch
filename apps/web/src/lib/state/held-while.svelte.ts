// What only a covered part of the page shows is not worked out again for every change under the cover:
// with thousands of tables that is work and garbage for what nobody sees (PR-03.7).

/**
 * What `read` gives, kept as it is while `isHeld`, and worked out once when that ends. It is read while
 * held only when there is nothing to keep yet.
 */
export function heldWhile<Value>(
  isHeld: () => boolean,
  read: () => Value,
): { readonly current: Value } {
  let kept: { value: Value } | null = null;
  const current = $derived.by(() => {
    if (kept === null || !isHeld()) {
      kept = { value: read() };
    }
    return kept.value;
  });
  return {
    get current() {
      return current;
    },
  };
}
