// A large answer with render data as several messages from the core's worker to the page (PF-04.1). The
// browser unpacks a message in one task and collects garbage on the way, by what it allocates: the
// 2,000 tables and their lines that a picture is drawn from took over 50 ms, which somebody who types
// waits for. Each part is a message, so a task, of its own, and the transport hands on only the whole
// answer. Neither the core nor the protocol knows of it.
import {
  isEvent,
  type CoreMessage,
  type RenderData,
  type ResponseMessage,
} from "@dbtablesketch/core-protocol";

/** The render data that comes before the rest of the answer to request `part_of`. */
export type RenderAnswerPart = { part_of: number; result: { render: RenderData[] } };

/** How much one message holds: an object counts as one, and so does each column and index it shows. */
const largestPartWeight = 400;

function weightOf(data: RenderData): number {
  return data.kind === "table" ? 1 + data.columns.length + data.indexes.length : 1;
}

function renderOf(message: CoreMessage): RenderData[] | null {
  if (isEvent(message) || !message.ok || message.result === null) {
    return null;
  }
  const { render } = Object(message.result) as { render?: unknown };
  return Array.isArray(render) ? (render as RenderData[]) : null;
}

/** The message as it is, or an answer with much render data as its parts, the answer itself last. */
export function partsOfMessage(
  message: CoreMessage,
  largestWeight = largestPartWeight,
): (CoreMessage | RenderAnswerPart)[] {
  const render = renderOf(message);
  if (render === null) {
    return [message];
  }
  const answer = message as Extract<ResponseMessage, { ok: true }>;
  const parts: RenderAnswerPart[] = [];
  let partStart = 0;
  let weight = 0;
  for (const [position, data] of render.entries()) {
    const nextWeight = weightOf(data);
    if (position > partStart && weight + nextWeight > largestWeight) {
      parts.push({ part_of: answer.id, result: { render: render.slice(partStart, position) } });
      partStart = position;
      weight = 0;
    }
    weight += nextWeight;
  }
  if (parts.length === 0) {
    return [message];
  }
  const rest = { ...(answer.result as object), render: render.slice(partStart) };
  return [...parts, { ...answer, result: rest }];
}

/** Puts the parts together again: answers each whole message, and null for a part of one to come. */
export function messageJoiner(): (message: CoreMessage | RenderAnswerPart) => CoreMessage | null {
  const waitingParts = new Map<number, RenderData[][]>();
  return (message) => {
    if ("part_of" in message) {
      const parts = waitingParts.get(message.part_of) ?? [];
      parts.push(message.result.render);
      waitingParts.set(message.part_of, parts);
      return null;
    }
    const parts = isEvent(message) ? undefined : waitingParts.get(message.id);
    if (parts === undefined) {
      return message;
    }
    const answer = message as Extract<ResponseMessage, { ok: true }>;
    waitingParts.delete(answer.id);
    const render = [...parts, renderOf(answer) ?? []].flat();
    return { ...answer, result: { ...(answer.result as object), render } };
  };
}
