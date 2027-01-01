// A linked file that changed elsewhere is merged on a server's playground, /draw, signed out (PG-19.2,
// PG-19.5): the steps of the static build's merge-linked-file.spec.ts against the real binary.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { switchAutosave } from "../e2e/full-editor-steps";
import { mergeWithoutAQuestion, openLinkedBlog } from "../e2e/merge-pages";
import { setUpThroughApi } from "./account-steps";
import { test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

test("PG-19.2 PG-19.5 on /draw Save puts both sides into the file, and one undo gives mine back", async ({
  page,
  request,
}) => {
  // The admin's cookie is the `request` fixture's own, so the page stays signed out.
  await setUpThroughApi(request);
  await openLinkedBlog(page, { diagrams: playgroundDiagrams });
  await switchAutosave(page);
  await mergeWithoutAQuestion(page, playgroundDiagrams);
});
