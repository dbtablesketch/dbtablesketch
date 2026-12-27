<script lang="ts">
  // `/embed/d/<diagram id>` on a server (SH-05.2): the embed with the server's client and a real window.
  import { resolve } from "$app/paths";

  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { EmbedClient } from "#lib/server-api/embed-client.ts";

  import PrivateEmbedView from "./private-embed-view.svelte";
  import { PrivateEmbed } from "./private-embed.svelte.ts";

  let { diagramId }: { diagramId: string } = $props();

  const client = new EmbedClient(sharingMessages);
  // The page is made anew for each diagram (its route's key).
  // svelte-ignore state_referenced_locally
  const openedId = diagramId;

  const embed = new PrivateEmbed({
    diagramId: openedId,
    origin: window.location.origin,
    // Without a name, since two embeds in one page would share a window that has one.
    openWindow: () =>
      window.open(
        `${resolve("/connect-embed")}?diagram_id=${encodeURIComponent(openedId)}`,
        "_blank",
        "popup,width=480,height=720",
      ),
    read: (token, entityTag) => client.readDiagram(openedId, token, entityTag),
  });
</script>

<PrivateEmbedView {embed} editorAddress={resolve("/d/[id]", { id: openedId })} />
