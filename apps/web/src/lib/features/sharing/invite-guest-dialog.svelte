<script lang="ts">
  // Invite a guest, over Manage access (TM-06.1): the email and what they can do, then the link,
  // which is shown once. A refusal keeps what was typed.
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import AccountFormField from "#lib/features/accounts/account-form-field.svelte";
  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { describeInvitationLink } from "#lib/features/teams/invitation-link-text.ts";
  import InvitationLink from "#lib/features/teams/invitation-link.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages } from "#lib/i18n/invitation-mail-messages.ts";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import type { GuestLevel, MadeGuestInvitation } from "#lib/server-api/access-client.ts";

  import { guestLevels } from "./people-access-rules.ts";
  import type { PeopleAccess } from "./people-access.svelte.ts";

  type Props = {
    people: PeopleAccess;
    isOpen: boolean;
    returnFocus: () => void;
  };

  let { people, isOpen = $bindable(), returnFocus }: Props = $props();

  const labels = peopleMessages.guests;
  const linkLabels = messages.teamSettings;
  const levelNames = peopleMessages.manageAccess.levels;
  const formId = $props.id();

  let email = $state("");
  let level = $state<GuestLevel>("view");
  let emailInput = $state<HTMLInputElement | null>(null);
  let emailError = $state<string | null>(null);
  let problem = $state<string | null>(null);
  let isBusy = $state(false);
  let madeInvitation = $state.raw<MadeGuestInvitation | null>(null);
  /** The link is there once, so only Done closes it, not a stray click or Escape. */
  const hasLink = $derived(madeInvitation !== null);

  /** A dialog whose request runs stays open, since the link would be lost. */
  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isBusy) {
      isOpen = false;
    }
  }

  /** Empties the form once the dialog is gone. */
  function finishClosing(event: Event) {
    event.preventDefault();
    if (hasLink) {
      void people.readMailStatusAgain();
    }
    email = "";
    level = "view";
    emailError = null;
    problem = null;
    madeInvitation = null;
    returnFocus();
  }

  async function invite(event: SubmitEvent) {
    event.preventDefault();
    if (isBusy) {
      return;
    }
    isBusy = true;
    emailError = null;
    problem = null;
    const result = await people.invite(email, level);
    isBusy = false;
    if (result?.kind === "made") {
      madeInvitation = result.invitation;
    } else if (result?.kind === "refused") {
      ({ emailError, problem } = result);
      if (emailError !== null) {
        await tick();
        emailInput?.focus();
      }
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content
    showCloseButton={!hasLink}
    interactOutsideBehavior={hasLink ? "ignore" : "close"}
    escapeKeydownBehavior={hasLink ? "ignore" : "close"}
    onCloseAutoFocus={finishClosing}
  >
    <Dialog.Header>
      <Dialog.Title>{hasLink ? linkLabels.linkTitle : labels.inviteTitle}</Dialog.Title>
      <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground" aria-live="polite">
        {madeInvitation === null
          ? people.isEmailOn
            ? invitationMailMessages.inviteDescription
            : linkLabels.inviteDescription
          : describeInvitationLink(madeInvitation, people.isEmailOn)}
      </Dialog.Description>
    </Dialog.Header>
    {#if madeInvitation !== null}
      <InvitationLink link={madeInvitation.link} onDone={() => (isOpen = false)} />
    {:else}
      {#if problem !== null}
        <FormProblem lines={[problem]} />
      {/if}
      <form class="grid gap-4" onsubmit={invite} novalidate>
        <AccountFormField
          id="{formId}-email"
          type="email"
          label={linkLabels.email}
          autocomplete="off"
          bind:value={email}
          bind:input={emailInput}
          error={emailError}
        />
        <fieldset class="grid gap-1.5" aria-describedby="{formId}-hint">
          <legend class="mb-1.5 text-sm font-medium">{labels.level}</legend>
          {#each guestLevels as choice (choice)}
            <label
              class="flex cursor-pointer flex-col rounded-md border bg-background px-3 py-2 text-sm has-checked:border-blueprint has-checked:bg-blueprint/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [&:not(:has(:checked))]:hover:bg-accent"
            >
              <input
                type="radio"
                class="sr-only"
                name="{formId}-level"
                value={choice}
                bind:group={level}
              />
              <span class="font-medium">{levelNames[choice]}</span>
            </label>
          {/each}
          <p id="{formId}-hint" class="text-xs text-muted-foreground">{labels.hint}</p>
        </fieldset>
        <Dialog.Footer>
          <Button variant="outline" disabled={isBusy} onclick={() => changeOpen(false)}
            >{linkLabels.cancel}</Button
          >
          <Button type="submit" disabled={isBusy} aria-busy={isBusy}
            >{people.isEmailOn
              ? invitationMailMessages.sendInvitation
              : linkLabels.makeLink}</Button
          >
        </Dialog.Footer>
      </form>
    {/if}
  </Dialog.Content>
</Dialog.Root>
