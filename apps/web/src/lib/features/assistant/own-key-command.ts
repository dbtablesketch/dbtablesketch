// Use your own AI key (AI-13.6): the AI button's menu and the command palette have it where the admin has
// no provider and people can use a key of their own. It opens that section of their settings.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

export function createOwnKeyCommand(
  openSettings: () => void,
  isOffered?: () => boolean,
): EditorCommand {
  return {
    id: "assistant.useOwnKey",
    label: assistantCommandMessages.useOwnKey,
    description: assistantCommandMessages.useOwnKeyLine,
    isOffered,
    run: openSettings,
  };
}
