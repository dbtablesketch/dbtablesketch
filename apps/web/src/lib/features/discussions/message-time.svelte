<!-- When something was written or done: how long ago, with the exact time in the tooltip. -->
<script lang="ts">
  import { describeExactMessageTime, describeMessageTime } from "./thread-times.ts";

  let { at, now }: { at: string; now: Date } = $props();
</script>

<time datetime={at} title={describeExactMessageTime(at)}>{describeMessageTime(at, now)}</time>
