// Firefox and WebKit, the engine of Safari, as the end-to-end tests start them (platforms.yml,
// DR-08.8), and the specs of what only Chromium has.
import { desktopChrome } from "./desktop-chrome";

/** The same page size as Chromium's, and each browser says what it is. */
const desktopPage = { ...desktopChrome, userAgent: undefined };

const desktopFirefox = {
  ...desktopPage,
  browserName: "firefox" as const,
  launchOptions: {
    // Firefox asks the person with a small menu before a page reads the clipboard, and Playwright has
    // no permission for it. A test reads it to see what was copied; the app itself never does.
    firefoxUserPrefs: {
      "dom.events.testing.asyncClipboard": true,
      // Firefox opens a downloaded WebP in a new tab unless the person set it to save the file, and
      // Playwright then hears of no download. Here it saves every kind of file.
      "browser.download.viewableInternally.enabledTypes": "",
    },
  },
};

const desktopWebKit = { ...desktopPage, browserName: "webkit" as const };

/**
 * The project of the browser that E2E_BROWSER names, if any: whoever runs the tests without it has
 * Chromium alone installed.
 */
export const otherBrowsers = [
  { name: "firefox", use: desktopFirefox },
  { name: "webkit", use: desktopWebKit },
].filter(({ name }) => name === process.env.E2E_BROWSER);

/**
 * Specs that only Chromium can run. A single test that needs something of Chromium's skips itself and
 * says why (e2e/browser-abilities.ts).
 */
export const specsOfChromiumAlone = [
  {
    // They start the browser with its WebMCP turned on, an argument no other browser knows.
    reason: "Only Chromium lets a page offer tools to an agent in the browser (WebMCP).",
    specNames: [
      "agent-open-schema",
      "agent-reading",
      "agent-suggest-changes",
      "agent-tools-both-names",
      "agent-tools-in-browser",
      "agent-tools-switch",
      "agent-tools-whole",
      "guided-tour-no-agent-tools",
    ],
  },
];

export const filesOfChromiumAlone = specsOfChromiumAlone.flatMap(({ specNames }) =>
  specNames.map((specName) => `**/${specName}.spec.ts`),
);
