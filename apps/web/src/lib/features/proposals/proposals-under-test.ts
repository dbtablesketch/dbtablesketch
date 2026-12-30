// What the tests of the panel's state share: a pretend server that keeps proposals and decides as the
// real one does, asked by two people.
import type { StepNote } from "#lib/features/diagrams/step-notes.ts";
import {
  ProposalClosedError,
  type ProposalPatch,
  type ProposalRequests,
} from "#lib/server-api/proposals-client.ts";
import { AuthRequestError, unreachableCode } from "#lib/server-api/server-api-request.ts";

import type { ApplyingEditor } from "./apply-proposal.ts";
import type { Proposal, ProposalParticipant, ProposalState } from "./proposal.ts";
import { proposalStateAt } from "./proposal-expiry.ts";

export const shibbir: ProposalParticipant = { id: "shibbir", name: "Shibbir" };
export const raihan: ProposalParticipant = { id: "raihan", name: "Raihan" };

/** When the tests are, with a clock that they set forward. */
export const startTime = new Date("2026-12-30T12:00:00Z");
const day = 24 * 60 * 60 * 1000;
export const timeAfter = (milliseconds: number): string =>
  new Date(startTime.getTime() + milliseconds).toISOString();

const pageLength = 50;
const patch: ProposalPatch = {
  ops: [],
  first_changes: {
    added: [],
    changed: [],
    removed: [],
    schemas: { added: [], changed: [], removed: [] },
  },
};

export const noConnection = () =>
  new AuthRequestError({ code: unreachableCode, message: "No connection.", status: 0 });

const notFound = () =>
  new AuthRequestError({ code: "not_found", message: "Not found.", status: 404 });

export class PretendServer {
  /** The oldest first; the ids are in their order. */
  proposals: Proposal[] = [];
  #sentCount = 0;

  send(changes: Partial<Proposal> = {}): string {
    this.#sentCount += 1;
    const number = String(this.#sentCount).padStart(4, "0");
    this.proposals.push({
      id: `proposal-${number}`,
      title: `Change ${number}`,
      message: null,
      state: "open",
      sentBy: raihan,
      sentThrough: "api",
      createdAt: timeAfter(0),
      expiresAt: timeAfter(30 * day),
      closedAt: null,
      closedBy: null,
      declineReason: null,
      appliedVersionId: null,
      ...changes,
    });
    return `proposal-${number}`;
  }

  /** The proposal as it is stored. */
  find(proposalId: string): Proposal {
    const proposal = this.proposals.find(({ id }) => id === proposalId);
    if (proposal === undefined) {
      throw notFound();
    }
    return proposal;
  }

  requestsOf(person: ProposalParticipant): ProposalRequests {
    const close = (
      proposalId: string,
      state: Exclude<ProposalState, "open">,
      declineReason: string | null,
    ): Proposal => {
      const proposal = this.#seen(this.find(proposalId));
      if (proposal.state !== "open") {
        const { state: closedState, closedAt, closedBy } = proposal;
        const refusal = new AuthRequestError({
          code: "proposal_closed",
          message: "This proposal is not open any more.",
          status: 409,
        });
        throw new ProposalClosedError(refusal, { state: closedState, closedAt, closedBy });
      }
      const appliedVersionId = state === "applied" ? "before" : null;
      const closing = {
        state,
        closedAt: timeAfter(0),
        closedBy: person,
        declineReason,
        appliedVersionId,
      };
      return this.#change({ ...proposal, ...closing });
    };
    return {
      listProposals: async (listName, after) => {
        const seen = this.proposals.map((proposal) => this.#seen(proposal)).toReversed();
        const listed = seen.filter(({ state }) => (state === "open") === (listName === "open"));
        const rest = listed.filter(({ id }) => after === null || id < after);
        const proposals = rest.slice(0, pageLength);
        return {
          proposals,
          nextAfter: rest.length > pageLength ? (proposals.at(-1)?.id ?? null) : null,
          openCount: seen.filter(({ state }) => state === "open").length,
        };
      },
      readProposal: async (proposalId) => ({
        proposal: this.#seen(this.find(proposalId)),
        patch,
      }),
      declineProposal: async (proposalId, reason) => close(proposalId, "declined", reason),
      reopenProposal: async (proposalId) =>
        this.#change({
          ...this.find(proposalId),
          state: "open",
          expiresAt: new Date(Date.now() + 30 * day).toISOString(),
          closedAt: null,
          closedBy: null,
          declineReason: null,
          appliedVersionId: null,
        }),
      deleteProposal: async (proposalId) => {
        this.find(proposalId);
        this.proposals = this.proposals.filter(({ id }) => id !== proposalId);
      },
      applyProposal: async (proposalId) => {
        close(proposalId, "applied", null);
        return { revision: 2, versionId: "before" };
      },
    };
  }

  #seen(proposal: Proposal): Proposal {
    return { ...proposal, state: proposalStateAt(proposal, new Date()) };
  }

  #change(changed: Proposal): Proposal {
    this.proposals = this.proposals.map((kept) => (kept.id === changed.id ? changed : kept));
    return changed;
  }
}

/** The editor's part of applying: a change comes when the test says so. */
export class PretendEditor implements ApplyingEditor {
  isStored = true;
  /** Whether there is a live connection. */
  isConnected = true;
  /** Whether a change is here as soon as it is expected, for tests that are not about its way. */
  comesAtOnce = false;
  isUnsaved = false;
  /** Why it is not saved, for a save that fails. */
  saveProblem: string | null = null;
  isLoadable = true;
  /** What it was asked for without a live connection, in order. */
  readonly calls: ("save" | "loadAgain")[] = [];
  /** The expected changes, by the ids of their batches. */
  readonly expected = new Map<string, { label: string; onCome: (undoStep: number) => void }>();
  readonly steps: { undoStep: number; label: string; note: StepNote }[] = [];

  isLive = () => this.isConnected;
  hasUnsavedChanges = () => this.isUnsaved;

  save = async () => {
    this.calls.push("save");
    if (this.saveProblem === null) {
      this.isUnsaved = false;
    }
    return this.saveProblem;
  };

  loadAgain = async () => {
    this.calls.push("loadAgain");
    return this.isLoadable;
  };

  whenStored = async () => this.isStored;

  expectOwn = async (batchId: string, label: string, onCome: (undoStep: number) => void) => {
    if (this.isConnected) {
      this.expected.set(batchId, { label, onCome });
    }
    if (this.comesAtOnce) {
      this.bring(batchId, 1);
    }
    return this.isConnected;
  };

  expectNoLonger = async (batchId: string) => {
    this.expected.delete(batchId);
  };

  noteStep = (undoStep: number, label: string, note: StepNote) => {
    this.steps.push({ undoStep, label, note });
  };

  /** The change comes in over the live connection. */
  bring(batchId: string, undoStep: number): void {
    this.expected.get(batchId)?.onCome(undoStep);
    this.expected.delete(batchId);
  }
}

/** Makes the next call of a request wait until `letGo` is called; the server answers it right away. */
export function holdBack<Name extends keyof ProposalRequests>(
  requests: ProposalRequests,
  name: Name,
): { letGo: () => void } {
  const original = requests[name] as (...sent: unknown[]) => Promise<unknown>;
  let letGo = () => {};
  const released = new Promise<void>((resolve) => (letGo = resolve));
  let isHeld = false;
  const waiting = async (...sent: unknown[]) => {
    const answer = original(...sent);
    if (!isHeld) {
      isHeld = true;
      // Whoever waits for it hears of a failure too, only later.
      answer.catch(() => {});
      await released;
    }
    return answer;
  };
  requests[name] = waiting as ProposalRequests[Name];
  return { letGo };
}
