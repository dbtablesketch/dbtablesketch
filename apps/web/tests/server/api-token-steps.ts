// Shared steps of the tests about API tokens (AP-01). No assertion prints a token.
import type { APIRequestContext, Page } from "@playwright/test";

import { expect } from "./server-fixture";

export const dialog = (page: Page) => page.getByRole("dialog");
export const newToken = (page: Page) => page.getByRole("button", { name: "New token" });
export const tokenRows = (page: Page) =>
  page.getByRole("list", { name: "API tokens" }).getByRole("listitem");
export const tokenRow = (page: Page, name: string) => tokenRows(page).filter({ hasText: name });
export const issuedToken = (page: Page) => dialog(page).getByLabel("Token", { exact: true });

/** What `/v1` answers a program with this token; the cookie of the page is not sent. */
export async function answerForProgram(
  origin: string,
  tokenText: string,
  path = "/v1/diagrams",
): Promise<{ status: number; body: unknown }> {
  const answer = await fetch(`${origin}${path}`, {
    headers: { Authorization: `Bearer ${tokenText}` },
  });
  return { status: answer.status, body: await answer.json() };
}

/** What `/v1` answers a program that sends this body to make a diagram, with a key to ask again. */
export async function sendNewDiagram(
  origin: string,
  tokenText: string,
  body: unknown,
  idempotencyKey: string,
): Promise<{ status: number; location: string | null; body: unknown }> {
  const answer = await fetch(`${origin}/v1/diagrams`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tokenText}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
  });
  return {
    status: answer.status,
    location: answer.headers.get("Location"),
    body: await answer.json(),
  };
}

export async function statusForProgram(origin: string, tokenText: string): Promise<number> {
  return (await answerForProgram(origin, tokenText)).status;
}

/** Makes a token in the open page, whose dialog then shows it. */
export async function makeToken(
  page: Page,
  name: string,
  password: string,
  placeName = "Personal",
  scopeName: "Read" | "Read and write" = "Read",
): Promise<string> {
  await newToken(page).click();
  await dialog(page).getByLabel("Name").fill(name);
  await dialog(page).getByLabel("Place").selectOption({ label: placeName });
  await dialog(page).getByRole("radio", { name: scopeName, exact: true }).check();
  await dialog(page).getByLabel("Your password").fill(password);
  await dialog(page).getByRole("button", { name: "Make token" }).click();
  await expect(issuedToken(page)).toBeVisible();
  return issuedToken(page).inputValue();
}

/** Makes a token for a team, or without one for Personal, with the cookie of the person it acts for. */
async function makeTokenThroughApi(
  request: APIRequestContext,
  teamId: string | null,
  name: string,
  password: string,
  scope: "read" | "read_write",
): Promise<string> {
  const made = await request.post("/api/account/tokens", {
    data: {
      name,
      team_id: teamId,
      scope,
      expires_in_days: 90,
      current_password: password,
    },
  });
  expect(made.status()).toBe(201);
  return ((await made.json()) as { token: string }).token;
}

/** Makes a token for a team with the cookie of the person it acts for. */
export function makeTeamTokenThroughApi(
  request: APIRequestContext,
  teamId: string,
  name: string,
  password: string,
  scope: "read" | "read_write" = "read",
): Promise<string> {
  return makeTokenThroughApi(request, teamId, name, password, scope);
}

/** Makes a token for a person's own diagrams with their cookie. */
export function makePersonalTokenThroughApi(
  request: APIRequestContext,
  name: string,
  password: string,
  scope: "read" | "read_write" = "read",
): Promise<string> {
  return makeTokenThroughApi(request, null, name, password, scope);
}

/** Waits until nothing fades any more, which has too little contrast until then. */
export async function waitUntilStill(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.getAnimations().every((animation) => animation.playState === "finished"),
      ),
    )
    .toBe(true);
}
