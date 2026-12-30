// The landing page's templates against the app's own list: after a template changes in the app,
// change diagram-templates.ts and copy the app's template-drawings.json here again.
import { expect, test } from "bun:test";

import { diagramTemplates as appTemplates } from "../../../apps/web/src/lib/features/templates/diagram-templates";
import appDrawings from "../../../apps/web/src/lib/features/templates/template-drawings.json";
import { messages } from "../../../apps/web/src/lib/i18n/en";
import { diagramTemplates, templateDrawings } from "./diagram-templates";

test("WS-02.1 the templates are the ones on the app's start page", () => {
  const dialectNames: Record<string, string> = messages.dialectNames;
  expect([...diagramTemplates]).toEqual(
    appTemplates.map(({ id, name, summary, dialect, tableCount }) => ({
      id,
      name,
      summary,
      databaseName: dialectNames[dialect] ?? "",
      tableCount,
    })),
  );
});

test("WS-02.1 the template pictures are the app's own drawings", () => {
  expect(templateDrawings).toEqual(appDrawings);
  expect(Object.keys(templateDrawings).sort()).toEqual(
    diagramTemplates.map((template) => template.id).sort(),
  );
});
