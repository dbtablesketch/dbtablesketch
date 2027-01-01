// What the assistant's panel shows (AI-01, AI-07): a chat as the panel reads it, whoever keeps it. The
// design preview has made-up ones (`fake-chats.ts`).
import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";
import type { ChangeEffects } from "#lib/features/change-review/change-effects.ts";
import type {
  ReviewedChanges,
  ReviewedPatch,
} from "#lib/features/change-review/reviewed-changes.ts";
import type { AnswerLayout } from "#lib/server-api/assistant-client.ts";

/** Where questions go now, as the admin or the person set it. The app names no provider or model by itself. */
export type AssistantProvider = {
  host: string;
  model: string;
  /** Whose key asks it (AI-13.4); left out where there is only the instance's, since nobody may use their own. */
  keyOwner?: "own" | "instance";
};

export type ChangedKind =
  "schema" | "table" | "column" | "index" | "check" | "relationship" | "enum" | "group" | "note";

/** What an answer would change, counted by the core and never taken from the model's words (AI-07.1). */
export type SuggestionCounts = {
  changes: readonly { kind: ChangedKind; mark: ChangeMark; count: number }[];
  layoutChangeCount: number;
};

export type AssistantSuggestion = {
  /** Null while the changes never fitted the diagram, so nobody could count them. */
  counts: SuggestionCounts | null;
  /** What gets lost, and the issues that come and go; left out while the counts are null. */
  effects?: ChangeEffects;
  /** Why the changes do not fit the diagram as it is now, null when they do (AI-07.3). */
  problem: string | null;
  /** Why the changes cannot be viewed now, null when they can. */
  viewProblem: string | null;
  state: "open" | "applied" | "undone";
  /** Why Undo all cannot take the applied changes back, null when it can (AI-07.4). */
  undoProblem: string | null;
};

export type PersonMessage = {
  id: string;
  author: "person";
  text: string;
  /** The tables it was about when it was written, for one that says so (AI-02.3); else what is selected. */
  aboutTableIds?: readonly string[];
  /** Whether it asks for a review (AI-04.1). */
  isReview?: boolean;
};

/** A whole message of a quick action. */
export type QuickMessage = Required<Omit<PersonMessage, "id" | "author">>;

/** What a review found (AI-04.2), as its card shows it. What its change does is asked of the core. */
export type AssistantFinding = {
  title: string;
  reason: string;
  /** The tables it is about, which the diagram had at the answer. */
  tableIds: readonly string[];
  /** Names the assistant gave that no table has. */
  unknownTables: readonly string[];
  /** Whether it has a change that ran on the diagram of the question. */
  hasChange: boolean;
  /** Why the change it was given cannot be applied, null when there is no such reason (AI-04.3). */
  changeProblem: string | null;
  /** Whether the person took the card and its badge away (AI-04.6). */
  isDismissed: boolean;
};

/** A finding by its answer and its place in it. An answer only gets more of them, at the end. */
export type FindingPlace = { answerId: string; position: number };

/** What the change of a finding does to the diagram as it is now: as its card lists it, and to apply. */
export type ListedChanges = { reviewed: ReviewedPatch; changes: ReviewedChanges };

/** What the core says of a finding's change on the diagram as it is now (AI-04.5). */
export type FindingCheck =
  /** It can be applied. `listed` is there for an open card only. */
  | { state: "open"; listed: ListedChanges | null }
  /** The diagram has it already. */
  | { state: "done" }
  | { state: "unfit"; problem: string };

export type AssistantAnswer = {
  id: string;
  author: "assistant";
  text: string;
  status: "writing" | "finished" | "stopped" | "cut_off" | "failed";
  /** The tables of all parts so far, while more parts come (AI-03.4). */
  addedTableCount: number;
  /** Null for an answer in words, and while it is written. */
  suggestion: AssistantSuggestion | null;
  /** Why each part that is not offered did not fit the diagram (AI-03.3). */
  leftOutReasons: readonly string[];
  /** Left out for an answer without any. */
  findings?: AssistantFinding[];
  /** What it offers to arrange (AI-06.7); left out for an answer that offers nothing of it. */
  layout?: AnswerLayout;
};

/** The tables, and the groups for their tables, that are arranged together; or the whole diagram. */
export type ArrangedObjects = "all" | { ids: string[] };

/** What came of a click on Arrange tables. `nothing_moves`: all of them are locked. */
export type ArrangeOutcome = "arranged" | "nothing_moves" | "failed";

export type ChatMessage = PersonMessage | AssistantAnswer;

export interface AssistantChat {
  readonly provider: AssistantProvider;
  readonly messages: readonly ChatMessage[];
  /** What is typed in the field. A message that failed is back in it (AI-11.4). */
  draft: string;
  /** Whether the person agreed to where questions go (AI-01.6). */
  readonly consent: "given" | "needed" | "provider_changed";
  /** What went wrong with the last message, and who can help (AI-11.3). */
  readonly problem: string | null;
  /** The messages left today; null when there is no limit (AI-11.6). */
  readonly messagesLeft: number | null;
  /** When messages can be sent again, once none is left. */
  readonly limitEndsAt: Date | null;
  /** Why nothing can be asked here, such as a diagram that is not saved yet (AI-01.5). */
  readonly closedReason: string | null;
  /** How many of the oldest messages the assistant does not get any more (AI-09.4). */
  readonly unseenMessageCount: number;
  /** Whether the browser cannot store the chat, which is gone once the tab is closed (AI-09.5). */
  readonly isNotKept: boolean;
  giveConsent(): void;
  /** Sends the draft, or starts a new chat when it is `/new`. */
  send(): void;
  /** Sends the message of a quick action, and leaves the draft as it is (AI-02.3). */
  sendQuickMessage(message: QuickMessage): void;
  /** Puts it into the field to send later, unless something is typed there. */
  prepareQuickMessage(message: QuickMessage): void;
  /** Empties the chat and deletes what is stored of it (AI-09.3). An answer that runs ends. */
  startNewChat(): void;
  stop(): void;
  /** Asks for the rest of an answer that was cut off (AI-03.5). */
  continueAnswer(): void;
  /**
   * Replaces the last answer by a new one to the same message, on the diagram as it is now; not while
   * its changes are applied (AI-07.6).
   */
  askAgain(): void;
  /** Opens the review of the changes, and is done once that is closed. */
  viewChanges(answerId: string): void | Promise<void>;
  /** Takes the applied changes back, all of them or none, and is done once that is known (AI-07.4). */
  undoChanges(answerId: string): void | Promise<void>;
  /** What is known of a finding's change; null while that is not known, or for one without a change. */
  findingCheckOf(place: FindingPlace): FindingCheck | null;
  /** Checks the findings now and after every change of the diagram, until the given function is called. */
  followFindings(): () => void;
  /** Lists what the change of a finding does (AI-04.2), until the given function is called. */
  listFindingChanges(place: FindingPlace): () => void;
  /** Applies what the open card lists, or nothing. Gives why nothing was applied, else null (AI-04.4). */
  applyFinding(place: FindingPlace): Promise<string | null>;
  /**
   * Opens one review of the changes of several findings, and is done once that is closed. Gives why
   * there was none, such as two that do not go together, else null (AI-04.4).
   */
  reviewFindings(answerId: string, positions: readonly number[]): Promise<string | null>;
  /** Takes a finding's card and its badge away, in this chat (AI-04.6). */
  dismissFinding(place: FindingPlace): void;
  /** Brings back every finding of the answer that was dismissed. */
  showDismissedFindings(answerId: string): void;
  /** Arranges them as Reset all positions does, as one undo step, while all others stay (AI-06.7). */
  arrangeTables(objects: ArrangedObjects): Promise<ArrangeOutcome>;
}

/** Whether a draft is the command that starts a new chat, which is never sent (AI-09.3). */
export function isNewChatCommand(draft: string): boolean {
  return draft.trim().toLowerCase() === "/new";
}

/** The answer that is being written, null when there is none. */
export function writtenAnswer(messages: readonly ChatMessage[]): AssistantAnswer | null {
  const lastMessage = messages.at(-1);
  return lastMessage?.author === "assistant" && lastMessage.status === "writing"
    ? lastMessage
    : null;
}
