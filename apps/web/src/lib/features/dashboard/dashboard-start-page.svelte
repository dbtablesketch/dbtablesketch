<script lang="ts">
  // The start page on a server (DM-01): the signed-in user's dashboard, with the launchpad for a
  // new diagram (DM-07) and for a file dropped on the page (DM-07.5). It never asks where new
  // diagrams are saved: the server is the only place (D2 of the server-saving plan). All diagrams
  // or Favorites comes from the URL (DM-10.3), and so does the place, Personal, a team or Shared with
  // me, and an open folder of the place (DM-02.4); `/` alone opens the place used last (DM-06.1).
  import UserCogIcon from "@lucide/svelte/icons/user-cog";
  import type { Dialect } from "@dbtablesketch/core-protocol";

  import { onDestroy } from "svelte";

  import { afterNavigate, goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { listPlaceOfDiagram } from "#lib/features/diagrams/account-places.ts";
  import {
    createServerDiagram,
    createServerDiagramFromFile,
  } from "#lib/features/diagrams/create-new-diagram.ts";
  import {
    lastDiagramId,
    noteUnchangedTemplateDiagram,
  } from "#lib/features/diagrams/last-diagram.ts";
  import LaunchpadDialog, {
    type DiagramStart,
    type LaunchpadChoice,
  } from "#lib/features/diagrams/launchpad-dialog.svelte";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { usePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { followStartPageArrival } from "#lib/features/diagrams/start-page-arrival.svelte.ts";
  import StartPageFrame from "#lib/features/diagrams/start-page-frame.svelte";
  import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import NewTeamDialog from "#lib/features/teams/new-team-dialog.svelte";
  import { TeamListState } from "#lib/features/teams/team-list-state.svelte.ts";
  import { createDiagramFromTemplate } from "#lib/features/templates/create-diagram-from-template.ts";
  import type { DiagramTemplate } from "#lib/features/templates/diagram-templates.ts";
  import TemplatePlaceDialog from "#lib/features/templates/template-place-dialog.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { folderMessages } from "#lib/i18n/folder-messages.ts";
  import { FoldersClient } from "#lib/server-api/folders-client.ts";
  import { TeamsClient, type Team } from "#lib/server-api/teams-client.ts";
  import {
    personalPlace,
    placeOfTeam,
    rememberedPlace,
    rememberPlace,
    type AccountPlace,
    type AccountPlaceChoices,
  } from "#lib/storage/account-place.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { isImportedFileName } from "#lib/storage/imported-files.ts";
  import type { ServerStorage } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import DashboardPage from "./dashboard-page.svelte";
  import { provideDashboardState, urlForView, viewFromUrl } from "./dashboard-state.svelte.ts";
  import { FoldersState } from "./folders-state.svelte.ts";
  import {
    addressOfFolder,
    addressOfPlace,
    addressToCorrect,
    folderOfAddress,
    placeOfAddress,
  } from "./place-address.ts";
  import PlaceSwitcher from "./place-switcher.svelte";

  let { serverStorage }: { serverStorage: ServerStorage } = $props();

  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const pendingImports = usePendingImportHandOff();
  const foldersClient = new FoldersClient(messages.accountPages);
  const folders = new FoldersState(
    {
      listFolders: (folderPlace) => foldersClient.listFolders(folderPlace),
      createFolder: (folderPlace, name) => foldersClient.createFolder(folderPlace, name),
      renameFolder: (folderPlace, folderId, name) =>
        foldersClient.renameFolder(folderPlace, folderId, name),
      deleteFolder: (folderPlace, folderId) => foldersClient.deleteFolder(folderPlace, folderId),
      putDiagramInFolder: (diagramId, folderId) =>
        foldersClient.putDiagramInFolder(diagramId, folderId),
      onDeleted: (folder, wasOpen) => {
        dashboard.forgetFolder(folder.id);
        if (wasOpen) {
          leaveDeletedFolder();
        }
      },
      onSignedOut: () => void goToSignIn(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  // svelte-ignore state_referenced_locally
  const dashboard = provideDashboardState(serverStorage, undefined, folders);
  const savingPreferences = new SavingPreferences();

  let isNewDiagramOpen = $state(false);
  /** The launchpad's start and file when a file was dropped on the page (DM-07.5). */
  let launchpadStart = $state<{ start: DiagramStart; file: OpenedFile | null }>({
    start: "empty",
    file: null,
  });

  const teamsClient = new TeamsClient(messages.accountPages);
  const teamList = new TeamListState(
    {
      listTeams: () => teamsClient.listTeams(),
      createTeam: (name) => teamsClient.createTeam(name),
      onCreated: openNewTeam,
      onSignedOut: () => void goToSignIn(),
    },
    messages.accountPages.unexpectedAnswer,
  );
  /** The newest read of the teams, which a chosen template waits for. */
  let teamsLoading = teamList.load();
  const teams = $derived(teamList.view.kind === "ready" ? teamList.view.teams : []);
  /** The place shown is chosen first where a new diagram is made (DM-06.3). */
  const accountPlaces: AccountPlaceChoices = $derived({
    teams,
    firstTeamId: dashboard.place.kind === "team" ? dashboard.place.teamId : null,
  });
  let isNewTeamOpen = $state(false);

  /** Whether the app was entered at an address that names a place, which then stays (DM-06.1). */
  let isPlaceEntered = false;
  /** Counts the places opened, so only the newest one goes into the address. */
  let openedPlaceCount = 0;
  onDestroy(() => (openedPlaceCount += 1));

  /** This page's address; `page.url` misses what `replaceState` changed in it. */
  const currentAddress = () => new URL(window.location.href);

  // DM-10.3 and DM-06.1: the view and the place come from the URL, so a reload, Back and Forward keep
  // them. Registered before the arrival's own, so both are chosen first.
  afterNavigate(({ type }) => {
    const address = currentAddress();
    dashboard.chooseView(viewFromUrl(address), folderOfAddress(address));
    const namedPlace = placeOfAddress(address);
    if (type === "enter") {
      isPlaceEntered = namedPlace !== null;
    }
    // An address in the history without a place was Personal's: the place opened gets into it.
    void openPlace(
      namedPlace ?? (type === "popstate" ? personalPlace : rememberedPlace()),
      address,
    );
  });

  /**
   * Shows the place, then says in the address which one it is: the asked one can be gone, and so can
   * the folder.
   */
  async function openPlace(asked: AccountPlace, askedAddress: URL) {
    openedPlaceCount += 1;
    const openedPlaceNumber = openedPlaceCount;
    await dashboard.openPlace(asked);
    await folders.whenRead();
    if (openedPlaceNumber !== openedPlaceCount) {
      return;
    }
    const corrected = addressToCorrect(askedAddress, currentAddress(), dashboard.place, {
      isFolderGone: folders.status === "ready" && folders.openFolder === null,
    });
    if (corrected !== null) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      await replaceState(corrected, page.state);
    }
  }

  /** The switcher's choice, with all its diagrams. */
  function choosePlace(chosen: AccountPlace) {
    // Personal's address is the one that opens the place used last.
    rememberPlace(chosen);
    const placeAddress = addressOfPlace(chosen, currentAddress());
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    void goto(urlForView("all", placeAddress), { reset: false });
  }

  /** The address of a folder of the place shown, without anything else; of the place for null. */
  function pathOfFolder(folderId: string | null): string {
    const home = new URL(resolve("/"), window.location.origin);
    const { pathname, search } = addressOfFolder(folderId, addressOfPlace(dashboard.place, home));
    return `${pathname}${search}`;
  }

  /** The way to a diagram's new place (DM-06.4), from whichever page its message is still on. */
  function showPlace(shown: AccountPlace) {
    rememberPlace(shown);
    const home = new URL(resolve("/"), window.location.origin);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- built from resolve("/") above
    void goto(addressOfPlace(shown, home), { reset: false });
  }

  /** Back never leads to the deleted folder. */
  function leaveDeletedFolder() {
    dashboard.rememberShownPlace();
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    void goto(pathOfFolder(null), { replaceState: true, reset: false });
  }

  /**
   * Puts a diagram just made into the open folder when it is of the same place (DM-02.4), and answers
   * the folder it is in. A folder that does not take it is said, and the diagram is there all the same.
   */
  async function putInOpenFolder(diagramId: string, teamId: string | null): Promise<string | null> {
    const folder = folders.openFolderFor(teamId);
    if (folder === null) {
      return null;
    }
    const problem = await folders.putDiagram(diagramId, folder);
    if (problem !== null) {
      toast.error(folderMessages.notInFolder(folder.name), { description: problem });
      return null;
    }
    return folder.id;
  }

  function openNewTeam(team: Team) {
    teamList.add(team);
    isNewTeamOpen = false;
    choosePlace(placeOfTeam(team.id));
  }

  function askForPlaces() {
    void dashboard.askForShared();
    if (teamList.view.kind === "failed") {
      teamsLoading = teamList.load();
    }
  }

  const arrival = followStartPageArrival({
    place,
    handOff,
    pendingImports,
    openNewDiagramDialog: openLaunchpad,
    startDiagram: startDiagramFromDriverLink,
    isReopenLastDiagramOn: () => savingPreferences.isReopenLastDiagramOn && !isPlaceEntered,
    // The dashboard's one request (DM-01.1).
    listedDiagramIds: async () => {
      await dashboard.loadOnce();
      const listedIds = dashboard.diagrams.map((diagram) => diagram.id);
      const lastId = lastDiagramId(place);
      if (lastId === null || listedIds.includes(lastId)) {
        return listedIds;
      }
      // The diagram open last can be in another place than the one shown.
      const otherDiagrams = await listPlaceOfDiagram(serverStorage, lastId).catch(() => []);
      return [...listedIds, ...otherDiagrams.map((diagram) => diagram.id)];
    },
  });

  /**
   * A driver link creates the diagram on the server with the default name, in Personal: nothing goes
   * into a team without the question where.
   */
  async function startDiagramFromDriverLink(dialect: Dialect) {
    try {
      const diagramId = await createServerDiagram({
        diagramName: messages.newDiagramDialog.defaultName,
        dialect,
        startSession: startShortSession,
        storage: serverStorage,
        now: currentTimeIso,
      });
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      await goto(place.diagramPath(diagramId), { replaceState: true });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    }
  }

  /**
   * Server mode's Create (DM-07.2 to DM-07.4, DM-07.6): Empty and Import SQL create the empty
   * diagram on the server, Import SQL leaving the Import dialog (with a dropped file) for the
   * editor; Open a file creates the file's document as it is. Then the editor opens. A failure
   * answers its reason, which the launchpad shows with the values kept.
   */
  async function createOnServer(choice: LaunchpadChoice): Promise<string | null> {
    let diagramId: string;
    const storage = serverStorage.creatingIn(choice.teamId);
    try {
      diagramId =
        choice.start === "open_file" && choice.file
          ? await createServerDiagramFromFile({ file: choice.file, storage })
          : await createServerDiagram({
              diagramName: choice.diagramName,
              dialect: choice.dialect,
              startSession: startShortSession,
              storage,
              now: currentTimeIso,
            });
    } catch (error) {
      return (error as Error).message;
    }
    await putInOpenFolder(diagramId, choice.teamId);
    if (choice.start === "import_sql") {
      pendingImports.put(diagramId, { file: choice.file });
    }
    isNewDiagramOpen = false;
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    await goto(place.diagramPath(diagramId));
    return null;
  }

  /** The template whose diagram waits for the question where (TP-01.7). */
  let templateToPlace = $state.raw<DiagramTemplate | null>(null);

  /**
   * The person's teams once they are read, asked again after a failure; null when the server gave
   * none, which a message then says, since nothing is created without knowing whether to ask.
   */
  async function readTeams(): Promise<readonly Team[] | null> {
    await teamsLoading;
    if (teamList.view.kind === "failed") {
      teamsLoading = teamList.load();
      await teamsLoading;
    }
    const view = teamList.view;
    if (view.kind === "failed") {
      toast.error(messages.newDiagramDialog.notCreated, { description: view.reason });
    }
    return view.kind === "ready" ? view.teams : null;
  }

  /** A chosen template (TP-01.7): one click makes it in Personal, and a person in a team is asked. */
  async function openTemplate(template: DiagramTemplate) {
    const teamsOfPerson = await readTeams();
    if (teamsOfPerson === null) {
      return;
    }
    if (teamsOfPerson.length > 0) {
      templateToPlace = template;
      return;
    }
    const problem = await createFromTemplate(template, null);
    if (problem !== null) {
      toast.error(messages.newDiagramDialog.notCreated, { description: problem });
    }
  }

  /** Creates the template's diagram on the server and opens it; answers why it was not created. */
  async function createFromTemplate(
    template: DiagramTemplate,
    teamId: string | null,
  ): Promise<string | null> {
    const storage = serverStorage.creatingIn(teamId);
    let diagramId: string;
    try {
      diagramId = await createDiagramFromTemplate({
        template,
        save: (id, bytes, summary) => storage.save(id, bytes, summary),
        now: currentTimeIso,
      });
    } catch (error) {
      return (error as Error).message;
    }
    await putInOpenFolder(diagramId, teamId);
    noteUnchangedTemplateDiagram(diagramId, place);
    templateToPlace = null;
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    await goto(place.diagramPath(diagramId));
    return null;
  }

  /** Opens the launchpad with Empty, as the New diagram button and `?new` do. */
  function openLaunchpad() {
    launchpadStart = { start: "empty", file: null };
    isNewDiagramOpen = true;
  }

  /** The first-use state's Import (DM-01.4): the launchpad with Import SQL chosen. */
  function openLaunchpadForImport() {
    launchpadStart = { start: "import_sql", file: null };
    isNewDiagramOpen = true;
  }

  /**
   * Server mode's drop (DM-07.5): an SQL, DBML or schema.rb file opens the launchpad with
   * Import and the file, which then waits in the editor's Import dialog; any other file with Open a file and the file,
   * which the launchpad checks.
   */
  function openLaunchpadWithFile(file: OpenedFile | null) {
    if (!file) {
      return;
    }
    launchpadStart = { start: isImportedFileName(file.name) ? "import_sql" : "open_file", file };
    isNewDiagramOpen = true;
  }

  /** Open file's choice opens in the editor (PG-09.1). */
  function openFile(file: OpenedFile | null) {
    void openFileInEditor(file, { handOff, startSession: startShortSession, place });
  }
</script>

<StartPageFrame
  {arrival}
  placeLine={messages.diagramsStoredOnServer}
  onNewDiagram={openLaunchpad}
  onFileChosen={openFile}
  onFileDropped={openLaunchpadWithFile}
  onTemplateChosen={openTemplate}
>
  {#snippet barButton()}
    <!-- The account and instance settings (SV-05.1). Preferences, which holds only View here, opens
         from the editor's File menu (D2). -->
    <Button variant="ghost" size="sm" href={resolve("/settings")}>
      <UserCogIcon aria-hidden="true" />{messages.settingsPages.open}
    </Button>
  {/snippet}
  <div class="mb-4">
    <PlaceSwitcher
      place={dashboard.place}
      {teams}
      hasShared={dashboard.hasShared}
      onChoose={choosePlace}
      onNewTeam={() => (isNewTeamOpen = true)}
      onOpen={askForPlaces}
    />
  </div>
  <DashboardPage
    storage={serverStorage}
    {accountPlaces}
    startSession={startShortSession}
    onNewDiagram={openLaunchpad}
    onImport={openLaunchpadForImport}
    {pathOfFolder}
    onDiagramMade={putInOpenFolder}
    {teams}
    onShowPlace={showPlace}
    onSignedOut={() => void goToSignIn()}
  />
</StartPageFrame>

<!-- The launchpad (DM-07): the server is the only place, so it asks how to start instead. -->
<LaunchpadDialog
  isOpen={isNewDiagramOpen}
  onClose={() => (isNewDiagramOpen = false)}
  onCreate={createOnServer}
  initialStart={launchpadStart.start}
  initialFile={launchpadStart.file}
  {accountPlaces}
/>

<TemplatePlaceDialog
  template={templateToPlace}
  {accountPlaces}
  onClose={() => (templateToPlace = null)}
  onCreate={createFromTemplate}
/>

<NewTeamDialog listState={teamList} bind:isOpen={isNewTeamOpen} />
