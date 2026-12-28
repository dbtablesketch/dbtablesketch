// What is open in the real editor, for the notices about what somebody else deleted (RT-01.8).
import { takeTypedText } from "#lib/features/canvas-ui/shown-text.svelte.ts";
import type { ExpandedTables } from "#lib/features/tables-panel/expanded-tables.svelte.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { showRemovalNotice } from "./removal-notice.ts";
import type { OpenObjects } from "./removed-objects.ts";

export type EditorStates = {
  session: Pick<CoreSession, "isOwnChangePending">;
  index: Pick<DiagramIndex, "get">;
  selection: SelectionState;
  expandedTables: ExpandedTables;
};

export function editorOpenObjects(states: EditorStates): OpenObjects {
  const { session, index, selection, expandedTables } = states;
  return {
    kindOf: (id) => index.get(id)?.kind,
    selectedIds: () => selection.selectedIds,
    selectedColumnId: () => selection.selectedColumnId,
    selectedRelationshipId: () => selection.selectedRelationshipId,
    isOpenInList: (tableId) => expandedTables.isExpanded(tableId),
    isOwnChangePending: () => session.isOwnChangePending,
    takeTypedText,
    show: showRemovalNotice,
  };
}
