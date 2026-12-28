// The pages of the list of threads put together (DS-02.6). A thread that gets a message between two
// pages moves to the front, so no later page has it. The later page's count is higher then, and the
// first page is read again.
import type { ListedThread, ThreadListPage } from "#lib/server-api/discussions-client.ts";

/** The pages read so far. */
export type ReadThreads = {
  /** By their newest message, each once. */
  threads: ListedThread[];
  nextCursor: string | null;
  /** The count of the newest first page: what happened up to it is in the list. */
  seenCount: number;
};

export type ReadThreadPage = (cursor: string | null) => Promise<ThreadListPage>;

export async function readFirstThreads(readPage: ReadThreadPage): Promise<ReadThreads> {
  const { threads, nextCursor, discussionCount } = await readPage(null);
  return { threads, nextCursor, seenCount: discussionCount };
}

/** The threads read so far with those of the next page. */
export async function readNextThreads(
  readPage: ReadThreadPage,
  read: ReadThreads,
): Promise<ReadThreads> {
  if (read.nextCursor === null) {
    return read;
  }
  const page = await readPage(read.nextCursor);
  const threads = withoutRepeats([...read.threads, ...page.threads]);
  if (page.discussionCount <= read.seenCount) {
    return { threads, nextCursor: page.nextCursor, seenCount: read.seenCount };
  }
  const first = await readFirstThreads(readPage);
  return first.nextCursor === null
    ? first
    : {
        threads: withoutRepeats([...first.threads, ...threads]),
        nextCursor: page.nextCursor,
        seenCount: first.seenCount,
      };
}

/** Each thread once, at its first place. */
function withoutRepeats(threads: ListedThread[]): ListedThread[] {
  const threadsById = new Map<string, ListedThread>();
  for (const thread of threads) {
    if (!threadsById.has(thread.id)) {
      threadsById.set(thread.id, thread);
    }
  }
  return [...threadsById.values()];
}
