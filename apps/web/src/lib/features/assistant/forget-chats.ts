// Deletes the chats with the assistant that this browser keeps (AI-09.3), for the pages where a person
// signs out or deletes a diagram. Only a server's build has any, so the static build has nothing of it.
import type { AssistantChats } from "#lib/storage/assistant-chats.ts";

async function removeChats(remove: (chats: AssistantChats) => Promise<void>): Promise<void> {
  try {
    const { AssistantChats } = await import("#lib/storage/assistant-chats.ts");
    await remove(new AssistantChats());
  } catch {
    // Without storage no chat was kept, and signing out goes on either way.
  }
}

export const forgetAssistantChats =
  __APP_MODE__ === "server"
    ? {
        /** To be called when the person signs out here, and not when a session only ended. */
        ofAccount: (accountId: string) => removeChats((chats) => chats.removeOfAccount(accountId)),
        /** To be called when the diagram is gone for this person, who may be one of several here. */
        ofPersonAndDiagram: (accountId: string, diagramId: string) =>
          removeChats((chats) => chats.remove({ accountId, diagramId })),
        ofDiagram: (diagramId: string) => removeChats((chats) => chats.removeOfDiagram(diagramId)),
      }
    : undefined;
