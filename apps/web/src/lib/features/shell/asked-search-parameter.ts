// What an address asks the editor for in one parameter of its search, as a discussion (DS-02.5) or a
// proposal (PR-02.3). An address can hold anything, so what it asks for is checked before it is used.

const uuidForm = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** What the parameter has, as it stands there, and the address without it; null without the parameter. */
export function takeAskedSearchParameter(
  href: string,
  parameterName: string,
): { asked: string; address: URL } | null {
  const address = new URL(href);
  const asked = address.searchParams.get(parameterName);
  if (asked === null) {
    return null;
  }
  address.searchParams.delete(parameterName);
  return { asked, address };
}

/** Whether this can be the id of something the server keeps. No other text goes into a request. */
export function isUuid(text: string): boolean {
  return uuidForm.test(text);
}
