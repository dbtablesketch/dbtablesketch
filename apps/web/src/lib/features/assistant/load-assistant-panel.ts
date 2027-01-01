// The editor's part of the assistant, only in the build for a server (AI-01.4): the build's constant is
// read here, so the static build has none of it. The panel itself is loaded when its tab is first shown
// (AI-01.7).
import { goto } from "$app/navigation";

import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { ShownProviderClient } from "#lib/server-api/shown-provider-client.ts";

import AssistantTab from "./assistant-tab.svelte";
import { EditorAssistant, type EditorAssistantPorts } from "./editor-assistant.svelte.ts";
import { forgetAssistantChats } from "./forget-chats.ts";
import { ownKeySettingsAddress } from "./own-key-settings-address.ts";

export const assistantInEditor =
  __APP_MODE__ === "server"
    ? {
        label: assistantCommandMessages.tab,
        AssistantTab,
        tabWords: assistantCommandMessages,
        create: (
          diagramId: string,
          ports: Omit<
            EditorAssistantPorts,
            "readAssistantAccess" | "openOwnKeySettings" | "open" | "forgetChat"
          >,
        ) => {
          const providers = new ShownProviderClient(messages.accountPages);
          return new EditorAssistant({
            ...ports,
            readAssistantAccess: () => providers.readAssistantAccess(),
            // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved where it is made
            openOwnKeySettings: () => void goto(ownKeySettingsAddress()),
            forgetChat: async (accountId) =>
              forgetAssistantChats?.ofPersonAndDiagram(accountId, diagramId),
            open: async (shownProvider, surroundings) =>
              (await import("./open-assistant.ts")).openAssistant(
                diagramId,
                shownProvider,
                surroundings,
              ),
          });
        },
      }
    : undefined;
