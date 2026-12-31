// What a failed test request says (AI-11.1), in the admin's section and in a person's own (AI-13.8).
import { problemMessageOf } from "#lib/features/teams/request-problem.ts";
import { assistantSettingsMessages as labels } from "#lib/i18n/assistant-settings-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

export type TestRequestResult =
  { kind: "passed"; model: string } | { kind: "failed"; lines: string[] };

/** The step that failed, what can be done, and the provider's status and code. */
export function testFailureLines(error: unknown, unexpectedAnswer: string): string[] {
  const lines = [problemMessageOf(error, unexpectedAnswer)];
  if (error instanceof AuthRequestError && error.code === "assistant_failed") {
    const { step, status, provider_code: code } = error.details;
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
