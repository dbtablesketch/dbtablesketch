// Which addresses of a message become links (DS-10.3).

const linkProtocols = new Set(["http:", "https:", "mailto:"]);

/**
 * The address as the browser reads it, or null when it must not be a link. The protocol is asked of
 * `URL` and not of a pattern on the text, since a browser drops tabs and line breaks in
 * `java\nscript:`. The answer is the read form, so the tooltip shows where the link really goes.
 */
export function safeAddress(address: string): string | null {
  if (!URL.canParse(address)) {
    return null;
  }
  const url = new URL(address);
  return linkProtocols.has(url.protocol) ? url.href : null;
}
