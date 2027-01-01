// Asks the assistant about one diagram and gives the events of its answer as they come
// (docs/plans/13-assistant-answers.md). It sends each question once and never again by itself.
import type { Operation } from "@dbtablesketch/core-protocol";

import { readEventData } from "#lib/server-api/event-stream.ts";
import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** The code of an answer that ended before its last event. */
export const answerBrokeOffCode = "answer_broke_off";

export type AssistantQuestion = {
  /** The host the person agreed to (AI-01.6). */
  providerHost: string;
  /** Whose key they agreed to (AI-13.4). */
  keyOwner: "own" | "instance";
  /** The last revision the editor has confirmed. */
  revision: number;
  /** The chat, oldest first. The last message is the question. */
  messages: readonly { author: "person" | "assistant"; text: string }[];
  selectedTableIds: readonly string[];
  /** Whether it asks for a review, which the server adds its counts and the issues to (AI-04.1). */
  isReview: boolean;
  /** The changes of an answer that was cut off, to go on with it (AI-03.5); empty otherwise. */
  suggestedOperations: readonly Operation[];
};

export type AnswerFinding = {
  title: string;
  reason: string;
  tableIds: readonly string[];
  /** Names the assistant gave that no table has. */
  unknownTables: readonly string[];
  /** What puts it right, with the ids of what it makes; left out when nothing can be applied (AI-04.3). */
  operations?: readonly Operation[];
  /** Why the change that the assistant gave does not run. */
  changeProblem?: string;
};

/** What to arrange; the whole diagram when both are empty. */
export type AnswerLayout = { tableIds: readonly string[]; groupIds: readonly string[] };

export type AnswerEvent =
  | { type: "text"; text: string }
  /** One more part fits. The count is of all parts so far. */
  | { type: "part"; operations: readonly Operation[]; addedTableCount: number }
  | { type: "findings"; findings: readonly AnswerFinding[] }
  | { type: "layout"; layout: AnswerLayout }
  /** All parts as one, with the ids of what they make. */
  | { type: "suggestion"; operations: readonly Operation[]; addedTableCount: number }
  | { type: "left_out"; reasons: readonly string[] }
  | { type: "cut_off" }
  | { type: "failed"; code: string }
  /** The last event; null when there is no limit for a day. */
  | { type: "ended"; messagesLeft: number | null };

export class AssistantClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;
  readonly #answersPath: string;

  constructor(diagramId: string, messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#answersPath = `/api/diagrams/${encodeURIComponent(diagramId)}/assistant/answers`;
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /**
   * The events up to `ended`. Throws an AuthRequestError with the server's code when it refuses the
   * question, and with `answer_broke_off` when the stream ends too early. The signal stops the answer,
   * also at the provider.
   */
  async *ask(question: AssistantQuestion, signal: AbortSignal): AsyncGenerator<AnswerEvent> {
    const response = await this.#requester.openAnswer(
      this.#answersPath,
      {
        provider_host: question.providerHost,
        key_owner: question.keyOwner,
        revision: question.revision,
        messages: question.messages,
        selected_table_ids: question.selectedTableIds,
        ...(question.isReview ? { is_review: true } : {}),
        ...(question.suggestedOperations.length > 0
          ? { suggested_ops: question.suggestedOperations }
          : {}),
      },
      signal,
    );
    const isEventStream = response.headers.get("Content-Type")?.startsWith("text/event-stream");
    if (!isEventStream || response.body === null) {
      throw this.#unexpectedAnswer(response.status);
    }
    const eventData = readEventData(response.body);
    try {
      for (;;) {
        const next = await eventData.next().catch(() => null);
        if (next === null || next.done) {
          throw new AuthRequestError({
            code: answerBrokeOffCode,
            message: this.#messages.unreachable,
            status: response.status,
          });
        }
        const event = readAnswerEvent(next.value);
        if (event === "malformed") {
          throw this.#unexpectedAnswer(response.status);
        }
        if (event !== "unknown") {
          yield event;
          if (event.type === "ended") {
            return;
          }
        }
      }
    } finally {
      await eventData.return(undefined);
    }
  }

  #unexpectedAnswer(status: number): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status,
    });
  }
}

/** The event in one line of JSON. A newer server can have events that this app does not know. */
function readAnswerEvent(data: string): AnswerEvent | "unknown" | "malformed" {
  let given: unknown;
  try {
    given = JSON.parse(data);
  } catch {
    return "malformed";
  }
  if (typeof given !== "object" || given === null) {
    return "malformed";
  }
  const event = given as Record<string, unknown>;
  switch (event.type) {
    case "text":
      return typeof event.text === "string" ? { type: "text", text: event.text } : "malformed";
    case "part":
    case "suggestion":
      return isListOf(event.ops, isOperation) && typeof event.added_table_count === "number"
        ? { type: event.type, operations: event.ops, addedTableCount: event.added_table_count }
        : "malformed";
    case "findings":
      return isListOf(event.findings, isGivenFinding)
        ? {
            type: "findings",
            findings: event.findings.map((finding) => ({
              title: finding.title,
              reason: finding.reason,
              tableIds: finding.table_ids,
              unknownTables: finding.unknown_tables,
              ...(finding.ops === undefined ? {} : { operations: finding.ops }),
              ...(finding.change_problem === undefined
                ? {}
                : { changeProblem: finding.change_problem }),
            })),
          }
        : "malformed";
    case "layout":
      return isListOf(event.table_ids, isText) && isListOf(event.group_ids, isText)
        ? { type: "layout", layout: { tableIds: event.table_ids, groupIds: event.group_ids } }
        : "malformed";
    case "left_out":
      return isListOf(event.reasons, isText)
        ? { type: "left_out", reasons: event.reasons }
        : "malformed";
    case "cut_off":
      return { type: "cut_off" };
    case "failed":
      return typeof event.code === "string" ? { type: "failed", code: event.code } : "malformed";
    case "ended": {
      const messagesLeft = event.messages_left ?? null;
      return messagesLeft === null || typeof messagesLeft === "number"
        ? { type: "ended", messagesLeft }
        : "malformed";
    }
    default:
      return typeof event.type === "string" ? "unknown" : "malformed";
  }
}

type GivenFinding = {
  title: string;
  reason: string;
  table_ids: string[];
  unknown_tables: string[];
  ops?: Operation[];
  change_problem?: string;
};

function isListOf<Entry>(
  value: unknown,
  isEntry: (entry: unknown) => entry is Entry,
): value is Entry[] {
  return Array.isArray(value) && value.every(isEntry);
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

/** The core checks the rest of an operation when it runs. */
function isOperation(value: unknown): value is Operation {
  return typeof (value as { op?: unknown } | null)?.op === "string";
}

function isGivenFinding(value: unknown): value is GivenFinding {
  const { title, reason, table_ids, unknown_tables, ops, change_problem } = (value ??
    {}) as Partial<GivenFinding>;
  return (
    isText(title) &&
    isText(reason) &&
    isListOf(table_ids, isText) &&
    isListOf(unknown_tables, isText) &&
    (ops === undefined || isListOf(ops, isOperation)) &&
    (change_problem === undefined || isText(change_problem))
  );
}
