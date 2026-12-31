// What a failed test request says (AI-11.1), in the admin's section and in a person's own (AI-13.8).
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

export type TestRequestResult =
  { kind: "passed"; model: string } | { kind: "failed"; lines: string[] };

/**
 * The step that failed, what can be done, and the provider's status and code. `ownWords` says what can be
 * done in place of the server, whose sentences are for the admin and speak of the address.
 */
export function testFailureLines(
  error: unknown,
  unexpectedAnswer: string,
  ownWords?: (step: unknown, status: unknown) => string | undefined,
): string[] {
  const lines = [problemMessageOf(error, unexpectedAnswer)];
  if (error instanceof AuthRequestError && error.code === "assistant_failed") {
    const { step, status, provider_code: code } = error.details;
    lines[0] = ownWords?.(step, status) ?? error.message;
    const stepLine = typeof step === "string" ? labels.failedSteps[step] : undefined;
    if (stepLine !== undefined) {
      lines.unshift(stepLine);
    }
    if (typeof status === "number") {
      lines.push(
        typeof code === "string"
          ? labels.providerStatusAndCode(status, code)
          : labels.providerStatus(status),
      );
    } else if (typeof code === "string") {
      lines.push(labels.providerCode(code));
    }
  }
  return lines;
}
