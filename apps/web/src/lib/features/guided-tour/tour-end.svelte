<script lang="ts">
  // The end of the guided tour, finished or skipped (NV-10.5): a new diagram, or the start page.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { tourMessages } from "#lib/i18n/tour-messages.ts";

  type Props = {
    isOpen: boolean;
    /** The start page's address, resolved. */
    startPagePath: string;
    onNewDiagram: () => void;
    /** Closed without a choice: the example stays on the page to look around in. */
    onClose: () => void;
  };

  let { isOpen, startPagePath, onNewDiagram, onClose }: Props = $props();
  let titleElement = $state<HTMLElement | null>(null);
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(isOpenNow) => {
    if (!isOpenNow) {
      onClose();
    }
  }}
>
  <!-- The title takes the focus, so the end is read out from its beginning as each step is. -->
  <Dialog.Content
    class="motion-reduce:animate-none!"
    onOpenAutoFocus={(event) => {
      event.preventDefault();
      titleElement?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title bind:ref={titleElement} tabindex={-1} class="outline-none"
        >{tourMessages.end.title}</Dialog.Title
      >
      <Dialog.Description class="text-sm text-muted-foreground">
        {tourMessages.end.text}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" href={startPagePath}>{tourMessages.end.startPage}</Button>
      <Button onclick={onNewDiagram}>{tourMessages.end.newDiagram}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
