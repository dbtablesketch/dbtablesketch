// Others at work in the preview's open discussion (`?show=live-discussions`, RT-03.4): Cleo answers it
// three times, and once there is unsent text in the field Ana deletes it.
import type { previewDiscussionsOf } from "./preview-discussions.ts";

const stepMilliseconds = 4_000;
const answers = [
  "I looked at it again.",
  "There are two of them.",
  "Let us talk about it tomorrow.",
];

/** Goes on until the returned function is called. */
export function startOthersWriting(loading: ReturnType<typeof previewDiscussionsOf>): () => void {
  const answerCounts = new Map<string, number>();
  async function takeStep() {
    const { discussions, answerAsOther, deleteAsOther } = await loading;
    const thread = discussions.openThread;
    if (thread?.view.kind !== "ready") {
      return;
    }
    const answerCount = answerCounts.get(thread.id) ?? 0;
    const text = answers[answerCount];
    if (text !== undefined) {
      answerCounts.set(thread.id, answerCount + 1);
      await answerAsOther(thread.id, text);
    } else if (thread.answer.isUnsent) {
      await deleteAsOther(thread.id);
    }
  }
  const timer = setInterval(() => void takeStep(), stepMilliseconds);
  return () => clearInterval(timer);
}
