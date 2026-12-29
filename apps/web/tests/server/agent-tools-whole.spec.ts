// An agent's whole way on the server build (MC-08.1), against the real binary: the server has nothing
// of it before the person saves.
import { browserWithTools } from "../e2e/agent-tools-pages";
import { designWithAnAgent } from "../e2e/agent-tools-whole-steps";
import { setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

test("MC-08.1 signed in, an agent designs a schema with the person, who saves it", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await designWithAnAgent(page, "/");
  const storedDiagrams = async () => {
    const answer = await page.request.get("/api/diagrams");
    expect(answer.status()).toBe(200);
    return (await answer.json()) as { id: string }[];
  };
  expect(await storedDiagrams()).toEqual([]);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  const [stored] = await storedDiagrams();
  const document = await page.request.get(`/api/diagrams/${stored!.id}`);
  expect(await document.text()).toContain('"articles"');
});

test("MC-08.1 signed out, the same way works in the playground", async ({ page, request }) => {
  await setUpThroughApi(request);
  await designWithAnAgent(page, "/draw");
  await expect(page).toHaveURL(/\/draw\/d\/[^/?#]+$/);
});
