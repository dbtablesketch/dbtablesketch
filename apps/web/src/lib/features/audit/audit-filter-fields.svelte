<script lang="ts">
  // The filters of an audit log (SV-12.7): by person, by kind and by the days it happened on.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { Label } from "@dbtablesketch/ui/components/ui/label/index.js";

  import { auditMessages as labels } from "#lib/i18n/audit-messages.ts";

  import {
    hasAuditFilters,
    isAuditDay,
    noAuditFilters,
    type AuditFilters,
  } from "./audit-filters.ts";
  import type { AuditLogState } from "./audit-log-state.svelte.ts";
  import AuditPersonFilter from "./audit-person-filter.svelte";
  import { auditKindsOf, personName } from "./describe-audit-event.ts";

  type Props = {
    auditState: AuditLogState;
    onChange: (filters: AuditFilters) => void;
  };

  let { auditState, onChange }: Props = $props();

  const filters = $derived(auditState.filters);
  const chosenName = $derived.by(() => {
    if (filters.personId === "") {
      return null;
    }
    const { filteredPerson } = auditState;
    return filteredPerson === null ? labels.chosenPerson : personName(filteredPerson);
  });

  /** The days as they are typed; one that is not whole yet filters nothing. */
  let fromDay = $derived(filters.fromDay);
  let toDay = $derived(filters.toDay);

  function chooseDay(name: "fromDay" | "toDay", day: string) {
    if (day === "" || isAuditDay(day)) {
      onChange({ ...filters, [name]: day });
    }
  }

  function clearFilters() {
    // The button goes with the filters.
    document.getElementById("audit-heading")?.focus();
    onChange(noAuditFilters);
  }

  const fieldClass =
    "h-9 w-full min-w-0 rounded-md border bg-background px-2.5 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
</script>

<div role="group" aria-label={labels.filters} class="grid gap-4 sm:grid-cols-2">
  <AuditPersonFilter
    {chosenName}
    findPeople={(searchedName) => auditState.findPeople(searchedName)}
    onChoose={(person) => {
      auditState.rememberPerson(person);
      onChange({ ...filters, personId: person.id });
    }}
    onRemove={() => onChange({ ...filters, personId: "" })}
  />
  <div class="grid content-start gap-1.5">
    <Label for="audit-kind">{labels.kind}</Label>
    <select
      id="audit-kind"
      class={fieldClass}
      value={filters.kind}
      onchange={(event) => onChange({ ...filters, kind: event.currentTarget.value })}
    >
      <option value="">{labels.everyKind}</option>
      {#each auditKindsOf(auditState.logKind) as kind (kind)}
        <option value={kind}>{labels.kindNames[kind]}</option>
      {/each}
    </select>
  </div>
  <div class="grid content-start gap-1.5">
    <Label for="audit-from-day">{labels.fromDay}</Label>
    <input
      id="audit-from-day"
      type="date"
      class={fieldClass}
      bind:value={fromDay}
      onchange={() => chooseDay("fromDay", fromDay)}
    />
  </div>
  <div class="grid content-start gap-1.5">
    <Label for="audit-to-day">{labels.toDay}</Label>
    <input
      id="audit-to-day"
      type="date"
      class={fieldClass}
      bind:value={toDay}
      onchange={() => chooseDay("toDay", toDay)}
    />
  </div>
  {#if hasAuditFilters(filters)}
    <div class="sm:col-span-2">
      <Button variant="outline" size="sm" onclick={clearFilters}>{labels.clearFilters}</Button>
    </div>
  {/if}
</div>
