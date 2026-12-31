// The words of a person's own AI key in their settings (AI-13), apart from `en.ts` since only that
// section says them. What a test request and a failure say is the admin's section's, too
// (`assistant-settings-messages.ts`).
import type { RestReason } from "#lib/features/assistant-settings/own-key-state.svelte.ts";

export const ownAiKeyMessages = {
  heading: "Your own AI key",
  /** Its beginning is what scripts/design-preview-flag.ts looks for in a build, so it stands nowhere else. */
  description:
    "Ask the assistant with a key that you pay for yourself. Your questions are paid with it, at the provider you choose.",
  kept: "The key is kept encrypted on this server. No page shows it again, not to you and not to an admin.",
  sent: "Each question sends the chat and the schema of the diagram to that provider.",
  loadFailed: "Your AI key's settings could not be loaded.",
  providerLabel: "Provider",
  providerHint: "The list has the public providers and those the admin of this server added.",
  chooseProvider: "Choose a provider",
  providerRequired: "Choose a provider.",
  providerOption: (name: string, host: string) => `${name} (${host})`,
  /** For a provider whose address begins with http, which nobody but the admin is told. */
  unencrypted:
    "The connection to this provider is not encrypted, so your key and your diagrams can be read on their way there. Choose it only if the admin says that it is in a network you trust.",
  modelLabel: "Model",
  modelHint: "The name the provider gives it.",
  /** One for each public provider, by its id. */
  modelExamples: {
    openai: "The name the provider gives it, like gpt-6.2-sol.",
    anthropic: "The name the provider gives it, like claude-sonnet-5-6.",
  } as Record<string, string>,
  modelRequired: "Enter a model.",
  keyLabel: "Key",
  keyHint: "You get one in your account at the provider.",
  keyRequired: "Enter a key.",
  keyForOtherProvider: "Enter a key for this provider: the saved one is used only for the other.",
  keyIsSet: "A key is set.",
  replace: "Replace",
  keepKey: "Keep the saved key",
  delete: "Delete",
  usesInstanceLabel: "Use the server's AI in place of my key",
  usesInstanceHint: (host: string, model: string) =>
    `Your questions then go to ${model} at ${host}, which the admin chose. Your key stays saved.`,
  /** While the server has none, and the person chose it before (AI-13.4). */
  usesMissingInstanceHint:
    "The server has no AI now, so there is no assistant for you. Turn this off to ask with your key again.",
  /** Why a key that is set is not used. It is never deleted for it (AI-13.5). */
  rests: {
    own_keys_off:
      "Your key is not used: the admin of this server turned off people's own keys. It is still saved, and you can delete it.",
    address_gone:
      "Your key is not used: the admin of this server removed its provider from the list. It is still saved. Choose another provider and enter a key for it, or delete this one.",
    key_required:
      "Your key is not used: it has to be entered again, since something about its provider or this server changed.",
  } satisfies Record<RestReason, string>,
  save: "Save AI key",
  saving: "Saving...",
  saved: "Your AI key is saved.",
  savedForLater: "Saved. Your questions go to the server's AI.",
  deleted: "Your AI key is deleted.",
  deleteTitle: "Delete your AI key?",
  deleteDescription:
    "This server forgets it, together with the provider and the model. It stays valid at the provider until you revoke it there.",
  cancel: "Cancel",
  deleteConfirm: "Delete key",
  deleting: "Deleting...",
  testHint:
    "One request as long as a real one, about 30,000 tokens, paid with your key. It takes two minutes at most.",
  testNeedsKey: "Save a key first.",
  /** What to do about a failed test where the server would speak of the address, which only an admin has. */
  failedTest: (step: unknown, status: unknown): string | undefined => {
    if (step === "connect") {
      return "This server got no answer from the provider that it understands. Try again later. If that does not help, choose another provider, or tell the admin of this server.";
    }
    if (step === "tls") {
      return "There is no secure connection to the provider: its certificate is not trusted or is for another host. Choose another provider, or tell the admin of this server.";
    }
    return step === "model" && status === 404
      ? "The provider has no such model, or not for your key. Check the name of the model."
      : undefined;
  },
};
