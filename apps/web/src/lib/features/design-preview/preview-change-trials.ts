// Tries changes on the preview's own diagram, one after the other, in one core that is kept: every finding
// of a review is tried after each change of the diagram.
import type { Operation } from "@dbtablesketch/core-protocol";

import type { ArrangedObjects } from "#lib/features/assistant/assistant-chat.ts";
import {
  operationIndexOf,
  type CheckedChanges,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import { CoreRequestError } from "#lib/core";
import { changeReviewStateMessages as labels } from "#lib/i18n/change-review-state-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewDiagramBytes } from "./preview-import-source.ts";

/** By the ids. Some tables are arranged without any note. */
type ArrangedPlaces = Record<"tables" | "notes", Map<string, { x: number; y: number }>>;

type OpenedDiagram = { session: CoreSession; base: ArrayBuffer; changeCount: number };

export class PreviewChangeTrials {
  readonly #diagram: PreviewDiagram;
  readonly #startSession: () => Promise<CoreSession>;
  readonly #gridStep: () => number | null;
  #opened: OpenedDiagram | null = null;
  #work: Promise<unknown> = Promise.resolve();

  constructor(
    diagram: PreviewDiagram,
    startSession: () => Promise<CoreSession>,
    gridStep: () => number | null,
  ) {
    this.#diagram = diagram;
    this.#startSession = startSession;
    this.#gridStep = gridStep;
  }

  /** What the core says of the operations. Throws what it throws when one of them does not run. */
  review(operations: readonly Operation[]): Promise<ReviewedPatch> {
    const reviewed = this.#work.then(async () => {
      const { session, base } = await this.#openDiagram();
      const answer = await session.reviewPatch({
        ops: [...operations],
        gives_ids: false,
        snap_step: this.#gridStep(),
      });
      return { base, answer };
    });
    this.#work = reviewed.catch(() => undefined);
    return reviewed;
  }

  /** As the editor's review checks changes. */
  async check(operations: readonly Operation[]): Promise<CheckedChanges> {
    try {
      return { answer: (await this.review(operations)).answer };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const index = operationIndexOf(error);
      return error instanceof CoreRequestError && index !== null
        ? {
            problem: labels.doesNotFit(index + 1, message),
            failed: { index, code: error.code, objectId: error.details.id },
          }
        : { problem: message, failed: null };
    }
  }

  /** Where the core puts what it moves when it arranges these (AI-06.7); null when nothing can move. */
  arrange(objects: ArrangedObjects, areCommentsShown: boolean): Promise<ArrangedPlaces | null> {
    const arranged = this.#work.then(async () => {
      const opened = await this.#openDiagram();
      // It has another layout now, and is opened anew for the next trial.
      this.#opened = { ...opened, changeCount: -1 };
      await opened.session.setCommentsShown(areCommentsShown);
      if (!(await opened.session.layOutDiagram("", this.#gridStep(), objects))) {
        return null;
      }
      const isNamed = (id: string) => objects === "all" || objects.ids.includes(id);
      const movedTables = this.#diagram.tables.filter(
        ({ id, groupId, isLocked }) =>
          objects === "all" || (!isLocked && (isNamed(id) || (!!groupId && isNamed(groupId)))),
      );
      const movedTableIds = new Set(movedTables.map(({ id }) => id));
      const places: ArrangedPlaces = { tables: new Map(), notes: new Map() };
      for (const { id, kind, x, y } of await opened.session.objectIndex()) {
        if (movedTableIds.has(id)) {
          places.tables.set(id, { x, y });
        } else if (kind === "note" && objects === "all") {
          places.notes.set(id, { x, y });
        }
      }
      return places;
    });
    this.#work = arranged.catch(() => undefined);
    return arranged;
  }

  async #openDiagram(): Promise<OpenedDiagram> {
    const { changeCount } = this.#diagram;
    if (this.#opened?.changeCount !== changeCount) {
      const session = this.#opened?.session ?? (await this.#startSession());
      const base = previewDiagramBytes(this.#diagram);
      // The core can take the bytes for itself.
      await session.open(base.slice(0), "dbtablesketch");
      this.#opened = { session, base, changeCount };
    }
    return this.#opened;
  }
}
