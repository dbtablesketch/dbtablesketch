// What a card's menu does about where its diagram is: Move to folder (DM-02.3) and Move to
// (DM-06.4). A diagram that moved can leave the cards shown, and then the focus goes on to the card
// that took its place. The dashboard and the design preview share it.
import { tick } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { AskedMove } from "#lib/features/diagrams/move-diagram-state.svelte.ts";
import { moveTargetsOf, type MoveTarget } from "#lib/features/diagrams/move-targets.ts";
import { folderMessages } from "#lib/i18n/folder-messages.ts";
import { moveDiagramMessages } from "#lib/i18n/move-diagram-messages.ts";
import type { Folder } from "#lib/server-api/folders-client.ts";
import type { Team } from "#lib/server-api/teams-client.ts";
import { placeOfTeam, type AccountPlace } from "#lib/storage/account-place.ts";
import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

import type { DashboardState } from "./dashboard-state.svelte.ts";

type CardMovesOptions = {
  dashboard: DashboardState;
  /** The person's teams with their role in each; none until they are read. */
  teams: () => readonly Team[];
  onShowPlace: (place: AccountPlace) => void;
};

const cardSelector = (diagramId: string) => `[data-dashboard-diagram="${CSS.escape(diagramId)}"]`;

export class CardMoves {
  readonly #dashboard: DashboardState;
  readonly #teams: () => readonly Team[];
  readonly #onShowPlace: (place: AccountPlace) => void;
  /** Where the card of the diagram moved last was. */
  #leftPosition = 0;

  /** The dialog, loaded the first time Move to is chosen, so it stays out of the first load. */
  Dialog = $state.raw<
    typeof import("#lib/features/diagrams/move-diagram-dialog.svelte").default | null
  >(null);
  /** The move the dialog asks about; null while it is closed. */
  asked = $state.raw<AskedMove | null>(null);
  #askedDiagramId = "";

  constructor({ dashboard, teams, onShowPlace }: CardMovesOptions) {
    this.#dashboard = dashboard;
    this.#teams = teams;
    this.#onShowPlace = onShowPlace;
  }

  /** The folders a card's menu lists; none where the place has none. */
  get folders(): readonly Folder[] {
    return this.#dashboard.folders?.folders ?? [];
  }

  targetsOf(diagram: DashboardDiagram): readonly MoveTarget[] {
    return moveTargetsOf(this.#dashboard.place, diagram.access, this.#teams());
  }

  /** Puts the diagram into a folder of its place, or into none for null. */
  async putInFolder(diagram: DashboardDiagram, folder: Folder | null): Promise<void> {
    const folders = this.#dashboard.folders;
    const folderId = folder?.id ?? null;
    if (folders === null || folderId === diagram.folderId) {
      return;
    }
    const problem = await folders.putDiagram(diagram.id, folder);
    if (problem !== null) {
      toast.error(folderMessages.notMoved(diagram.name), { description: problem });
      return;
    }
    const position = this.#positionOf(diagram.id);
    const focused = document.activeElement;
    // The menu that was just used closes meanwhile and gives the focus back to the card.
    const hadFocus =
      focused === null ||
      focused === document.body ||
      focused.closest(`${cardSelector(diagram.id)}, [data-diagram-menu]`) !== null;
    this.#dashboard.putInFolder(diagram.id, folderId);
    toast.success(
      folder === null
        ? folderMessages.takenOutOfFolder(diagram.name)
        : folderMessages.movedToFolder(diagram.name, folder.name),
    );
    await tick();
    if (hadFocus && position !== -1 && this.#positionOf(diagram.id) === -1) {
      this.#focusCardAt(position);
    }
  }

  /** Move to: opens the dialog with the places left. */
  async ask(diagram: DashboardDiagram): Promise<void> {
    const targets = this.targetsOf(diagram);
    this.Dialog ??= (await import("#lib/features/diagrams/move-diagram-dialog.svelte")).default;
    this.#askedDiagramId = diagram.id;
    this.asked = { diagram: { id: diagram.id, name: diagram.name }, targets };
  }

  close(): void {
    this.asked = null;
  }

  /** The server has moved it: its card goes, and a message names the place with the way there. */
  finish({ diagram }: AskedMove, target: MoveTarget): void {
    this.#leftPosition = Math.max(0, this.#positionOf(diagram.id));
    this.#dashboard.takeOff(diagram.id);
    this.close();
    toast.success(moveDiagramMessages.moved(diagram.name, target.name), {
      action: {
        label: moveDiagramMessages.showPlace,
        onClick: () => this.#onShowPlace(placeOfTeam(target.teamId)),
      },
    });
  }

  /** After the dialog: back to the card's menu button, or on to the next card when it is gone. */
  returnFocus(event: Event): void {
    event.preventDefault();
    const menuButton = document.querySelector<HTMLElement>(
      `${cardSelector(this.#askedDiagramId)} [data-diagram-menu-button]`,
    );
    if (menuButton === null) {
      this.#focusCardAt(this.#leftPosition);
    } else {
      menuButton.focus();
    }
  }

  #positionOf(diagramId: string): number {
    return this.#dashboard.shownDiagrams.findIndex((diagram) => diagram.id === diagramId);
  }

  /** The card at this position, the last one when there are fewer, or the switcher without cards. */
  #focusCardAt(position: number): void {
    const { shownDiagrams } = this.#dashboard;
    const next = shownDiagrams[position] ?? shownDiagrams.at(-1);
    const link =
      next === undefined
        ? null
        : document.querySelector<HTMLElement>(`${cardSelector(next.id)} [data-diagram-link]`);
    (link ?? document.querySelector<HTMLElement>("[data-place-switcher]"))?.focus();
  }
}
