<script lang="ts">
  // The question before a guest ends their own access to a diagram (TM-06.4). Open while `diagram` is
  // set. The card it came from can be gone afterwards, and then the place switcher takes the focus.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

  type Props = {
    diagram: DashboardDiagram | null;
    onClose: () => void;
    /** Ends the access and closes the question, also when that failed. */
    onLeave: (diagram: DashboardDiagram) => Promise<void>;
  };

  let { diagram, onClose, onLeave }: Props = $props();

  const labels = peopleMessages.leaveDiagram;
  let isLeaving = $state(false);
  /** The diagram asked about last, whose name stays while the dialog closes. */
  let askedDiagram = $state.raw<DashboardDiagram | null>(null);
  $effect.pre(() => {
    if (diagram !== null) {
      askedDiagram = diagram;
    }
  });

  async function confirmLeave() {
    if (diagram === null || isLeaving) {
      return;
    }
    isLeaving = true;
    try {
      await onLeave(diagram);
    } finally {
      isLeaving = false;
    }
  }

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isLeaving) {
      onClose();
    }
  }

  function returnFocus(event: Event) {
    event.preventDefault();
    const menuButton = document.querySelector<HTMLElement>(
      `[data-dashboard-diagram="${CSS.escape(askedDiagram?.id ?? "")}"] [data-diagram-menu-button]`,
    );
    (menuButton ?? document.querySelector<HTMLElement>("[data-place-switcher]"))?.focus();
  }
</script>

<Dialog.Root bind:open={() => diagram !== null, changeOpen}>
  <Dialog.Content onCloseAutoFocus={returnFocus}>
    <Dialog.Header>
      <Dialog.Title class="wrap-anywhere">{labels.title(askedDiagram?.name ?? "")}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{labels.text}</Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" disabled={isLeaving} onclick={onClose}>{labels.cancel}</Button>
      <Button
        variant="destructive"
        disabled={isLeaving}
        aria-busy={isLeaving}
        onclick={() => void confirmLeave()}>{labels.leave}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
