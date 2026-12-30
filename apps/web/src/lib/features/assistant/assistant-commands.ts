// The commands that open the assistant (AI-01.7): the first item of the AI button's menu, the one in
// View, and both in the command palette. While there is no assistant for this person on this diagram,
// nothing shows them (AI-01.4).
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

import type { AssistantOpening } from "./assistant-opening.svelte.ts";

export function createAssistantCommands(
  opening: AssistantOpening,
  isOffered: () => boolean,
): EditorCommand[] {
  return [
    {
      id: "assistant.ask",
      label: assistantCommandMessages.ask,
      description: assistantCommandMessages.askLine,
      isOffered,
      run: () => opening.ask(),
    },
    {
      id: "view.assistant",
      label: assistantCommandMessages.assistant,
      isOffered,
      isChecked: () => opening.isTabShown,
      closesMenu: true,
      run: () => opening.toggleTab(),
    },
  ];
}
