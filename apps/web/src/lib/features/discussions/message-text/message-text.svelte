<!--
  A message's text as elements (DS-10.1). Each element is written here, so nothing a message says
  becomes one by itself (DS-10.2). Long words break, and a wide code block scrolls inside.
-->
<script lang="ts">
  import { messageTextMessages } from "#lib/i18n/message-text-messages.ts";

  import MessageInline from "./message-inline.svelte";
  import type { MessageNode } from "./message-nodes.ts";
  import MessageText from "./message-text.svelte";

  type Props = {
    nodes: MessageNode[];
  };

  let { nodes }: Props = $props();
</script>

<div class="flex min-w-0 flex-col gap-2 text-sm wrap-anywhere">
  {#each nodes as node, index (index)}
    {#if node.type === "paragraph"}
      <p dir="auto" class="whitespace-pre-wrap">
        <MessageInline nodes={node.children} />
      </p>
    {:else if node.type === "codeBlock"}
      <!-- A wide one scrolls, so the keyboard has to reach it. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre
        dir="auto"
        role="group"
        aria-label={messageTextMessages.codeBlock}
        tabindex="0"
        class="overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs wrap-normal focus-visible:outline-2 focus-visible:outline-ring"><code
          >{node.text}</code
        ></pre>
    {:else if node.type === "quote"}
      <blockquote dir="auto" class="border-s-2 ps-3 text-muted-foreground">
        <MessageText nodes={node.children} />
      </blockquote>
    {:else if node.type === "list" && node.start !== null}
      <ol dir="auto" start={node.start} class="list-decimal ps-6">
        {@render listItems(node.items)}
      </ol>
    {:else if node.type === "list"}
      <ul dir="auto" class="list-disc ps-6">
        {@render listItems(node.items)}
      </ul>
    {/if}
  {/each}
</div>

{#snippet listItems(items: MessageNode[][])}
  {#each items as item, index (index)}
    <li dir="auto"><MessageText nodes={item} /></li>
  {/each}
{/snippet}
