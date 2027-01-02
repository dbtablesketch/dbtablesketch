<script lang="ts">
  // A token just made, the only time it is shown (AP-01.8). It is in no toast, address or storage.
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import { apiTokenMessages as labels } from "#lib/i18n/api-token-messages.ts";

  let { text, onDone }: { text: string; onDone: () => void } = $props();

  let copyResult = $state("");
  let tokenInput = $state<HTMLInputElement | null>(null);
  let copyButton = $state<HTMLElement | null>(null);

  // The button that was pressed is gone.
  onMount(() => copyButton?.focus());

  async function copyToken() {
    // Emptied first, so a second copy is announced too.
    copyResult = "";
    try {
      await navigator.clipboard.writeText(text);
      copyResult = labels.copied;
    } catch {
      // Refused, as on a server without HTTPS.
      copyResult = labels.notCopied;
      tokenInput?.focus();
      tokenInput?.select();
    }
  }
</script>

<Dialog.Header>
  <Dialog.Title>{labels.tokenMade}</Dialog.Title>
  <Dialog.Description class="text-sm text-muted-foreground">{labels.shownOnce}</Dialog.Description>
</Dialog.Header>
<div class="grid gap-1.5">
  <Label for="issued-api-token">{labels.tokenLabel}</Label>
  <Input
    id="issued-api-token"
    class="font-mono text-xs"
    value={text}
    readonly
    autocomplete="off"
    aria-describedby="issued-api-token-hint"
    bind:ref={tokenInput}
    onfocus={() => tokenInput?.select()}
  />
  <p id="issued-api-token-hint" class="text-xs text-muted-foreground">{labels.headerHint}</p>
  <p class="min-h-5 text-sm text-muted-foreground" role="status">{copyResult}</p>
</div>
<Dialog.Footer>
  <Button variant="outline" onclick={onDone}>{labels.done}</Button>
  <Button bind:ref={copyButton} onclick={() => void copyToken()}>{labels.copy}</Button>
</Dialog.Footer>
