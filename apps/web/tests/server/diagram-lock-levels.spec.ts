// Who may lock a diagram (DM-12.5), against the real binary: with view or comment the lock is only
// looked at, and the server refuses whoever tries.
import { lockDiagram, lockMark, unlockButton } from "../e2e/diagram-lock-pages";
import { fileMenuButton } from "../e2e/saving-editor-pages";
import { grantLevel, readTeamId } from "./access-steps";
import { admin, member } from "./account-steps";
import { expectLocked, isStoredLocked, openForAdaAndBea, toastWith } from "./diagram-lock-steps";
import { onlineShopId, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { readPeople } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const level of ["view", "comment"] as const) {
  test(`DM-12.5 with ${level} the lock is no button, no menu has it, and the server refuses it`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    const people = { page, request, browser, origin: server.origin };
    const { ada, bea } = await openForAdaAndBea(people, level);
    const expectNoLockInMenu = async () => {
      await fileMenuButton(bea.page).click();
      await expect(bea.page.getByRole("menuitem", { name: /^Export/ })).toBeVisible();
      await expect(bea.page.getByRole("menuitem", { name: /ock diagram/ })).toHaveCount(0);
      await bea.page.keyboard.press("Escape");
      await expect(bea.page.getByRole("menu")).toHaveCount(0);
    };
    await expectNoLockInMenu();
    const { revision, document } = await storedDocument(page);
    const locked = await page.request.put(
      `/api/diagrams/${onlineShopId}?base_revision=${revision}`,
      { data: { ...document, settings: { ...document.settings, locked: true } } },
    );
    expect(locked.status()).toBe(403);
    expect(await locked.json()).toMatchObject({ error: { code: "forbidden" } });

    await lockDiagram(ada.page);
    await expect(toastWith(bea.page, `${admin.name} locked this diagram.`)).toBeVisible();
    await expect(lockMark(bea.page)).toContainText("Locked");
    await expect(lockMark(bea.page)).toContainText("This diagram is locked.");
    await expect(unlockButton(bea.page)).toHaveCount(0);
    await expect(lockMark(bea.page)).not.toHaveRole("button");
    await expectNoLockInMenu();
    expect(await isStoredLocked(page)).toBe(true);

    // With edit the same mark unlocks.
    const members = await readPeople(request, await readTeamId(request));
    const memberId = members.find(({ email }) => email === member.email)?.user_id ?? "";
    await grantLevel(request, memberId, "edit");
    await unlockButton(bea.page).click();
    await expectLocked(ada.page, false);
    await ada.page.context().close();
  });
}
