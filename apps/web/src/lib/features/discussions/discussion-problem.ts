// Why a request of the discussions failed, in words to show beside what failed.
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { AuthRequestError, unexpectedAnswerCode } from "#lib/server-api/server-api-request.ts";

export type DiscussionProblem = {
  /** The server's code, that of the text when the text was refused. */
  code: string;
  reason: string;
};

export function discussionProblemOf(error: unknown, unexpectedAnswer: string): DiscussionProblem {
  const refusedText = error instanceof AuthRequestError ? error.fields.text : undefined;
  if (refusedText !== undefined) {
    return { code: refusedText.code, reason: refusedText.message };
  }
  return {
    code: error instanceof AuthRequestError ? error.code : unexpectedAnswerCode,
    reason: problemMessageOf(error, unexpectedAnswer),
  };
}
