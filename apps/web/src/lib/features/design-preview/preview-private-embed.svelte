<script lang="ts">
  // The embed of a private diagram and its window in the design preview (SH-05): the app's own pages
  // on sample answers. No window opens, and nothing is asked of a server.
  import { resolve } from "$app/paths";

  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import ConnectEmbedView from "#lib/features/sharing/connect-embed-view.svelte";
  import { ConnectEmbed } from "#lib/features/sharing/connect-embed.svelte.ts";
  import PrivateEmbedView from "#lib/features/sharing/private-embed-view.svelte";
  import { PrivateEmbed } from "#lib/features/sharing/private-embed.svelte.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import type { EmbeddedDiagramAnswer } from "#lib/server-api/embed-client.ts";
  import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";

  import { documentFromSample } from "./preview-document.ts";
  import { previewSampleFor } from "./preview-samples.ts";

  let { viewName }: { viewName: string } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const isWindow = openedView.startsWith("window-") && openedView !== "window-blocked";
  const sampleId = "online-shop";

  /** The sample never changes, so every later check finds nothing new. */
  async function readSample(
    _token: string,
    entityTag: string | null,
  ): Promise<EmbeddedDiagramAnswer> {
    if (openedView === "no-access") {
      return { kind: "no_access" };
    }
    if (entityTag !== null) {
      return { kind: "unchanged" };
    }
    const identity = { id: sampleId, name: sampleDiagramName(sampleId) ?? sampleId };
    const bytes = documentBytes(documentFromSample(previewSampleFor(sampleId), identity));
    return { kind: "diagram", entityTag: "sample", diagramId: sampleId, bytes };
  }

  /** The window's token, or what the server answers in the states that show a refusal. */
  async function createToken(): Promise<string> {
    if (openedView === "window-connecting") {
      return new Promise(() => undefined);
    }
    if (openedView === "window-no-access") {
      throw new AuthRequestError({ code: "not_found", message: "", status: 404 });
    }
    if (openedView === "window-not-connected") {
      const message = sharingMessages.unreachable;
      throw new AuthRequestError({ code: "unreachable", message, status: 0 });
    }
    return "preview";
  }

  const embed = new PrivateEmbed({
    diagramId: sampleId,
    origin: window.location.origin,
    openWindow: () =>
      openedView === "window-blocked"
        ? null
        : { closed: false, focus: () => undefined, close: () => undefined },
    read: readSample,
  });
  const connection = new ConnectEmbed({
    diagramId: sampleId,
    origin: window.location.origin,
    opener: openedView === "window-opened-alone" ? null : { postMessage: () => undefined },
    createToken,
    goToSignIn: () => undefined,
    closeWindow: () => undefined,
  });

  if (isWindow) {
    void connection.connect();
  } else if (openedView === "connecting" || openedView === "window-blocked") {
    embed.signIn();
  } else if (openedView === "no-access" || openedView === "shown") {
    embed.takeToken("preview");
  }
</script>

{#if isWindow}
  <ConnectEmbedView {connection} onClose={() => undefined} />
{:else}
  <PrivateEmbedView {embed} editorAddress={resolve("/d/[id]", { id: sampleId })} />
{/if}
