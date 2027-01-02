// The whole way through with a provider nobody here wrote (TM-08.2, TM-10): Keycloak, with its own
// discovery document, keys, tokens, pages and sign-out (real-provider/keycloak-steps.ts).
import type { Page } from "@playwright/test";

import { member, openSignUpThroughApi, signedInUser, signUpMemberInPage } from "./account-steps";
import {
  connect,
  connection,
  continueWithExample,
  openAccountPage,
  problem,
  profile,
} from "./provider-steps";
import {
  clientSecret,
  designers,
  KeycloakAdmin,
  mary,
  noah,
  olga,
  passwordField,
  setUpWithKeycloak,
  signInOnKeycloakPage,
  test,
  type OfficePerson,
} from "./real-provider/keycloak-steps";
import { expect } from "./server-fixture";
import { inviteThroughApi, teamEmails } from "./team-invitation-steps";
import { createTeam } from "./team-steps";

type Account = { id: string; name: string; email: string; email_confirmed: boolean };

async function readAccount(page: Page): Promise<Account> {
  const answer = await page.request.get("/api/account");
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { user: Account }).user;
}

async function signOutHere(page: Page): Promise<void> {
  expect((await page.request.post("/api/auth/sign-out")).ok()).toBe(true);
}

/** Signs in from /login by a person Keycloak does not know in this browser yet. */
async function signInFirst(page: Page, origin: string, person: OfficePerson): Promise<void> {
  await page.goto("/login");
  await continueWithExample(page).click();
  await signInOnKeycloakPage(page, person);
  await expect(page).toHaveURL(`${origin}/`);
}

/** Signs in once more from /login, which Keycloak's own session answers without asking. */
async function signInOnceMore(page: Page, origin: string): Promise<void> {
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(page).toHaveURL(`${origin}/`);
}

test("TM-08.2 at Keycloak a first sign-in makes the account and opens the page asked for, and the next one finds it", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request, { sso_creates_accounts: true });
  await page.goto("/d/some-id");
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fd%2Fsome-id`);
  await continueWithExample(page).click();
  await signInOnKeycloakPage(page, noah);
  await expect(page).toHaveURL(`${server.origin}/d/some-id`);
  const account = await readAccount(page);
  expect(account).toMatchObject({ name: noah.name, email: noah.email, email_confirmed: true });

  await signOutHere(page);
  expect(await signedInUser(page)).toBeNull();
  await signInOnceMore(page, server.origin);
  expect((await readAccount(page)).id).toBe(account.id);
});

test("TM-08.4 at Keycloak somebody without an account is told how to connect one", async ({
  page,
  request,
}) => {
  await setUpWithKeycloak(request);
  await page.goto("/login");
  await continueWithExample(page).click();
  await signInOnKeycloakPage(page, noah);
  await expect(problem(page)).toContainText("This sign-in has no account here.");
  expect(await signedInUser(page)).toBeNull();
});

test("TM-08.5 an email Keycloak has not confirmed is not confirmed here", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request, { sso_creates_accounts: true });
  await signInFirst(page, server.origin, olga);
  expect(await readAccount(page)).toMatchObject({ email: olga.email, email_confirmed: false });
});

test("TM-08.5 at Keycloak an invitation makes the account and opens the team", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request);
  const { teamId, link } = await inviteThroughApi(request, noah.email);
  await page.goto(link);
  await continueWithExample(page).click();
  await signInOnKeycloakPage(page, noah);
  await expect(page).toHaveURL(`${server.origin}/?team=${teamId}`);
  expect(await teamEmails(request, teamId)).toContain(noah.email);
});

test("TM-08.6 TM-08.9 an account connects to Keycloak, signs in there, and signs out there too", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request);
  await openSignUpThroughApi(request, true);
  await signUpMemberInPage(page);
  await openAccountPage(page, member.email);
  await connect(page, member.password);
  await signInOnKeycloakPage(page, noah);
  await expect(page.getByTestId("provider-connection-notice")).toHaveText(
    "Your account is connected to Example.",
  );
  await signOutHere(page);
  await signInOnceMore(page, server.origin);
  // The account's own email, not the one Keycloak has.
  expect(await signedInUser(page)).toMatchObject({ email: member.email });

  await openAccountPage(page, member.email);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("link", { name: "Sign out of Example too" }).click();
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "You are logged out" })).toBeVisible();
  await page.goto("/login");
  await continueWithExample(page).click();
  await expect(passwordField(page), "Keycloak asks who it is again").toBeVisible();
});

test("TM-08.9 Keycloak asks for its password again before an account without one changes its email", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request, { sso_creates_accounts: true });
  await signInFirst(page, server.origin, olga);
  await openAccountPage(page, olga.email);
  await expect(connection(page)).toContainText("This is the only way you can sign in");
  await profile(page).getByLabel("Email", { exact: true }).fill("olga.lind@example.com");
  const save = profile(page).getByRole("button", { name: "Save" });
  await save.click();
  await page.getByRole("button", { name: "Sign in again at Example" }).click();
  await signInOnKeycloakPage(page, olga);
  await expect(page.getByTestId("profile-saved")).toHaveText(
    "Your changes are still here. Save them now.",
  );
  await save.click();
  await expect(page.getByTestId("profile-saved")).toHaveText("Profile saved.");
  expect(await signedInUser(page)).toMatchObject({ email: "olga.lind@example.com" });
});

test("TM-10.2 TM-10.3 a group of Keycloak puts its people into the team, and taking it away ends that", async ({
  page,
  request,
  server,
}) => {
  await setUpWithKeycloak(request, { sso_creates_accounts: true, sso_groups_claim: "groups" });
  const teamId = await createTeam(request, "Online shop");
  const added = await request.post(`/api/teams/${teamId}/claim-values`, {
    data: { value: designers, role: "member" },
  });
  expect(added.status()).toBe(201);
  const keycloakAdmin = await KeycloakAdmin.signIn(request);
  // A run of this test before this one may have ended in between.
  await keycloakAdmin.addToDesigners(mary);
  await signInFirst(page, server.origin, mary);
  expect(await teamEmails(request, teamId)).toContain(mary.email);

  await keycloakAdmin.removeFromDesigners(mary);
  await signOutHere(page);
  await signInOnceMore(page, server.origin);
  expect(await teamEmails(request, teamId)).not.toContain(mary.email);

  await keycloakAdmin.addToDesigners(mary);
  await signOutHere(page);
  await signInOnceMore(page, server.origin);
  expect(await teamEmails(request, teamId)).toContain(mary.email);
});

test.describe("with the log at trace", () => {
  test.use({ serverSettings: { DBTABLESKETCH_LOG_LEVEL: "trace" } });

  test("TM-08.3 a sign-in at Keycloak leaves none of its secrets in the log", async ({
    page,
    request,
    server,
  }) => {
    const secrets: Record<string, string> = {};
    page.on("request", (sent) => {
      for (const [name, value] of new URL(sent.url()).searchParams) {
        if (["state", "nonce", "code", "code_challenge", "session_state"].includes(name)) {
          secrets[name] = value;
        }
      }
    });
    page.on("response", (answer) => {
      if (new URL(answer.url()).origin === server.origin) {
        void answer.headersArray().then((headers) => {
          for (const { name, value } of headers) {
            const cookie = /^(dbtablesketch_\w+)=([^;]+)/.exec(value);
            if (name.toLowerCase() === "set-cookie" && cookie !== null) {
              secrets[`the cookie ${cookie[1]}`] = cookie[2] ?? "";
            }
          }
        });
      }
    });
    await setUpWithKeycloak(request, { sso_creates_accounts: true, sso_groups_claim: "groups" });
    await signInFirst(page, server.origin, noah);
    const keycloakAdmin = await KeycloakAdmin.signIn(request);
    secrets["the client secret"] = clientSecret();
    secrets["the subject"] = await keycloakAdmin.personId(noah);
    secrets["the email"] = noah.email;
    secrets["the name"] = noah.name;
    const wanted = ["state", "nonce", "code", "the cookie dbtablesketch_session"];
    await expect.poll(() => wanted.filter((name) => !secrets[name])).toEqual([]);

    // The request's line comes after its answer.
    const log = () => server.outputLines.join("\n");
    await expect.poll(() => log().includes("/api/auth/oidc/callback")).toBe(true);
    expect(/"level":"(TRACE|DEBUG)"/.test(log()), "the log goes below info").toBe(true);
    // Only the names: no message may print a secret.
    const written = Object.entries(secrets).filter(([, value]) => log().includes(value));
    expect(written.map(([name]) => name)).toEqual([]);
    // The start of every JSON Web Token, so of the ID token and the access token as well, and more of it
    // than the 8 letters by chance in the name of one of the app's files, which is in the log too.
    expect(/eyJ[\w-]{20}/.test(log()), "a token is in the log").toBe(false);
  });
});
