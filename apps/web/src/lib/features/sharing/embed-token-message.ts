// What the connecting window posts to the frame that opened it (SH-05.4). The window sends it only to
// its own origin, and the frame takes it only from its own origin, from the window it opened and for
// its own diagram.
// eslint-disable-next-line no-restricted-syntax -- a message between windows, not a kept name
const embedTokenMessageType = "dbtablesketch:embed-token";

export type EmbedTokenMessage = {
  type: typeof embedTokenMessageType;
  diagramId: string;
  token: string;
};

export function createEmbedTokenMessage(diagramId: string, token: string): EmbedTokenMessage {
  return { type: embedTokenMessageType, diagramId, token };
}

type ExpectedSender = {
  origin: string;
  /** The window the frame opened; null before it opened one. */
  connectWindow: unknown;
  diagramId: string;
};

/** The token of a message from the expected sender; null for every other message. */
export function readEmbedToken(
  message: Pick<MessageEvent<unknown>, "origin" | "source" | "data">,
  expected: ExpectedSender,
): string | null {
  if (
    expected.connectWindow === null ||
    message.source !== expected.connectWindow ||
    message.origin !== expected.origin
  ) {
    return null;
  }
  const { type, diagramId, token } = (message.data ?? {}) as Record<string, unknown>;
  const isForThisDiagram = type === embedTokenMessageType && diagramId === expected.diagramId;
  return isForThisDiagram && typeof token === "string" && token !== "" ? token : null;
}
