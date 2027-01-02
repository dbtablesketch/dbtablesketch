<script lang="ts">
  // One labelled field of the setup and sign-in forms: the shared Label and Input, an optional
  // hint and the server's error for the field under it, tied to the input for screen readers.
  import type { HTMLInputAttributes } from "svelte/elements";

  import { Input } from "@dbtablesketch/ui/components/ui/input/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  type Props = {
    /** The input's id; the hint and error ids are built from it. */
    id: string;
    label: string;
    value: string;
    type?: "text" | "email" | "password";
    /**
     * Hides what is typed, for a secret that is no password of this site: the browser offers to keep what
     * is typed into a password field.
     */
    isSecret?: boolean;
    autocomplete: HTMLInputAttributes["autocomplete"];
    hint?: string;
    /** The field's error message, shown under it and marking the input invalid. */
    error?: string | null;
    isDisabled?: boolean;
    /** Shows a value that cannot be changed here, such as the invited email (TM-01.5). */
    isReadOnly?: boolean;
    /** The input element, for moving focus to it. */
    input?: HTMLInputElement | null;
  };

  let {
    id,
    label,
    value = $bindable(),
    type = "text",
    isSecret = false,
    autocomplete,
    hint,
    error = null,
    isDisabled = false,
    isReadOnly = false,
    input = $bindable(null),
  }: Props = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);
  const describedBy = $derived(
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined,
  );
</script>

<div class="grid gap-1.5">
  <Label for={id}>{label}</Label>
  <Input
    {id}
    name={id}
    {type}
    bind:value
    bind:ref={input}
    {autocomplete}
    class={isSecret ? "[-webkit-text-security:disc]" : undefined}
    spellcheck="false"
    disabled={isDisabled}
    readonly={isReadOnly}
    aria-invalid={error ? "true" : undefined}
    aria-describedby={describedBy}
  />
  {#if hint}
    <p id={hintId} class="text-xs text-muted-foreground">{hint}</p>
  {/if}
  {#if error}
    <p id={errorId} class="text-sm text-destructive" data-field-error={id}>{error}</p>
  {/if}
</div>
