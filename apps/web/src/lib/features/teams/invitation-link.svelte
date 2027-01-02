<script lang="ts">
  // The link of an invitation just made, the only time it is shown (TM-01.2).
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import { messages } from "#lib/i18n/en.ts";

  let { link, onDone }: { link: string; onDone: () => void } = $props();

  const labels = messages.teamSettings;
  let copyResult = $state("");
  let linkInput = $state<HTMLInputElement | null>(null);
  let copyButton = $state<HTMLElement | null>(null);

  // The button that was pressed is gone.
  onMount(() => copyButton?.focus());

  async function copyLink() {
    // Emptied first, so a second copy is announced too.
    copyResult = "";
    try {
      await navigator.clipboard.writeText(link);
      copyResult = labels.linkCopied;
    } catch {
      // Refused, as on a server without HTTPS.
      copyResult = labels.linkNotCopied;
      linkInput?.focus();
      linkInput?.select();
    }
  }
</script>

<div class="grid gap-1.5">
  <Label for="invitation-link">{labels.link}</Label>
  <Input
    id="invitation-link"
    class="font-mono text-xs"
    value={link}
    readonly
    bind:ref={linkInput}
    onfocus={() => linkInput?.select()}
  />
  <p class="min-h-5 text-sm text-muted-foreground" role="status">{copyResult}</p>
</div>
<Dialog.Footer>
  <Button variant="outline" onclick={onDone}>{labels.done}</Button>
  <Button bind:ref={copyButton} onclick={() => void copyLink()}>{labels.copyLink}</Button>
</Dialog.Footer>
