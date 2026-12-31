<script lang="ts" module>
  export type AvatarSize = "small" | "medium" | "large";
</script>

<script lang="ts">
  // A person's avatar wherever one stands (AC-07.6): the photo over the initials, which stay without a
  // photo and when it cannot be loaded. It is hidden from screen readers: the person's name stands beside
  // it, or in the label of the button it is in.
  import { initials as initialsOf } from "#lib/features/presence/initials.ts";
  import { personSurfaceStyle } from "#lib/features/presence/person-colors.ts";

  type Props = {
    /** Empty for somebody without a name, who gets a sign instead of initials. */
    name: string;
    /** For a `name` that is a word such as "Somebody"; else they come from the name. */
    initials?: string;
    /** The person's color in an open diagram (RT-02.9); without one it has the app's own. */
    colorNumber?: number;
    /** Null without a photo. */
    photoAddress: string | null;
    size: AvatarSize;
  };

  let { name, initials = initialsOf(name), colorNumber, photoAddress, size }: Props = $props();

  const sizeClasses: Record<AvatarSize, string> = {
    small: "size-6 text-[10px] leading-none",
    medium: "size-8 text-xs",
    large: "size-20 text-2xl",
  };

  /** Kept by its address, so that a new photo is tried again. */
  let failedAddress = $state<string | null>(null);
  const isPhotoShown = $derived(photoAddress !== null && photoAddress !== failedAddress);
</script>

<span
  aria-hidden="true"
  class={[
    "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none",
    sizeClasses[size],
    colorNumber === undefined && "bg-blueprint-soft text-blueprint",
  ]}
  style={colorNumber === undefined ? undefined : personSurfaceStyle(colorNumber)}
>
  {initials}
  {#if isPhotoShown}
    <img
      src={photoAddress}
      alt=""
      draggable="false"
      class="absolute inset-0 size-full object-cover"
      onerror={() => (failedAddress = photoAddress)}
    />
  {/if}
</span>
