// What an editor's address asks it to show once: a table on the canvas (DC-07.3, CO-16.2) or a discussion
// (DS-02.5). It is shown whether the editor was open before or opens with the address, and taken off the
// address, so a reload or Back leaves what shows alone.
import { tick, untrack } from "svelte";

import { replaceState } from "$app/navigation";
import { page } from "$app/state";

/** What an address asks for, and the address without it; null when it asks for nothing. */
export type TakeAsked<Asked> = (href: string) => { asked: Asked; address: URL } | null;

/**
 * Called while an editor is made: shows what its address asks for, now and each time another address
 * leads to it. `isReady` says that the editor shows and has the diagram.
 */
export function followAskedAddress<Asked>({
  isReady,
  take,
  show,
}: {
  isReady: () => boolean;
  take: TakeAsked<Asked>;
  show: (asked: Asked) => void;
}): void {
  let lastAddress: typeof page.url | null = null;

  async function showOnce(asked: Asked) {
    await tick();
    // Read again, since something else may have been taken off it meanwhile.
    const address = take(location.href)?.address;
    if (address !== undefined) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      void replaceState(address, page.state);
    }
    // The canvas learns its size and starts its view in the frame after the one that shows it, and the
    // router moves the focus when it is done.
    requestAnimationFrame(() => requestAnimationFrame(() => show(asked)));
  }

  $effect(() => {
    const pageAddress = page.url;
    if (!isReady() || pageAddress === lastAddress) {
      return;
    }
    lastAddress = pageAddress;
    // The browser's address, since `page.url` keeps what was taken off it.
    const taken = take(location.href);
    if (taken !== null) {
      untrack(() => void showOnce(taken.asked));
    }
  });
}
