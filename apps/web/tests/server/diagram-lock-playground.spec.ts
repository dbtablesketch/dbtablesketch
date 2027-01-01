// A locked diagram on a server's playground, /draw, signed out (DM-12.1, DM-12.3): the steps of the
// static build's diagram-lock.spec.ts against the real binary.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "../e2e/diagram-files";
import { lockAndReload } from "../e2e/diagram-lock-pages";
import { switchAutosave } from "../e2e/full-editor-steps";
import { setUpThroughApi } from "./account-steps";
import { test } from "./server-fixture";

test("DM-12.1 DM-12.3 on /draw a diagram is locked with its unsaved changes, and stays so after a reload", async ({
  page,
  request,
}) => {
  // The admin's cookie is the `request` fixture's own, so the page stays signed out.
  await setUpThroughApi(request);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await switchAutosave(page);
  await saveInBrowser(page);
  await lockAndReload(page, playgroundDiagrams);
});
