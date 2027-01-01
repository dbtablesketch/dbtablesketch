<script lang="ts">
  // Help > About DBTableSketch (PG-10.3): the version, the channel, the license and links: what the
  // app is, what is new in it, the docs, the source code, and where a problem or a question goes.
  // With an address to support the project, a Donate button. Shared by the preview and the real
  // editor. The static build links its own source; server mode the shared link, which follows the
  // server's (SV-09.2, SV-09.3).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import HeartIcon from "@lucide/svelte/icons/heart";

  import {
    appChannel,
    appVersion,
    bugReportUrl,
    changelogUrl,
    docsUrl,
    isServerMode,
    questionsUrl,
    siteAddress,
    sourceCodeUrl,
  } from "#lib/app-info.ts";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { supportAddress, supportAddressOf } from "#lib/support-address.ts";

  let { isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void } =
    $props();

  const labels = messages.aboutDialog;
  const supportUrl = supportAddressOf(supportAddress);
  const links = $derived([
    { label: labels.website, url: siteAddress },
    { label: labels.changelog, url: changelogUrl },
    { label: labels.docs, url: docsUrl },
    { label: sourceLink.label, url: isServerMode ? sourceLink.url : sourceCodeUrl },
    { label: labels.bugReport, url: bugReportUrl },
    { label: labels.questions, url: questionsUrl },
  ]);
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground"
        >{labels.description}</Dialog.Description
      >
    </Dialog.Header>
    <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm" data-testid="about-details">
      <dt class="text-muted-foreground">{labels.version}</dt>
      <dd data-testid="about-version">{appVersion}</dd>
      <dt class="text-muted-foreground">{labels.channel}</dt>
      <dd data-testid="about-channel">{appChannel}</dd>
      <dt class="text-muted-foreground">{labels.license}</dt>
      <dd>{labels.licenseName}</dd>
    </dl>
    <!-- eslint-disable svelte/no-navigation-without-resolve -- external addresses -->
    <ul class="grid grid-cols-2 gap-x-6 gap-y-2 text-sm" aria-label={labels.links}>
      {#each links as link (link.label)}
        <li>
          <a
            class="underline underline-offset-4 hover:text-foreground"
            href={link.url}
            target="_blank"
            rel="noopener noreferrer">{link.label}</a
          >
        </li>
      {/each}
    </ul>
    {#if supportUrl !== null}
      <div
        class="flex items-center justify-between gap-4 border-t pt-4"
        data-testid="about-support"
      >
        <p class="text-sm text-muted-foreground">{labels.supportText}</p>
        <Button variant="outline" href={supportUrl} target="_blank" rel="noopener noreferrer">
          <HeartIcon aria-hidden="true" />
          {labels.support}
        </Button>
      </div>
    {/if}
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </Dialog.Content>
</Dialog.Root>
