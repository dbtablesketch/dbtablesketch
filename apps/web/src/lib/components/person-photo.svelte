<script lang="ts">
  // A person's photo, which fills the round place their initials are in (AC-07.6). The initials stay under
  // it, and show without a photo and when it cannot be loaded.
  type Props = {
    /** Null without a photo. */
    photoAddress: string | null;
  };

  let { photoAddress }: Props = $props();

  /** Kept by its address, so that a new photo is tried again. */
  let failedAddress = $state<string | null>(null);
</script>

{#if photoAddress !== null && photoAddress !== failedAddress}
  <img
    src={photoAddress}
    alt=""
    draggable="false"
    class="absolute inset-0 size-full object-cover"
    onerror={() => (failedAddress = photoAddress)}
  />
{/if}
