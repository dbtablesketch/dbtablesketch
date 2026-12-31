<!--
  A message's text as elements (DS-10.1). Each element is written here, so nothing a message says
  becomes one by itself (DS-10.2). Long words break, and a wide code block scrolls inside.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { messageTextMessages } from "#lib/i18n/message-text-messages.ts";

  import MessageInline from "./message-inline.svelte";
  import type { MessageNode } from "./message-nodes.ts";
  import MessageText from "./message-text.svelte";

  type Props = {
    nodes: MessageNode[];
    /** What can be done with a code block, below it. */
    codeBlockActions?: Snippet<[code: string]>;
    /** Draws code inside a line in place of the usual element. */
    inlineCode?: Snippet<[code: string]>;
  };

  let { nodes, codeBlockActions, inlineCode }: Props = $props();
</script>

<div class="flex min-w-0 flex-col gap-2 text-sm wrap-anywhere">
  {#each nodes as node, index (index)}
    {#if node.type === "paragraph"}
      <p dir="auto" class="whitespace-pre-wrap">
        <MessageInline nodes={node.children} {inlineCode} />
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
      {#if codeBlockActions}
        <div class="-mt-1 flex justify-end">{@render codeBlockActions(node.text)}</div>
      {/if}
    {:else if node.type === "quote"}
      <blockquote dir="auto" class="border-s-2 ps-3 text-muted-foreground">
        <MessageText nodes={node.children} {codeBlockActions} {inlineCode} />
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
    <li dir="auto"><MessageText nodes={item} {codeBlockActions} {inlineCode} /></li>
  {/each}
{/snippet}
