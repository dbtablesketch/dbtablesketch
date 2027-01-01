// Reads what is unpacked from a link or a file of others, where a few bytes can hold gigabytes.

/** All bytes of the stream; null when there are more than the bound, where reading stops. */
export async function readUpTo(
  stream: ReadableStream<Uint8Array<ArrayBuffer>>,
  largestBytes: number,
): Promise<ArrayBuffer | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let byteCount = 0;
  for (;;) {
    const { done: isDone, value: chunk } = await reader.read();
    if (isDone) {
      return new Blob(chunks).arrayBuffer();
    }
    byteCount += chunk.byteLength;
    if (byteCount > largestBytes) {
      void reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(chunk);
  }
}
