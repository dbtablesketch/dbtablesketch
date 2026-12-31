// Made-up proposals that show every state of the panel, for the design preview (`?show=proposals` and the
// other names below).
import { previewPhotoOf } from "#lib/features/design-preview/preview-photos.ts";
import { attackTexts } from "#lib/features/discussions/message-text/attack-texts.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { Proposal, ProposalParticipant } from "./proposal.ts";
import { proposalStateAt } from "./proposal-expiry.ts";
import type { ProposalsEnd } from "./proposal-rights.ts";

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
/** How long a proposal stays open (PR-06.1). */
const proposalLifetime = 30 * day;

/** When a proposal expires that is sent or reopened now. */
export const expiryFromNow = (): string => new Date(Date.now() + proposalLifetime).toISOString();

export const isOpenNow = (proposal: Proposal): boolean =>
  proposalStateAt(proposal, new Date()) === "open";

export const shibbir: ProposalParticipant = {
  id: "shibbir",
  name: "Shibbir",
  photoAddress: previewPhotoOf("shibbir"),
};
const raihan: ProposalParticipant = { id: "raihan", name: "Raihan" };
const rezaul: ProposalParticipant = { id: "rezaul", name: "Rezaul" };
const minhaz: ProposalParticipant = { id: "minhaz", name: "Minhaz" };
const shakib: ProposalParticipant = { id: "shakib", name: "Shakib" };

export type FakeProposals = {
  /** The newest first, open and closed ones. */
  proposals: Proposal[];
  /** What the person who looks at them, Shibbir, may do. */
  level: AccessLevel;
  /** A list that is still being read, or that could not be read the first time. */
  reading?: "loading" | "failed";
  /** Whether the list that shows could not be read again. */
  isListOutdated?: boolean;
  end?: ProposalsEnd;
  /** Which one is open at first; one that is not there is gone. */
  openedId?: string;
  areDecisionsRefused?: boolean;
  /** Pretends that there is no live connection, so Apply asks first (PR-04.8). */
  withoutLive?: { hasUnsavedChanges: boolean };
};

type SentProposal = Pick<Proposal, "id" | "title"> &
  Partial<Omit<Proposal, "createdAt" | "expiresAt" | "closedAt">> & {
    /** How long ago each was. */
    sentAgo: number;
    closedAgo?: number;
  };

const timeBefore = (now: Date, milliseconds: number) =>
  new Date(now.getTime() - milliseconds).toISOString();

const sent = (now: Date, { sentAgo, closedAgo, ...told }: SentProposal): Proposal => ({
  message: null,
  state: "open",
  sentBy: raihan,
  sentThrough: "api",
  closedBy: null,
  declineReason: null,
  appliedVersionId: null,
  ...told,
  createdAt: timeBefore(now, sentAgo),
  expiresAt: timeBefore(now, sentAgo - proposalLifetime),
  closedAt: closedAgo === undefined ? null : timeBefore(now, closedAgo),
});

const everyState = (now: Date): Proposal[] => [
  sent(now, {
    id: "add-wishlists",
    title: "Add wishlists",
    message: `People ask for a place to keep products for later.

- wishlists belongs to one person
- wishlist_items has the products in it

The two unused tables go away.`,
    sentAgo: 5 * minute,
  }),
  sent(now, {
    id: "split-names",
    title: "Split the name of a user into first name and last name",
    sentBy: shibbir,
    sentThrough: "mcp",
    sentAgo: 2 * day,
  }),
  sent(now, {
    id: "index-reports",
    title: "Index the columns that the monthly reports read",
    message: "The report of last month took four minutes.",
    sentBy: null,
    sentThrough: "mcp",
    sentAgo: proposalLifetime - 12 * hour,
  }),
  sent(now, {
    id: "keep-prices",
    title: "Keep the price at the time of the order",
    message: "A price may change after somebody ordered.",
    state: "applied",
    sentBy: rezaul,
    sentAgo: 4 * day,
    closedAgo: 3 * day,
    closedBy: shibbir,
    // One that the preview starts with (`preview-version-pages.ts`), so its page is there.
    appliedVersionId: "first-draft",
  }),
  sent(now, {
    id: "drop-reviews",
    title: "Remove the reviews",
    state: "declined",
    sentBy: minhaz,
    sentThrough: "mcp",
    sentAgo: 6 * day,
    closedAgo: 5 * day,
    closedBy: raihan,
    declineReason: "We still show them on the product page.\nAsk again after the new page is out.",
  }),
  sent(now, {
    id: "rename-suppliers",
    title: "Rename suppliers to vendors",
    state: "declined",
    sentBy: raihan,
    sentAgo: 20 * day,
    closedAgo: 19 * day,
  }),
  sent(now, {
    id: "add-warehouses",
    title: "Add warehouses",
    state: "expired",
    sentBy: shakib,
    sentAgo: proposalLifetime + 8 * day,
  }),
];

const markdownText = "# Title\n\n**bold** and [a link](https://other.example/) and `code`\n\n- one";

/** What a program might send, and a person might write as a reason (PR-02.4). */
const attacks = (now: Date): Proposal[] =>
  [markdownText, ...attackTexts].flatMap((text, position) => {
    const person = { id: `attacker-${position}`, name: text };
    const texts = { title: text, message: text, sentBy: person, sentAgo: (position + 1) * minute };
    return [
      sent(now, { ...texts, id: `open-attack-${position}` }),
      sent(now, {
        ...texts,
        id: `declined-attack-${position}`,
        state: "declined",
        closedAgo: position * minute,
        closedBy: person,
        declineReason: text,
      }),
    ];
  });

const views: Record<string, (now: Date) => FakeProposals> = {
  proposals: (now) => ({ proposals: everyState(now), level: "admin" }),
  "proposals-can-comment": (now) => ({ proposals: everyState(now), level: "comment" }),
  "proposals-view-only": (now) => ({ proposals: everyState(now), level: "view" }),
  "proposals-empty": () => ({ proposals: [], level: "admin" }),
  "proposals-loading": (now) => ({
    proposals: everyState(now),
    level: "admin",
    reading: "loading",
  }),
  "proposals-failed": (now) => ({ proposals: everyState(now), level: "admin", reading: "failed" }),
  "proposals-outdated": (now) => ({
    proposals: everyState(now),
    level: "admin",
    isListOutdated: true,
  }),
  "proposals-ended": (now) => ({
    proposals: everyState(now),
    level: "view",
    end: "access_ended",
  }),
  "proposals-gone": (now) => ({
    proposals: everyState(now),
    level: "admin",
    openedId: "deleted-meanwhile",
  }),
  "proposals-refused": (now) => ({
    proposals: everyState(now),
    level: "admin",
    areDecisionsRefused: true,
  }),
  "proposals-without-live": (now) => ({
    proposals: everyState(now),
    level: "admin",
    withoutLive: { hasUnsavedChanges: false },
  }),
  "proposals-without-live-unsaved": (now) => ({
    proposals: everyState(now),
    level: "admin",
    withoutLive: { hasUnsavedChanges: true },
  }),
  "proposals-many": (now) => ({
    proposals: Array.from({ length: 70 }, (_, position) =>
      sent(now, {
        id: `many-${position}`,
        title: `Change number ${70 - position}`,
        sentAgo: (position + 1) * hour,
      }),
    ),
    level: "admin",
  }),
  "proposals-attacks": (now) => ({ proposals: attacks(now), level: "admin" }),
};

/** The proposals of a `?show=` value; those of `proposals` for a name that is not known. */
export function fakeProposals(viewName: string, now = new Date()): FakeProposals {
  const view = Object.hasOwn(views, viewName) ? views[viewName] : undefined;
  return (view ?? views.proposals!)(now);
}
