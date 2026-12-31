// The words of the pages about API tokens (AP-01.8), apart from `en.ts` since only the server build says
// them. They name only what a token can do today.
import type { ApiTokenLifetimeInDays, ApiTokenScope } from "#lib/server-api/api-tokens-client.ts";

export const apiTokenMessages = {
  heading: "API tokens",
  description:
    "With a token, a program of yours can list the diagrams of one place and read each of them whole: its tables, columns and relationships, with their comments, notes and sample rows. It acts as you and never opens more than you can open yourself.",
  /** The addresses are paths of this server. */
  howToUse:
    "The API is at /v1 on this server. What a program can ask for is described at /v1/openapi.json.",
  apiClosed: "The admin of this instance has turned the API off.",
  apiClosedHint: "Your tokens are kept and work again once it is on.",

  loading: "Loading...",
  loadFailed: "Could not load your tokens.",
  tryAgain: "Try again",
  noTokens: "You have no tokens yet. Make one for each program, so you can end it on its own.",

  personal: "Personal",
  unknownTeam: "A team",
  scopeNames: {
    read: "Read",
    read_write: "Read and write",
  } satisfies Record<ApiTokenScope, string>,
  scopeHints: {
    read: "List the diagrams of the place and read each of them whole, sample rows too.",
    read_write:
      "What Read does, make new diagrams in the place, and propose changes to those that are there, which a person applies or declines.",
  } satisfies Record<ApiTokenScope, string>,
  lifetimeNames: {
    30: "30 days",
    90: "90 days",
    365: "1 year",
    730: "2 years",
  } satisfies Record<ApiTokenLifetimeInDays, string>,
  endsIn: (lastCharacters: string) => `Ends in ${lastCharacters}`,
  expired: "Expired",
  expires: (date: string) => `Expires ${date}`,
  expiredOn: (date: string) => `Expired ${date}`,
  lastUsed: (time: string) => `Last used ${time}`,
  neverUsed: "Never used",

  newToken: "New token",
  newTokenDescription: "For one program and one place.",
  nameLabel: "Name",
  nameHint: "What the token is for, such as the name of the program.",
  placeLabel: "Place",
  placeHint: "The program finds only the diagrams that are there.",
  scopeLabel: "What it may do",
  lifetimeLabel: "Works for",
  passwordLabel: "Your password",
  teamGone: "You are not in this team any more. Choose another place.",
  draftKept: "What you typed is still here. Make the token now.",
  cancel: "Cancel",
  makeToken: "Make token",
  makingToken: "Making token...",

  tokenMade: "Your new token",
  shownOnce:
    "Copy it now and keep it where only the program can read it. It is not shown again: if you lose it, revoke it and make a new one.",
  tokenLabel: "Token",
  headerHint:
    "The program sends it with each request, in the header Authorization: Bearer <token>.",
  copy: "Copy",
  copied: "Token copied.",
  notCopied: "Your browser did not allow copying. The token is selected, so copy it yourself.",
  done: "Done",

  revoke: "Revoke",
  revokeNamed: (tokenName: string) => `Revoke ${tokenName}`,
  revokeTitle: (tokenName: string) => `Revoke ${tokenName}?`,
  revokeDescription: (lastCharacters: string) =>
    `Every program that uses the token ending in ${lastCharacters} stops working at once. A revoked token cannot be brought back.`,
  revokeExpiredDescription: (lastCharacters: string) =>
    `The token ending in ${lastCharacters} has expired and opens nothing any more. Revoking it takes it off the list.`,
  revoking: "Revoking...",
  revoked: (tokenName: string) => `${tokenName} is revoked.`,

  /** The tokens of a team, for its owners and admins (AP-01.7). */
  team: {
    description:
      "With each of these tokens, a program can list this team's diagrams and read each of them whole, sample rows too. It acts as the person who made it and never opens more than they can open.",
    howToMake: "Everybody in the team can make a token for it, at API tokens in their settings.",
    loadFailed: "Could not load the team's tokens.",
    noTokens: "Nobody has a token for this team.",
    you: (personName: string) => `${personName} (you)`,
    revokeNamed: (tokenName: string, personName: string) => `Revoke ${tokenName} of ${personName}`,
    revokeDescription: (personName: string, lastCharacters: string) =>
      `This token of ${personName} ends in ${lastCharacters}. Every program that uses it stops working at once. A revoked token cannot be brought back.`,
    revokeExpiredDescription: (personName: string, lastCharacters: string) =>
      `This token of ${personName} ends in ${lastCharacters}. It has expired and opens nothing any more. Revoking it takes it off the list.`,
  },
};
