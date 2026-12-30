// What a text could have done to a page that the app did not mean (DS-10.2, AI-01.8), wherever it shows.
import type { Page } from "@playwright/test";

/** Notes each dialog and each request to another origin. Call it before anything could cause one. */
export function followAttacks(
  page: Page,
  origin: string,
): { dialogs: string[]; foreignRequests: string[] } {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  const foreignRequests: string[] = [];
  page.on("request", (request) => {
    const { origin: requestOrigin, protocol } = new URL(request.url());
    if (protocol.startsWith("http") && requestOrigin !== origin) {
      foreignRequests.push(request.url());
    }
  });
  return { dialogs, foreignRequests };
}

/** Every element on the whole page that one of `attackTexts` made, or that has a script or address of it. */
export function readTracesOfAttacks(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter(
        (element) =>
          element.tagName === "IFRAME" ||
          (["SCRIPT", "STYLE"].includes(element.tagName) &&
            /alert\(1\)|other\.example/.test(element.textContent)) ||
          [...element.attributes].some(
            ({ name, value }) =>
              /^on/i.test(name) ||
              (name === "src" && value === "x") ||
              (["src", "srcdoc", "href", "action", "formaction"].includes(name) &&
                /^\s*(?:javascript|vbscript|data:text|blob|file):?|other\.example|alert\(1\)/i.test(
                  value,
                )),
          ),
      )
      .map((element) => element.outerHTML.slice(0, 200)),
  );
}
