// What the message about a new version (PG-18.4) has to know of the page it is on. The editor says
// it here, since the message's own code loads only once the page is idle.
class OpenPage {
  /** Whether nothing may come over the page, as while presenting or in the guided tour. */
  isMessageHeld = $state(false);
  /** Keeps what is not saved; false when the browser did not store it. Null without such a thing. */
  prepareForReload: (() => Promise<boolean>) | null = null;
}

export const openPage = new OpenPage();
