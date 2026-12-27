<script lang="ts">
  // `/connect-embed?diagram_id=<id>` on a server (SH-05.3). The server sends a signed-out visitor to
  // /login first, which leads back here; the window keeps its opener on the way.
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { EmbedClient } from "#lib/server-api/embed-client.ts";

  import ConnectEmbedView from "./connect-embed-view.svelte";
  import { ConnectEmbed } from "./connect-embed.svelte.ts";

  const client = new EmbedClient(sharingMessages);

  const connection = new ConnectEmbed({
    diagramId: page.url.searchParams.get("diagram_id"),
    origin: window.location.origin,
    opener: window.opener as Window | null,
    createToken: (diagramId) => client.createToken(diagramId),
    goToSignIn: () => {
      const next = encodeURIComponent(`${page.url.pathname}${page.url.search}`);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved sign-in page with a query
      void goto(`${resolve("/login")}?next=${next}`, { replaceState: true });
    },
    closeWindow: () => window.close(),
  });

  onMount(() => void connection.connect());
</script>

<ConnectEmbedView {connection} onClose={() => window.close()} />
