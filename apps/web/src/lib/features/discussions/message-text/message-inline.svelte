<!-- The inside of a paragraph: text, bold, italic, code, links, mentions and line breaks (DS-10.1, DS-09.1). -->
<script lang="ts">
  import MessageInline from "./message-inline.svelte";
  import type { InlineNode } from "./message-nodes.ts";

  type Props = {
    nodes: InlineNode[];
  };

  let { nodes }: Props = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- addresses outside the app -->
{#each nodes as node, index (index)}{#if node.type === "text"}{node.text}{:else if node.type === "break"}<br
    />{:else if node.type === "bold"}<strong class="font-semibold"
      ><MessageInline nodes={node.children} /></strong
    >{:else if node.type === "italic"}<em><MessageInline nodes={node.children} /></em
    >{:else if node.type === "code"}<code class="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs"
      >{node.text}</code
    >{:else if node.type === "mention"}<bdi
      class="rounded-sm px-0.5 font-medium {node.isReader
        ? 'bg-blueprint text-background'
        : 'bg-blueprint-soft text-foreground'}"
      data-mention={node.isReader ? "reader" : "other"}>@{node.name}</bdi
    >{:else if node.type === "link"}<a
      href={node.address}
      title={node.address}
      target="_blank"
      rel="noopener noreferrer nofollow"
      class="text-blueprint underline underline-offset-4"><MessageInline nodes={node.children} /></a
    >{/if}{/each}
