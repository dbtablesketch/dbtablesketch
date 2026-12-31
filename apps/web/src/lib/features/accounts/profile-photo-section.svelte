<script lang="ts">
  // The photo of the signed-in person on /settings/account (AC-07.1, AC-07.2): the avatar, choosing a
  // file, how it will look before Save, and Remove. The chosen file is made small here, and `onSave` gets
  // only the small one. The app and the design preview both show it.
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import PersonAvatar from "#lib/components/person-avatar.svelte";
  import { profilePhotoMessages as labels } from "#lib/i18n/profile-photo-messages.ts";

  import FormProblem from "./form-problem.svelte";
  import { makeSmallPhoto } from "./small-photo.ts";

  type Props = {
    name: string;
    /** The photo the person has, null without one. */
    photoAddress: string | null;
    /** Both reject with an error whose message says why. */
    onSave: (photo: Blob) => Promise<void>;
    onRemove: () => Promise<void>;
  };

  let { name, photoAddress, onSave, onRemove }: Props = $props();

  let busyWith = $state<"choosing" | "saving" | "removing" | null>(null);
  let chosenPhoto = $state.raw<Blob | null>(null);
  let chosenAddress = $state<string | null>(null);
  let problem = $state<string | null>(null);
  let notice = $state("");
  let fileInput = $state<HTMLInputElement | null>(null);
  let chooseButton = $state<HTMLElement | null>(null);
  let saveButton = $state<HTMLElement | null>(null);

  $effect(() => {
    if (chosenPhoto === null) {
      chosenAddress = null;
      return;
    }
    const address = URL.createObjectURL(chosenPhoto);
    chosenAddress = address;
    return () => URL.revokeObjectURL(address);
  });

  async function takeFile() {
    const file = fileInput?.files?.[0];
    if (!file || busyWith !== null) {
      return;
    }
    busyWith = "choosing";
    problem = null;
    notice = "";
    const answer = await makeSmallPhoto(file);
    busyWith = null;
    if (fileInput) {
      // So that the same file can be chosen again.
      fileInput.value = "";
    }
    if ("problem" in answer) {
      problem = labels.problems[answer.problem];
      return;
    }
    chosenPhoto = answer.photo;
    notice = labels.chosen;
    await tick();
    saveButton?.focus();
  }

  async function save() {
    const photo = chosenPhoto;
    if (photo !== null) {
      await finish("saving", () => onSave(photo), labels.saved);
    }
  }

  async function finish(
    work: "saving" | "removing",
    request: () => Promise<void>,
    doneNotice: string,
  ) {
    if (busyWith !== null) {
      return;
    }
    busyWith = work;
    problem = null;
    notice = "";
    try {
      await request();
    } catch (error) {
      problem = error instanceof Error ? error.message : labels.unexpectedProblem;
      return;
    } finally {
      busyWith = null;
    }
    chosenPhoto = null;
    notice = doneNotice;
    await focusChooseButton();
  }

  async function cancel() {
    chosenPhoto = null;
    problem = null;
    notice = "";
    await focusChooseButton();
  }

  /** The button that was used is gone. */
  async function focusChooseButton() {
    await tick();
    chooseButton?.focus();
  }
</script>

<section
  class="rounded-lg border bg-card p-5 shadow-xs sm:p-6"
  aria-labelledby="profile-photo-heading"
  data-profile-photo
>
  <h2 id="profile-photo-heading" class="text-lg font-semibold tracking-tight">{labels.heading}</h2>
  <p class="mt-1 text-sm text-muted-foreground">{labels.description}</p>
  <div class="mt-6 flex max-w-md flex-wrap items-center gap-x-5 gap-y-4">
    <PersonAvatar {name} photoAddress={chosenAddress ?? photoAddress} size="large" />
    <div class="grid min-w-0 flex-1 basis-48 gap-2">
      <div class="flex flex-wrap gap-2">
        {#if chosenPhoto !== null}
          <Button
            bind:ref={saveButton}
            disabled={busyWith !== null}
            aria-busy={busyWith === "saving"}
            onclick={() => void save()}
          >
            {#if busyWith === "saving"}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.saving}
            {:else}
              {labels.save}
            {/if}
          </Button>
          <Button variant="outline" disabled={busyWith !== null} onclick={() => void cancel()}
            >{labels.cancel}</Button
          >
        {:else}
          <Button
            bind:ref={chooseButton}
            variant="outline"
            disabled={busyWith === "removing"}
            aria-busy={busyWith === "choosing"}
            aria-describedby="profile-photo-hint"
            onclick={() => fileInput?.click()}
          >
            {#if busyWith === "choosing"}
              <LoaderCircleIcon aria-hidden="true" class="animate-spin" />
            {/if}
            {photoAddress === null ? labels.upload : labels.change}
          </Button>
          {#if photoAddress !== null}
            <Button
              variant="outline"
              disabled={busyWith !== null}
              aria-busy={busyWith === "removing"}
              onclick={() => void finish("removing", onRemove, labels.removed)}
            >
              {busyWith === "removing" ? labels.removing : labels.remove}
            </Button>
          {/if}
        {/if}
      </div>
      <p id="profile-photo-hint" class="text-xs text-muted-foreground">{labels.hint}</p>
    </div>
  </div>
  <!-- Opened by the button, which says what it is for. -->
  <input
    bind:this={fileInput}
    type="file"
    accept="image/png,image/jpeg,image/webp,image/gif"
    hidden
    data-photo-file
    onchange={() => void takeFile()}
  />
  {#if problem !== null}
    <div class="mt-4 max-w-md"><FormProblem lines={[problem]} /></div>
  {/if}
  <p class="mt-3 text-sm text-muted-foreground empty:hidden" role="status">{notice}</p>
</section>
