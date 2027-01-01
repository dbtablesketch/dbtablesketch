// Where somebody can support the project with money (D43). Null until Open Collective has taken the
// project in, and then the app says nothing about it. The website has the same address in the
// repository's variable SUPPORT_ADDRESS. Here it is code, so that every build has it: the website's
// app, the Docker image and the server's files.
export const supportAddress: string | null = null;

/** The address when it is one that a button may open, else null. */
export function supportAddressOf(value: string | null): string | null {
  return value !== null && /^https:\/\/\S+$/.test(value) ? value : null;
}
