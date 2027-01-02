<script lang="ts">
  // Runs Save to account (PG-03) for the open playground diagram as soon as it is mounted, asks
  // about tagged versions, which stay in this browser, and where to save when the person is in a team
  // (DM-06.3), and says how it went. Loaded when it is
  // first needed (load-save-to-account.ts).
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { saveToAccountMessages } from "#lib/i18n/save-to-account-messages.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import type { AccountPlaceChoices } from "#lib/storage/account-place.ts";
  import { ServerStorage } from "#lib/storage/server-storage.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import AccountPlaceField from "./account-place-field.svelte";
  import { readAccountPlaceChoices } from "./account-places.ts";
  import type { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";
  import { markMoveRequested, signInAddressForMove } from "./save-to-account-request.ts";
  import { saveToAccount, type AccountMoveOutcome } from "./save-to-account.ts";

  type Props = {
    diagramId: string;
    controller: DiagramStorageController;
    isBackFromSigningIn: boolean;
    /** Opens another page of the app without asking about unsaved changes. */
    leaveTo: (address: string) => Promise<void>;
    /** The diagram stays here: it failed or was cancelled. */
    onStay: () => void;
  };

  let { diagramId, controller, isBackFromSigningIn, leaveTo, onStay }: Props = $props();

  const labels = saveToAccountMessages;
  const storage = useAppStorage();
  const place = useDiagramPlace();
  /** How long the reason of a failed move stays on screen, as a failed save's does. */
  const problemToastMilliseconds = 20_000;

  let versionsQuestion = $state.raw<{
    versionCount: number;
    answer: (isGoingOn: boolean) => void;
  } | null>(null);

  function askAboutVersions(versionCount: number): Promise<boolean> {
    return new Promise((resolveAnswer) => {
      versionsQuestion = {
        versionCount,
        answer: (isGoingOn) => {
          versionsQuestion = null;
          resolveAnswer(isGoingOn);
        },
      };
    });
  }

  let placeQuestion = $state.raw<{
    choices: AccountPlaceChoices;
    answer: (teamId: string | null | undefined) => void;
  } | null>(null);
  let chosenTeamId = $state<string | null>(null);

  async function askForTeam(): Promise<string | null | undefined> {
    const choices = await readAccountPlaceChoices();
    if (choices.teams.length === 0) {
      return null;
    }
    chosenTeamId = choices.firstTeamId;
    return new Promise((resolveAnswer) => {
      placeQuestion = {
        choices,
        answer: (teamId) => {
          placeQuestion = null;
          resolveAnswer(teamId);
        },
      };
    });
  }

  onMount(() => void run());

  async function run() {
    let outcome: AccountMoveOutcome;
    try {
      outcome = await saveToAccount({
        diagramId,
        controller,
        browserStorage: storage,
        accountDiagrams: new ServerStorage(),
        isSignedIn: async () =>
          (await new AuthClient(messages.accountPages).currentUser()) !== null,
        askAboutVersions,
        askForTeam,
        isBackFromSigningIn,
      });
    } catch (error) {
      toast.error(editorMessages.saveToAccount.notSaved, {
        description: error instanceof Error ? error.message : String(error),
        duration: problemToastMilliseconds,
      });
      onStay();
      return;
    }
    if (outcome.kind === "cancelled") {
      onStay();
    } else if (outcome.kind === "sign_in") {
      markMoveRequested(diagramId);
      await leaveTo(signInAddressForMove(resolve("/login"), place.diagramPath(diagramId)));
    } else {
      await leaveTo(resolve("/d/[id]", { id: outcome.diagramId }));
      toast.success(labels.saved, { description: labels.browserCopy[outcome.browserCopy] });
    }
  }
</script>

<Dialog.Root
  open={versionsQuestion !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      versionsQuestion?.answer(false);
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.versionsTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.versionsDescription(versionsQuestion?.versionCount ?? 0)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => versionsQuestion?.answer(false)}>
        {labels.cancel}
      </Button>
      <Button onclick={() => versionsQuestion?.answer(true)}>{labels.save}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root
  open={placeQuestion !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      placeQuestion?.answer(undefined);
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.whereTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.whereDescription}
      </Dialog.Description>
    </Dialog.Header>
    <AccountPlaceField
      id="save-to-account-place"
      choices={placeQuestion?.choices}
      bind:teamId={chosenTeamId}
    />
    <Dialog.Footer>
      <Button variant="outline" onclick={() => placeQuestion?.answer(undefined)}>
        {labels.cancel}
      </Button>
      <Button onclick={() => placeQuestion?.answer(chosenTeamId)}>{labels.save}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
