<script lang="ts">
  // One setting of /settings/instance that is a number, with its hint and its error below: the
  // playground's table cap (PG-02.1), the API's limit (AP-10.3) and the days the audit log keeps
  // (SV-12.6).
  type Props = {
    id: string;
    /** The setting's key in the API, which names its error too. */
    settingKey: string;
    label: string;
    hint: string;
    error?: string;
    /** As it is typed. */
    text: string;
    onChange: () => void;
    isDisabled: boolean;
  };

  let {
    id,
    settingKey,
    label,
    hint,
    error,
    text = $bindable(),
    onChange,
    isDisabled,
  }: Props = $props();
</script>

<div class="grid gap-1.5">
  <div class="flex items-center justify-between gap-4">
    <label class="text-sm font-medium" for={id}>{label}</label>
    <input
      {id}
      type="text"
      inputmode="numeric"
      autocomplete="off"
      class="h-9 w-24 shrink-0 rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      bind:value={text}
      oninput={onChange}
      disabled={isDisabled}
      aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
      aria-invalid={error ? "true" : undefined}
    />
  </div>
  <p id={`${id}-hint`} class="text-xs text-muted-foreground">{hint}</p>
  {#if error}
    <p id={`${id}-error`} class="text-sm text-destructive" data-field-error={settingKey}>
      {error}
    </p>
  {/if}
</div>
