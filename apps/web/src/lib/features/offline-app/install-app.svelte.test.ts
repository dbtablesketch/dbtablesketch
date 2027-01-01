// Help > Install app (PG-18.6): there while the browser offers to install, and not in the installed app.
import { expect, test, vi } from "vitest";

import { InstallApp, installAppCommand, type InstallOffer } from "./install-app.svelte.ts";

/** A window whose page keeps the offer, as the script of the static build's page does. */
function windowWith({ isStandalone = false } = {}) {
  const installWindow = Object.assign(new EventTarget(), {
    keptInstallOffer: null as InstallOffer | null,
    matchMedia: (query: string) =>
      ({ matches: isStandalone && query === "(display-mode: standalone)" }) as MediaQueryList,
  });
  const tell = (eventName: string, offer: InstallOffer | null) => {
    installWindow.keptInstallOffer = offer;
    installWindow.dispatchEvent(new Event(eventName));
  };
  return { installWindow, tell };
}

function offerWith(prompt: () => Promise<unknown> = async () => ({ outcome: "accepted" })) {
  const promptCall = vi.fn(prompt);
  const offer: InstallOffer = Object.assign(new Event("beforeinstallprompt"), {
    prompt: promptCall,
  });
  return { offer, promptCall };
}

test("PG-18.6 an offer from before the editor opened, and one from after, show the entry", () => {
  const early = windowWith();
  early.installWindow.keptInstallOffer = offerWith().offer;
  const earlyApp = new InstallApp(early.installWindow);
  earlyApp.follow();
  expect(earlyApp.isOffered).toBe(true);

  const late = windowWith();
  const lateApp = new InstallApp(late.installWindow);
  const stopFollowing = lateApp.follow();
  expect(lateApp.isOffered).toBe(false);
  late.tell("beforeinstallprompt", offerWith().offer);
  expect(lateApp.isOffered).toBe(true);
  late.tell("appinstalled", null);
  expect(lateApp.isOffered).toBe(false);

  stopFollowing();
  late.tell("beforeinstallprompt", offerWith().offer);
  expect(lateApp.isOffered).toBe(false);
});

test("PG-18.6 the installed app's own window has no entry", () => {
  const { installWindow, tell } = windowWith({ isStandalone: true });
  const installApp = new InstallApp(installWindow);
  installApp.follow();
  tell("beforeinstallprompt", offerWith().offer);
  expect(installApp.isOffered).toBe(false);
});

test("PG-18.6 an offer is used once, also when the browser refuses, and a new one shows the entry again", async () => {
  const { installWindow, tell } = windowWith();
  const installApp = new InstallApp(installWindow);
  installApp.follow();
  const { offer, promptCall } = offerWith(() => Promise.reject(new DOMException("No click")));
  tell("beforeinstallprompt", offer);
  const command = installAppCommand(installApp);
  expect(command.isOffered?.()).toBe(true);
  expect(promptCall).not.toHaveBeenCalled();

  await installApp.install();
  await installApp.install();
  expect(promptCall).toHaveBeenCalledOnce();
  expect(command.isOffered?.()).toBe(false);
  expect(installWindow.keptInstallOffer).toBeNull();

  tell("beforeinstallprompt", offerWith().offer);
  expect(command.isOffered?.()).toBe(true);
});
