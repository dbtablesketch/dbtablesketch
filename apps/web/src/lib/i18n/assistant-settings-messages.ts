// The words of the Assistant section in the instance settings (AI-01, AI-11), apart from `en.ts` since
// only that section and the audit log say them.
import type { ProviderKind } from "#lib/server-api/assistant-settings-client.ts";

export const assistantSettingsMessages = {
  heading: "Assistant",
  /** Its beginning is what scripts/design-preview-flag.ts looks for in a build, so it stands nowhere else. */
  description:
    "The AI provider that answers questions about a diagram and suggests changes, with your key and at your cost. Each message sends it the messages of the chat and the diagram: its name, description and database, its tables, relationships, enums, groups and notes with their comments, and which tables are selected. A review also sends the issues of the diagram and how its names are written. Continuing an answer that was cut off also sends the changes suggested so far.",
  loadFailed: "Could not load the assistant's settings.",
  enabledLabel: "Turn the assistant on",
  enabledHint: "Send a test request first: it works while the assistant is still off.",
  setByEnvironment: "Set by the environment.",
  kindLabel: "Kind of provider",
  kindNames: {
    openai_compatible: "OpenAI-compatible (Chat Completions)",
    anthropic: "Anthropic (Messages API)",
  } satisfies Record<ProviderKind, string>,
  kindHint: "Most providers and local servers are OpenAI-compatible.",
  addressLabel: "Address",
  addressHints: {
    openai_compatible:
      "Usually ends in /v1, like https://api.openai.com/v1 or http://localhost:11434/v1.",
    anthropic: "Ends in /v1: https://api.anthropic.com/v1.",
  } satisfies Record<ProviderKind, string>,
  modelLabel: "Model",
  modelHint: "The name the provider gives it.",
  keyLabel: "Key",
  keyHint: "Empty for a server that asks for none.",
  keySaved: "A key is saved. Leave this empty to keep it.",
  keyAgain: "Enter the key again: the saved one is used only for the provider it was entered for.",
  forgetKeyLabel: "Forget the saved key",
  forgetKeyHint: "For a provider that asks for none.",
  unencryptedKey:
    "This address begins with http, so the key and the diagrams travel unencrypted. Use https unless the provider runs on this machine or in a network you trust.",
  maxAnswerTokensLabel: "Longest answer in tokens",
  maxAnswerTokensHint: "From 1,000 to 128,000. A model may allow less.",
  maxAnswerTokensInvalid: "Enter a whole number from 1,000 to 128,000.",
  messagesPerDayLabel: "Messages a day for each person",
  messagesPerDayHint: "From 1 to 10,000. Empty for no limit.",
  messagesPerDayInvalid: "Enter a whole number from 1 to 10,000, or nothing for no limit.",
  reasoningEffortLabel: "Reasoning effort",
  reasoningEffortHint: "A word the model knows, like low or high. Empty to send none.",
  /** What keeps an assistant that is on from working, by the server's code. */
  problems: {
    address_required: "The assistant is on, but it has no address, so nobody can use it.",
    model_required: "The assistant is on, but it has no model, so nobody can use it.",
    key_required:
      "The assistant is on, but the key must be entered again, so nobody can use it until then.",
  } as Record<string, string>,
  otherProblem: "The assistant is on, but these settings do not work, so nobody can use it.",
  save: "Save assistant settings",
  saving: "Saving...",
  saved: "Assistant settings saved.",
  lastFailureHeading: "Last failed question",
  /** What went wrong with the last question, by the server's code. */
  failures: {
    assistant_key_refused: "The provider refused the key.",
    assistant_out_of_credit: "The account at the provider is out of credit or at its limit.",
    assistant_busy: "The provider was busy or had an error of its own.",
    assistant_model_missing: "The provider has no such model, or nothing at this address.",
    assistant_request_refused: "The provider did not take the request.",
    assistant_declined: "The model declined to answer.",
    assistant_timeout: "The answer took too long.",
    assistant_unreachable: "There was no connection to the provider, or it broke.",
  } as Record<string, string>,
  otherFailure: "The question failed.",
  failureStatusAndCode: (status: number | null, code: string) =>
    status === null ? `Code ${code}, without a status.` : `Status ${status}, code ${code}.`,
  recentUsageHeading: "Last 30 days",
  recentUsageHint: "Of everybody together. Tokens are counted as far as the provider tells them.",
  recentUsageLabels: {
    messages: "Messages",
    inputTokens: "Tokens read by the model",
    outputTokens: "Tokens written by the model",
  },
  usageCount: (count: number) => count.toLocaleString("en"),
  sendTest: "Send a test request",
  sendingTest: "Testing...",
  testHint:
    "One request as long as a real one, about 30,000 tokens, with the saved settings. It takes two minutes at most.",
  testNeedsSave: "Save your changes first: the test uses the saved settings.",
  testNeedsProvider: "Set an address and a model and save first.",
  testNeedsKey: "Enter the key again and save first.",
  testPassed: (model: string) =>
    `${model} read the whole request and called the tool. The assistant can use it.`,
  /** Where the test stopped, by the server's name of the step. */
  failedSteps: {
    connect: "The test failed at the connection.",
    tls: "The test failed at securing the connection.",
    sign_in: "The test failed at signing in.",
    model: "The test failed at the model.",
    tools: "The test failed at calling a tool.",
    context: "The test failed at the length of the request.",
  } as Record<string, string>,
  providerStatus: (status: number) => `The provider answered with status ${status}.`,
  providerStatusAndCode: (status: number, code: string) =>
    `The provider answered with status ${status} and the code ${code}.`,
  providerCode: (code: string) => `The provider answered with the code ${code}.`,
  /** What the admin decides about people's own keys (AI-13.5). */
  ownKeys: {
    heading: "People's own keys",
    description:
      "Everybody here can enter a key that they pay for themselves, also while the assistant above is off. Their keys are never shown to you, and their messages do not count for the limits and numbers above.",
    loadFailed: "The settings for people's own keys could not be loaded.",
    allowedLabel: "People can use their own key",
    allowedHint:
      "Turned off, the keys that people saved are kept but not used. Each of them sees why and can delete theirs.",
    turnedOn: "People can use their own key now.",
    turnedOff: "People's own keys are not used any more.",
    addressesHeading: "More addresses to choose from",
    addressesHint:
      "People choose a public provider or one of these. They cannot enter an address themselves, since this server connects to it.",
    noAddresses: "None yet. People can choose the public providers.",
    addHeading: "Add an address",
    nameLabel: "Name",
    nameHint: "What people see in the list.",
    nameRequired: "Enter a name.",
    addressInvalid: "Enter an address that begins with https:// or http://.",
    unencrypted:
      "This address begins with http, so people's keys and diagrams travel unencrypted. Use https unless the provider runs on this machine or in a network you trust.",
    add: "Add address",
    added: (name: string) => `${name} is in the list.`,
    remove: "Remove",
    removeNamed: (name: string) => `Remove ${name}`,
    removed: (name: string) => `${name} is not in the list any more.`,
    removeTitle: (name: string) => `Remove ${name}?`,
    removeDescription: (peopleCount: number) =>
      peopleCount === 1
        ? "1 person has a key for it. The key is kept but not used any more, and they see why."
        : `${peopleCount} people have a key for it. Their keys are kept but not used any more, and they see why.`,
    removeConfirm: "Remove address",
    removing: "Removing...",
    cancel: "Cancel",
    busy: "Another change is being saved. Try again in a moment.",
  },
};
