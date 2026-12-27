<script lang="ts">
  // Send an invitation again (TM-09.4): says first that the old link stops working, then gives the new
  // one, which is shown once. For the lists of a team, a diagram and the instance.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import FormProblem from "#lib/features/accounts/form-problem.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { invitationMailMessages as labels } from "#lib/i18n/invitation-mail-messages.ts";

  import { describeInvitationLink } from "./invitation-link-text.ts";
  import InvitationLink from "./invitation-link.svelte";
  import type { SendAgainResult, SentAgainInvitation } from "./send-again.ts";

  type Props = {
    /** The invited email. */
    email: string;
    isOpen: boolean;
    isEmailOn: boolean;
    sendAgain: () => Promise<SendAgainResult>;
    /** Called once the dialog is gone, to say where the focus goes. */
    onClosed: () => void;
  };

  let { email, isOpen = $bindable(), isEmailOn, sendAgain, onClosed }: Props = $props();

  const linkLabels = messages.teamSettings;
  let isBusy = $state(false);
  let problem = $state<string | null>(null);
  let sentInvitation = $state.raw<SentAgainInvitation | null>(null);
  /** The link is there once, so only Done closes it, not a stray click or Escape. */
  const hasLink = $derived(sentInvitation !== null);

  /** A dialog whose request runs stays open, since the link would be lost. */
  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isBusy) {
      isOpen = false;
    }
  }

  function finishClosing(event: Event) {
    event.preventDefault();
    problem = null;
    sentInvitation = null;
    onClosed();
  }

  async function send() {
    if (isBusy) {
      return;
    }
    isBusy = true;
    problem = null;
    const result = await sendAgain();
    isBusy = false;
    if (result === null) {
      isOpen = false;
    } else if (result.kind === "made") {
      sentInvitation = result.invitation;
    } else {
      ({ problem } = result);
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
      <Dialog.Title>{hasLink ? linkLabels.linkTitle : labels.sendAgainTitle}</Dialog.Title>
      <Dialog.Description class="text-sm wrap-anywhere text-muted-foreground" aria-live="polite">
        {sentInvitation === null
          ? labels.sendAgainDescription(email)
          : `${labels.oldLinkStopped} ${describeInvitationLink(sentInvitation, isEmailOn)}`}
      </Dialog.Description>
    </Dialog.Header>
    {#if sentInvitation !== null}
      <InvitationLink link={sentInvitation.link} onDone={() => (isOpen = false)} />
    {:else}
      {#if problem !== null}
        <FormProblem lines={[problem]} />
      {/if}
      <Dialog.Footer>
        <Button variant="outline" disabled={isBusy} onclick={() => changeOpen(false)}
          >{linkLabels.cancel}</Button
        >
        <Button disabled={isBusy} aria-busy={isBusy} onclick={() => void send()}
          >{labels.sendAgain}</Button
        >
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
