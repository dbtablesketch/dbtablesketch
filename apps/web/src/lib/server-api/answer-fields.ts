// The fields of an answer, each checked, so that a client answers what its types say. What is not as it
// must be becomes an `unexpected_answer`.
import {
  AuthRequestError,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "#lib/server-api/server-api-request.ts";

/** The answer in the client's words; an `unexpected_answer` when a field is not what it must be. */
export function readAnswer<Answer>(
  answer: unknown,
  answerOf: (body: Body) => Answer,
  messages: AuthClientMessages,
): Answer {
  try {
    return answerOf(bodyOf(answer));
  } catch (error) {
    if (!(error instanceof WrongShapeError)) {
      throw error;
    }
    throw new AuthRequestError({
      code: unexpectedAnswerCode,
      message: messages.unexpectedAnswer,
      status: 200,
    });
  }
}

/** A JSON object whose fields nobody has looked at. */
export type Body = Record<string, unknown>;

/** Names the field that is not what it must be, never what was in it. */
export class WrongShapeError extends Error {}

export function bodyOf(value: unknown): Body {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new WrongShapeError("not an object");
  }
  return value as Body;
}

export function textIn(body: Body, field: string): string {
  const value = body[field];
  if (typeof value !== "string") {
    throw new WrongShapeError(field);
  }
  return value;
}

export function numberIn(body: Body, field: string): number {
  const value = body[field];
  if (typeof value !== "number") {
    throw new WrongShapeError(field);
  }
  return value;
}

export function yesOrNoIn(body: Body, field: string): boolean {
  const value = body[field];
  if (typeof value !== "boolean") {
    throw new WrongShapeError(field);
  }
  return value;
}

export function listIn<Entry>(body: Body, field: string, entryOf: (body: Body) => Entry): Entry[] {
  const value = body[field];
  if (!Array.isArray(value)) {
    throw new WrongShapeError(field);
  }
  return value.map((entry) => entryOf(bodyOf(entry)));
}

export const optionalTextIn = (body: Body, field: string): string | null =>
  body[field] === null ? null : textIn(body, field);
