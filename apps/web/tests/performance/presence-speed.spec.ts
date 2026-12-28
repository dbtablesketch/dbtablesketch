// Twenty people in one diagram cost nobody their editor (RT-02.7), on the server build against the real
// binary, as in live-speed.spec.ts. The page is one of them. The other 19 have an account and a
// connection each, which are made outside the browser. Either measurement may be made once more when
// a task is too long.
import type { Page } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { codeText, pasteCode, putCursorBehind, showView, wholeCode } from "../e2e/code-mode-pages";
import { member, openSignUpThroughApi, setUpThroughApi } from "../server/account-steps";
import { connectPerson, keepMoving, makeCrowd } from "../server/presence-crowd-steps";
import {
  avatars,
  codeCursors,
  isPresence,
  otherPointers,
  peopleHere,
  recordLiveFrames,
  type LiveFrame,
} from "../server/presence-steps";
import { expect, test } from "../server/server-fixture";
import { createTeam, joinTeam, signUpInPage } from "../server/team-steps";
import {
  type FrameReport,
  installFrameRecorder,
  measureRefresh,
  panInASquare,
} from "./canvas-speed-pages";
import {
  describeRound,
  longestTaskOf,
  typeAndMeasure,
  type TypingRound,
} from "./code-typing-pages";
import { generateLargeDbml } from "./large-dbml";
import {
  budget,
  describeReport,
  makeChanges,
  middleTable,
  openLargeDiagram,
  placeOf,
} from "./live-speed-pages";

const otherPeopleCount = 19;
/** The most messages about the others that a person gets in a second, and that they send (RT-02.7). */
const mostReceivedPerSecond = 20;
const mostSentPerSecond = 10;
/** Messages that waited just before the first second and came in it. */
const lateMessages = 5;

const longestOf = (reports: readonly FrameReport[]) =>
  Math.max(...reports.map(({ longestTaskMilliseconds }) => longestTaskMilliseconds));

const countPresence = (frames: readonly LiveFrame[], isSent: boolean) =>
  frames.filter((frame) => isPresence(frame) && frame.isSent === isSent).length;

test(`RT-02.7 with ${otherPeopleCount + 1} people moving on ${budget.tableCount} tables no main-thread task is over ${budget.longestTaskMilliseconds} ms, and every batch comes`, async ({
  page,
  request,
  browser,
  playwright,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await page.addInitScript(installFrameRecorder);
  const frames = recordLiveFrames(page);
  const { id, teamId, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.tableCount,
  );
  await adaPage.context().close();
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  await page.waitForTimeout(800);
  await measureRefresh(page);
  const alone = await panInASquare(page);
  console.log(describeReport("Panning alone", alone));

  const people = await makeCrowd({ request, playwright }, server.origin, teamId, otherPeopleCount);
  const crowd = await Promise.all(people.map((person) => connectPerson(person, server.origin, id)));
  const middle = middleTable(tables.length);
  const center = placeOf(middle);
  const stopMoving = keepMoving(crowd, (personNumber, step) => {
    const angle = personNumber + step / 8;
    const x = center.x + Math.cos(angle) * (120 + personNumber * 25);
    const y = center.y + Math.sin(angle) * (80 + personNumber * 18);
    // Another selection every 2 seconds, of tables in the view.
    const selected = middle - 2 + ((personNumber + Math.floor(step / 20)) % 5);
    return {
      cursor: { x, y },
      selection: [tables[selected]!.id],
      view: { x: x - 800, y: y - 500, width: 1600, height: 1000 },
    };
  });
  await expect(otherPointers(page)).toHaveCount(otherPeopleCount);
  await expect(avatars(page)).toHaveCount(5);
  await expect(
    peopleHere(page).getByRole("button", { name: `+${otherPeopleCount - 5} more people here` }),
  ).toBeVisible();

  const attempts: FrameReport[][] = [];
  const isWithinBudget = (reports: readonly FrameReport[]) =>
    longestOf(reports) <= budget.longestTaskMilliseconds;
  let batchCount = 0;
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    const sender = crowd[0]!;
    const firstNumber = batchCount + 1;
    const changes = makeChanges(tables, 200, firstNumber);
    const sendNext = () => {
      const change = changes[batchCount + 1 - firstNumber];
      if (change !== undefined) {
        batchCount += 1;
        sender.sendOperation(
          `0193b8a0-0000-7000-8000-${batchCount.toString(16).padStart(12, "0")}`,
          change,
        );
      }
    };
    const sending = setInterval(sendNext, 500);
    const startedAt = Date.now();
    // About 10 seconds.
    const reports: FrameReport[] = [];
    for (let square = 0; square < 3; square++) {
      reports.push(await panInASquare(page));
    }
    const endedAt = Date.now();
    clearInterval(sending);
    attempts.push(reports);
    reports.forEach((report, square) =>
      console.log(
        describeReport(`Among ${otherPeopleCount + 1} people, pan ${square + 1}`, report),
      ),
    );

    const seconds = (endedAt - startedAt) / 1000;
    const meanwhile = frames.filter(({ at }) => at >= startedAt && at <= endedAt);
    const [received, sent] = [countPresence(meanwhile, false), countPresence(meanwhile, true)];
    console.log(
      `In ${seconds.toFixed(1)} s the page got ${received} messages about the others and sent ${sent}`,
    );
    expect(seconds).toBeGreaterThanOrEqual(10);
    expect(received).toBeLessThanOrEqual(seconds * mostReceivedPerSecond + lateMessages);
    expect(sent).toBeLessThanOrEqual(seconds * mostSentPerSecond + lateMessages);
    // They did move, and so did this person's view.
    expect(received).toBeGreaterThan(seconds * 5);
    expect(sent).toBeGreaterThan(seconds);
  }

  // Positions are dropped, batches never: each has every one, in order.
  const everyRevision = Array.from({ length: batchCount }, (_, position) => position + 2);
  const revisionsOfPage = () =>
    frames
      .filter(({ text, isSent }) => !isSent && text.startsWith('{"type":"batch"'))
      .map(({ text }) => (JSON.parse(text) as { revision: number }).revision);
  await expect.poll(revisionsOfPage).toEqual(everyRevision);
  for (const { person, batchRevisions, problems } of crowd) {
    await expect.poll(() => batchRevisions, person.name).toEqual(everyRevision);
    expect(problems, person.name).toEqual([]);
  }
  await testInfo.attach("presence-many-people", {
    body: JSON.stringify({ alone, attempts }, null, 2),
    contentType: "application/json",
  });
  const last = attempts.at(-1)!;
  expect(
    isWithinBudget(last),
    last.map((report) => describeReport("panning", report)).join("; "),
  ).toBe(true);
  stopMoving();
  crowd.forEach(({ leave }) => leave());
});

// Fails nothing: the criterion is about people who move, and this is the most there can be to draw, an
// outline and names on nearly every table of a view that has all of them.
test(`the longest tasks while ${otherPeopleCount} others have all they can selected, for the log`, async ({
  page,
  request,
  browser,
  playwright,
  server,
}) => {
  test.setTimeout(240_000);
  await page.addInitScript(installFrameRecorder);
  const { id, teamId, tables, adaPage } = await openLargeDiagram(
    { page, request, browser },
    server.origin,
    budget.tableCount,
    0.16,
  );
  await adaPage.context().close();
  await page.getByRole("button", { name: "Pan", exact: true }).click();
  await page.waitForTimeout(800);
  await measureRefresh(page);
  console.log(describeReport("Panning at 16% alone", await panInASquare(page)));
  const people = await makeCrowd({ request, playwright }, server.origin, teamId, otherPeopleCount);
  const crowd = await Promise.all(people.map((person) => connectPerson(person, server.origin, id)));
  // As many as an editor tells of (`selectionToSend`).
  const selection = tables.slice(0, 380).map((table) => table.id);
  const stopMoving = keepMoving(crowd, (personNumber, step) => ({
    cursor: { x: 4000 + personNumber * 40 + (step % 50) * 10, y: 2000 },
    selection,
  }));
  await expect(otherPointers(page)).toHaveCount(otherPeopleCount);
  await expect(page.locator("[data-other-selection-names]").first()).toBeAttached();
  await page.waitForTimeout(2000);
  const outlineCount = await page.locator("[data-other-selection]").count();
  console.log(describeReport(`Panning at 16%, ${outlineCount} outlines`, await panInASquare(page)));
  stopMoving();
  crowd.forEach(({ leave }) => leave());
});

/** Bea's page with a diagram whose code is the large text of CM-03.6, stored on the server. */
async function openLargeText(page: Page, diagramId: string, tableCount: number): Promise<void> {
  await page.goto(`/d/${diagramId}`);
  await showView(page, "Split");
  await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
  await putCursorBehind(page, null);
  await pasteCode(page, `\n\n${generateLargeDbml(tableCount)}`);
  await expect(page.getByTestId("status-bar")).toContainText(`${tableCount + 1} tables`, {
    timeout: 60_000,
  });
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /, { timeout: 60_000 });
}

test(`RT-02.7 CM-03.6 typing in a DBML text of ${budget.manyTablesCount} tables with somebody else in it makes no main-thread task over ${budget.longestTaskMilliseconds} ms`, async ({
  page,
  request,
  playwright,
  server,
}, testInfo) => {
  test.setTimeout(300_000);
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Speed team");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const { id, text } = generateDiagram(1, {});
  const created = await request.post(`/api/diagrams?team_id=${teamId}`, {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openLargeText(page, id, budget.manyTablesCount);

  const [person] = await makeCrowd({ request, playwright }, server.origin, teamId, 1);
  const attempts: TypingRound[][] = [];
  const isWithinBudget = (rounds: readonly TypingRound[]) =>
    rounds.every((round) => longestTaskOf(round) <= budget.longestTaskMilliseconds);
  while (attempts.length < budget.attempts && !attempts.some(isWithinBudget)) {
    // A new page each time, so its first typing is the first one there.
    await page.reload();
    await expect(page.getByTestId("status-bar")).toContainText(
      `${budget.manyTablesCount + 1} tables`,
      { timeout: 60_000 },
    );
    await showView(page, "Split");
    await expect(codeText(page)).not.toHaveAttribute("aria-readonly", "true");
    const connection = await connectPerson(person!, server.origin, id);
    // In a table above the typing, so the place stays right, and near it, so it is drawn.
    const place = (await wholeCode(page)).indexOf("// Records of kind 999");
    const stopMoving = keepMoving([connection], (_, step) => {
      const position = place + (step % 20);
      return {
        code_selection: { from: position, to: position },
        code_revision: connection.revision(),
      };
    });
    await expect(peopleHere(page)).toBeVisible();
    // The first reading of the text ends before the measurement.
    await page.waitForTimeout(3000);
    const firstNumber = attempts.length * 2;
    attempts.push([
      await typeAndMeasure(page, firstNumber),
      await typeAndMeasure(page, firstNumber + 1),
    ]);
    // They were there all the time.
    await putCursorBehind(page, "// Records of kind 999");
    await expect(codeCursors(page)).toHaveCount(1);
    stopMoving();
    expect(connection.problems).toEqual([]);
    expect(connection.batchRevisions.length).toBeGreaterThan(0);
    connection.leave();
  }
  const line = `Tasks over 50 ms while typing with somebody else in the code: ${attempts
    .map(([first, second]) => `first ${describeRound(first!)}; second ${describeRound(second!)}`)
    .join("; then on a new page ")}`;
  console.log(line);
  console.log(
    `Their long frames: ${JSON.stringify(attempts.flat().map((round) => round.longFrames))}`,
  );
  await testInfo.attach("presence-code-typing-long-tasks", {
    body: JSON.stringify(attempts, null, 2),
    contentType: "application/json",
  });
  expect(isWithinBudget(attempts.at(-1)!), line).toBe(true);
});
