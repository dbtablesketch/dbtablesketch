// Live editing (09-core-interface.md, Live editing; decision D26): the core's `live.*` requests and
// events, and the messages on a diagram's WebSocket, which the main thread carries between the core
// and the server. Written here and not generated, since most of them are the server's
// (`crates/dbtablesketch-server/src/features/live/messages.rs`). `fixtures/live-messages.json` has
// an example of each message, which a test here compares with these types and a test there with what
// the server reads and writes. Only a core with live editing has the requests.
import type { ErrorCode } from "./envelope";
import type { Exact } from "./exact";
import type { ChangesRevertOperation } from "./generated/ChangesRevertOperation";
import type { Operation } from "./generated/Operation";
import type { TextChange } from "./generated/TextChange";
import type { Id } from "./model";

/** What a person may do with a diagram; each level includes the ones before it. */
export type LiveAccess = "view" | "comment" | "edit" | "admin";

/** Every level, the lowest first. */
export const liveAccessLevels = ["view", "comment", "edit", "admin"] as const;

export const liveAccessListIsExact: Exact<(typeof liveAccessLevels)[number], LiveAccess> = true;

// From the editor.

/** Asks for the batches after `revision` and everything from then on. */
export type LiveJoinMessage = {
  type: "join";
  /** The revision `GET` answered, or the last one received. */
  revision: number;
  /** The version of the app in the browser, which has to be the server's. */
  app_version: string;
};

/** A change of operations, as the core makes it. */
export type LiveOperationsMessage = {
  type: "batch";
  /** A UUID v7, the same when the batch is sent again. */
  batch_id: Id;
  /** The last revision received when it was made. */
  base_revision: number;
  created_ids: Id[];
  operations: Operation[];
};

/** An own batch that the server had not confirmed when code was typed. */
export type LiveOwnWaiting = {
  batch_id: Id;
  /** How it changed the text; null when the diagram has none. */
  code_changes: TextChange[] | null;
};

/** An object that is new in typed code, by what the text calls it. */
export type LiveCreatedObject = { id: Id; kind: string; name: string };

/** A change of typed code, as the core makes it. */
export type LiveCodeMessage = {
  type: "batch";
  batch_id: Id;
  base_revision: number;
  code_changes: TextChange[];
  own_waiting: LiveOwnWaiting[];
  created_objects: LiveCreatedObject[];
  /** Only for an undo or a redo of typed code. */
  reverts?: ChangesRevertOperation;
};

/** A change for the server: the payload's `message` of the event `live.send`. */
export type LiveSentBatch = LiveOperationsMessage | LiveCodeMessage;

/** What somebody has in front of them: the canvas (also beside the code), the code alone, the docs, or
 * something else over the canvas, such as two versions side by side. */
export type LivePlace = "canvas" | "code" | "docs" | "other";

/** Where somebody is in the diagram and what they have selected. */
export type LivePosition = {
  /** The place on the canvas, or null when the pointer is elsewhere. */
  cursor: { x: number; y: number } | null;
  /** At most 1,000 ids. */
  selection: Id[];
  code_selection: { from: number; to: number } | null;
  /** The revision of the text that `code_selection` is placed in; null exactly when that is. */
  code_revision: number | null;
  /** The rectangle of the canvas on the screen. */
  view: { x: number; y: number; width: number; height: number } | null;
  place: LivePlace;
  /** Whether the person presents. */
  is_presenting: boolean;
  /** The `user_id` of whom they follow (RT-08), passed on as it is told. */
  following: Id | null;
};

/** Where the person is: at most 16 KiB, or the server closes the connection. */
export type LivePresenceMessage = { type: "presence" } & LivePosition;

/** One thing that somebody drew while presenting, in the diagram's places (RT-09). */
export type LiveDrawnStroke = {
  /** At most 36 bytes, its own for each connection. */
  id: string;
  tool: "pen" | "highlighter" | "arrow" | "box" | "text";
  color: LiveDrawingColor;
  /** How wide it is; the size of the letters of a text. */
  width: number;
  /** At least one. */
  points: { x: number; y: number }[];
  /** What a text says, and only a text. */
  text?: string;
};

export type LiveDrawingColor = "red" | "blue" | "green" | "amber" | "ink";

export type LiveLaserPlace = {
  x: number;
  y: number;
  color: LiveDrawingColor;
  size: "thin" | "medium" | "thick";
  /** When it was there, on the clock of the `at` of the message. */
  at: number;
};

/** Where the laser came by, and when. */
export type LiveLaserWayPlace = { x: number; y: number; at: number };

/** One step of what somebody draws. One about a stroke that is not there changes nothing. */
export type LiveDrawingStep =
  /**
   * A stroke that is new, or takes the place of the one with its id. It goes right under `before`, and
   * on top of all with null or when there is no such stroke.
   */
  | { kind: "put_stroke"; stroke: LiveDrawnStroke; before: string | null }
  /** The points behind those the stroke has. */
  | { kind: "add_points"; id: string; points: { x: number; y: number }[] }
  /** How far the stroke goes with all its points. */
  | { kind: "move_stroke"; id: string; x: number; y: number }
  | { kind: "remove_strokes"; ids: string[] }
  /** Where the laser is, and at most 31 places it came by since the last one told, the oldest first. */
  | { kind: "laser"; laser: LiveLaserPlace | null; way?: LiveLaserWayPlace[] };

/** The toggle: on begins with nothing, also when it was on, and off takes everything away. */
export type LiveSharingStep = { kind: "sharing"; is_on: boolean };

/**
 * What the person draws, at most 64 KiB and 10 times a second. The server takes it only while the last
 * `presence` said that they present, and after a `sharing` that is on.
 */
export type LiveDrawingMessage = {
  type: "drawing";
  /**
   * When it was sent, in milliseconds on a clock of the editor's own that began with its sharing, never
   * below 0. The others play what comes by it (RT-09.9).
   */
  at: number;
  steps: (LiveDrawingStep | LiveSharingStep)[];
};

export type LiveEditorMessage =
  LiveJoinMessage | LiveSentBatch | LivePresenceMessage | LiveDrawingMessage;

// From the server.

/** Somebody who has the diagram open. Somebody with two tabs is there twice. */
export type LivePresentPerson = {
  connection_id: Id;
  user_id: Id;
  /** Their name, never their email; empty when they gave none. */
  name: string;
  /** The id of their photo, null without one. */
  avatar_id: string | null;
  access: LiveAccess;
  /** Whether they are neither the diagram's owner nor in its team. */
  is_guest: boolean;
} & LivePosition;

/** The editor has joined; the batches it misses follow. */
export type LiveJoinedMessage = {
  type: "joined";
  revision: number;
  access: LiveAccess;
  connection_id: Id;
  /** The person whose connection it is. */
  user_id: Id;
  /** Everybody who is here, in the order of joining, this connection last. */
  people: LivePresentPerson[];
  /** How much has happened in the diagram's discussions. A `discussion` up to it is no news. */
  discussion_count: number;
};

/** The diagram has to be loaded again before joining. */
export type LiveReloadNeededMessage = {
  type: "reload_needed";
  /** The server's version, when the app in the browser has another one: the page is loaded again. */
  app_version?: string;
};

/** A value of somebody else's, set at the same moment, that a batch took the place of. */
export type LiveReplacedValue = {
  /** Who had set it; null once their account is deleted. */
  user_id: Id | null;
  id: Id;
  /** The field, or null for an object they had added. */
  field: string | null;
  /** The row and the column, when the field is `cell`. */
  row?: number;
  column_id?: Id;
};

/** What every confirmed change has, whatever it is made of. */
type LiveConfirmedBatch = {
  type: "batch";
  revision: number;
  batch_id: Id;
  /** The connection that sent it; null for a whole document saved without one. */
  connection_id: Id | null;
  /** Who made it; null once their account is deleted. */
  user_id: Id | null;
  /** Their name now, never their email; empty when they gave none, null as `user_id`. */
  user_name: string | null;
  /** The edits that make the text follow; null when the diagram has no text. */
  code_changes: TextChange[] | null;
  /** Whether the whole text was written again, without its comments (CM-03.7). */
  is_code_written_again: boolean;
  created_ids: Id[];
  updated_at: string;
  replaced: LiveReplacedValue[];
};

/** A change that everybody who has joined is told; for its sender it is the confirmation. */
export type LiveBatchMessage = LiveConfirmedBatch &
  (
    | { operations: Operation[]; schema_change?: never }
    /** What typed code changed. Only the core reads it. */
    | { schema_change: Record<string, unknown>; operations?: never }
  );

/** Why a batch was refused: a code of the core's, or one of the server's. */
export type LiveRefusalCode =
  ErrorCode | "forbidden" | "code_conflict" | "diagram_too_large" | "diagram_locked";

/** A change that was not taken. Only its sender is told. */
export type LiveRefusedMessage = {
  type: "refused";
  batch_id: Id;
  code: LiveRefusalCode;
  /** One sentence for people. */
  message: string;
  /** With `user_id` when somebody else's change is the reason. */
  details?: Record<string, unknown>;
};

/** The person's level is another one now. */
export type LiveAccessMessage = { type: "access"; access: LiveAccess };

/**
 * What is new of the others who are here, at most 20 times a second. `left` goes first: a connection
 * in both has joined again.
 */
export type LivePeopleMessage = {
  type: "presence";
  /** Those who came or changed, each whole, in the order of joining. */
  people: LivePresentPerson[];
  /** The ids of the connections that are gone. */
  left: Id[];
};

/** What is new of one connection's drawings: empty steps when somebody only began to share. */
export type LiveDrawingNews = {
  connection_id: Id;
  /** The `at` of the last message that is in it, on the clock of that connection's editor. */
  at: number;
  steps: LiveDrawingStep[];
};

/**
 * What is new of the drawings of the others, at most 20 times a second and only while the person
 * presents. `left` goes first: a connection in both has begun to share anew.
 */
export type LiveDrawingsMessage = {
  type: "drawings";
  /** The first one since the person began to present: whatever came before it is void. */
  is_first: boolean;
  people: LiveDrawingNews[];
  /** The ids of the connections that share nothing any more. */
  left: Id[];
};

/** Something the person drew that is not shared (RT-09.7). What was shared before stays. */
export type LiveDrawingRefusedMessage = {
  type: "drawing_refused";
  code:
    | "too_many_strokes"
    | "stroke_too_long"
    | "text_too_long"
    | "too_much_drawn"
    | "message_too_long"
    | "too_many_messages";
  /** The strokes a step was refused for; empty when nothing of the message was taken. */
  stroke_ids: string[];
};

/** Somebody in a discussion; null in their place when the account was deleted. */
export type LiveDiscussionParticipant = {
  id: Id;
  name: string;
  /** The id of their photo, null without one. */
  avatar_id: string | null;
};

/** A message of a discussion, as the REST answers have it. */
export type LiveDiscussionMessageBody = {
  id: Id;
  number: number;
  author: LiveDiscussionParticipant | null;
  /** Null for a deleted first message. */
  text: string | null;
  created_at: string;
  edited_at: string | null;
  /** The people whose ids stand in the text as `@{<id>}`, `@{deleted}` for a deleted account. */
  mentions: LiveDiscussionParticipant[];
};

/** A discussion without its messages, as the REST answers have it. */
export type LiveDiscussionThreadBody = {
  id: Id;
  anchor: { kind: "table" | "group" | "note"; id: Id } | { kind: "diagram" };
  last_anchor_name: string | null;
  /**
   * Where the pin of a canvas thread is: from the top left corner of its table or group, or on the
   * canvas when it is about the whole diagram. Null for a discussion.
   */
  pin: { x: number; y: number } | null;
  /** Where on the canvas that pin was when its object was last deleted, null for never. */
  last_spot: { x: number; y: number } | null;
  status: "open" | "resolved";
  started_by: LiveDiscussionParticipant | null;
  started_at: string;
  resolved_by: LiveDiscussionParticipant | null;
  resolved_at: string | null;
};

/** What happened in a discussion (RT-03). */
export type LiveDiscussionChange =
  | {
      kind: "thread_started";
      thread: LiveDiscussionThreadBody & { messages: LiveDiscussionMessageBody[] };
    }
  /** An answer, which also opens a resolved discussion again. */
  | { kind: "message_added"; message: LiveDiscussionMessageBody }
  | { kind: "message_changed"; message: LiveDiscussionMessageBody }
  /** `message` is the first one without its text, which stays while it has answers; else null. */
  | { kind: "message_deleted"; message_id: Id; message: LiveDiscussionMessageBody | null }
  | { kind: "status_changed"; thread: LiveDiscussionThreadBody }
  | { kind: "anchor_changed"; thread: LiveDiscussionThreadBody }
  /** By itself, or with its last message. */
  | { kind: "thread_deleted" };

/** One stored write in a discussion, told to everybody who has joined, its sender too. */
export type LiveDiscussionMessage = {
  type: "discussion";
  /** When it is not the next one, something was missed: the discussions are read again. */
  discussion_count: number;
  thread_id: Id;
  /** Who did it, and their name. */
  user_id: Id;
  user_name: string;
} & LiveDiscussionChange;

/** Something happened that only another server knows: the discussions are read again. */
export type LiveDiscussionCountMessage = { type: "discussion_count"; discussion_count: number };

/** What the person has read, in this tab or another one. Nobody else is told. */
export type LiveDiscussionReadMessage =
  | { type: "discussion_read"; thread_id: Id; last_read_number: number }
  /** After Mark all as read: the numbers are read again. */
  | { type: "discussion_read"; thread_id: null; last_read_number: null };

/** One stored write of a proposal, told to everybody who has joined. It is not kept for later. */
export type LiveProposalMessage = {
  type: "proposal";
  proposal_id: Id;
  change: "sent" | "applied" | "declined" | "reopened" | "deleted";
  /** The name of who did it. */
  user_name: string;
  /** How many proposals of the diagram are open now. */
  open_count: number;
};

export type LiveServerMessage =
  | LiveJoinedMessage
  | LiveReloadNeededMessage
  | LiveBatchMessage
  | LiveRefusedMessage
  | LiveAccessMessage
  | LivePeopleMessage
  | LiveDrawingsMessage
  | LiveDrawingRefusedMessage
  | LiveDiscussionMessage
  | LiveDiscussionCountMessage
  | LiveDiscussionReadMessage
  | LiveProposalMessage;

// Between the UI and the core.

/** `live.start`: the open document is the server's at `revision`. */
export type LiveStartPayload = { revision: number; access: LiveAccess };

/** `live.receive`: a message of the server that is the core's to read. */
export type LiveReceivePayload = { message: LiveBatchMessage | LiveRefusedMessage };

/**
 * `live.expect_own`: the server makes the batch with this id for this tab, such as an applied proposal.
 * Once it comes it is an undo step here that goes back only whole.
 */
export type LiveExpectOwnPayload = {
  batch_id: Id;
  /** The label of the undo step; null when the batch is not expected any more. */
  label: string | null;
};

/** An object as a sentence names it. */
export type LiveNamedObject = {
  /** `table`, `column`, ...; `diagram` for the diagram as a whole. */
  kind: string;
  /** Null when it has no name. A relationship without one is named by its ends. */
  name: string | null;
  /** The name of the table it is in. */
  table?: string;
};

/** A value of somebody else's that a batch took the place of: `replaced` of its message, in words. */
export type LiveReplacedChange = {
  /** Who had set it; null once their account is deleted. */
  user_id: Id | null;
  /** The object; null when the diagram here does not have it. */
  object: LiveNamedObject | null;
  /** The field, or null for an object they had added. */
  field: string | null;
  /** The name of the column, when the field is `cell`. */
  column?: string;
  row?: number;
  /** Their value, as the file has it; null when it is not known too. */
  before: unknown;
  /** The one in its place. */
  after: unknown;
  /** What went with their change: the object, the one it was in, or the diagram for a new document. */
  deleted?: LiveNamedObject;
  /** The names of the objects whose ids are in the values. */
  names?: Record<Id, string>;
};

/** An own batch that is gone from the document. */
export type LiveNotApplied = {
  batch_id: Id;
  /** The label of its undo step, which is gone too. */
  label: string;
  code: LiveRefusalCode;
  /** With names in the place of ids, but for `not_found`. */
  message: string;
  details?: Record<string, unknown>;
  /** True for typed code, which stays in the text. Left out otherwise. */
  is_code_kept?: true;
  /** When it was the undo or the redo of the step. */
  turned?: "undo" | "redo";
  /** What somebody else deleted that it needs. */
  deleted?: LiveNamedObject;
  /** The longest text the person wrote in it. */
  written_text?: string;
};

export type LiveReceiveResult = {
  revision: number;
  not_applied: LiveNotApplied[];
  /** True when the batch is an own one, which is confirmed with it. Left out otherwise. */
  is_own?: true;
  /** The number of the undo step that an expected batch became. Left out otherwise. */
  own_step?: number;
  /** What the batch took the place of, whoever it was of. Left out when there is nothing. */
  replaced?: LiveReplacedChange[];
};

/**
 * An own batch that the server has not confirmed, with what a notice about it says (as in
 * `LiveNotApplied`), so a page that opens later can send it and tell what became of it.
 */
export type LiveWaitingChange = {
  message: LiveSentBatch;
  /** The label of its undo step. */
  label: string;
  /** When it is the undo or the redo of the step. */
  turned?: "undo" | "redo";
  /** The longest text the person wrote in it. */
  written_text?: string;
};

/** Typed code that no batch has, such as code with errors. */
export type LiveUnsentCode = {
  /** The text it was typed in. */
  text: string;
  /** What was typed, as changes of that text. */
  changes: TextChange[];
};

/** `live.read_waiting`: what waits, oldest first, and the typed code that is in none of it. */
export type LiveReadWaitingResult = {
  changes: LiveWaitingChange[];
  /** Left out when there is none. */
  unsent_code?: LiveUnsentCode;
};

/** `live.read_code_edits`: how the text in the editor differs from the server's. */
export type LiveCodeEdits = {
  /** The revision of the server's text. */
  revision: number;
  /** The revision of the editor's text, as in `dbml.get`. */
  text_revision: number;
  /** What makes the editor's text of the server's; null while nobody can tell. */
  changes: TextChange[] | null;
};

/** `details.object` of a `code_conflict`: what somebody else did to an object the code needs. */
export type LiveConflictObject = {
  id: Id;
  /** `schema`, `enum`, `table`, `column` or `group`. */
  kind: string;
  name: string;
  /** The name of the table that a column is in. */
  table?: string;
  change: "added" | "deleted" | "renamed";
};

/** `live.send`: a batch for the server. */
export type LiveSendEvent = { message: LiveSentBatch };

/** `live.waiting`: what has not reached the server, when that changed. */
export type LiveWaitingEvent = {
  /** The own batches the server has not confirmed. */
  count: number;
  /** Whether typed code stays here: it has errors, or the server refused it. */
  has_unsent_code: boolean;
};
