// Reads a stream of events (`text/event-stream`) out of the body of an answer to `fetch`, since the
// browser's own reader of such streams can send no `POST`. A piece of the body can end anywhere, in the
// middle of a character too.

/**
 * The data of each whole event, as it comes. Comments, which are signs of life, and the other fields are
 * passed over, and so is an event whose empty line never came. Whoever stops reading closes the
 * connection. Throws what the connection fails with.
 */
export async function* readEventData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let unfinishedLine = "";
  let dataLines: string[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      // An event can have many megabytes, so only what is new is searched for the end of a line.
      const [lineEnd = "", ...nextLines] = decoder.decode(value, { stream: true }).split("\n");
      unfinishedLine += lineEnd;
      for (const nextLine of nextLines) {
        const line = unfinishedLine.endsWith("\r") ? unfinishedLine.slice(0, -1) : unfinishedLine;
        unfinishedLine = nextLine;
        if (line === "" && dataLines.length > 0) {
          const data = dataLines.join("\n");
          dataLines = [];
          yield data;
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(line.startsWith("data: ") ? 6 : 5));
        }
      }
    }
  } finally {
    // Fails when the connection did, which was thrown already.
    await reader.cancel().catch(() => {});
  }
}
