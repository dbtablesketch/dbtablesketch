<script lang="ts">
  // The choice in Preferences whether visits are counted (WS-11.3).
  import { siteAddress } from "#lib/app-info.ts";
  import { usageAnalyticsMessages } from "#lib/i18n/usage-analytics-messages.ts";

  import { pageUsageChoice } from "./page-usage-choice.ts";

  const labels = usageAnalyticsMessages.preferences;
</script>

<section
  aria-labelledby="preferences-usage-heading"
  class="flex flex-col gap-4"
  data-usage-choice-section
>
  <h3 id="preferences-usage-heading" class="text-sm font-semibold">{labels.heading}</h3>
  {#if pageUsageChoice.hasGlobalPrivacyControl}
    <p class="text-sm">{labels.globalPrivacyControl}</p>
  {:else}
    <label class="flex cursor-pointer items-start gap-2 text-sm">
      <input
        type="checkbox"
        role="switch"
        aria-labelledby="preferences-usage-label"
        aria-describedby="preferences-usage-help"
        class="mt-0.5 size-4 shrink-0 accent-blueprint"
        bind:checked={
          () => pageUsageChoice.current === "accepted",
          (isCounted) => pageUsageChoice.give(isCounted ? "accepted" : "declined")
        }
      />
      <span class="flex flex-col gap-0.5">
        <span id="preferences-usage-label">{labels.label}</span>
        <span id="preferences-usage-help" class="text-xs text-muted-foreground">{labels.help}</span>
      </span>
    </label>
    {#if pageUsageChoice.isAnswerLost}
      <p role="status" class="text-sm">{labels.notKept}</p>
    {/if}
  {/if}
  <a
    class="self-start text-sm underline underline-offset-4 hover:text-blueprint"
    href="{siteAddress}privacy/"
    target="_blank"
    rel="external noopener">{usageAnalyticsMessages.whatIsCounted}</a
  >
</section>
