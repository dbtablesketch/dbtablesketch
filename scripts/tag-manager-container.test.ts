// The container that Tag Manager imports (WS-11.5): it may read what the usage analytics hand over
// and nothing else of the page. Everything it has is listed here, so a tag, a trigger or a variable
// of another kind fails.
import { expect, test } from "bun:test";

import { handedOverEvents, handedOverNames } from "../packages/usage-analytics/src/usage-names";
import containerFile from "../website/analytics/tag-manager-container.json";

type Parameter = {
  type: string;
  key?: string;
  value?: string;
  list?: Parameter[];
  map?: Parameter[];
};

const container = containerFile.containerVersion;

/** The parameters of a tag, a trigger's filter or a variable, by their key; a table as its rows. */
function settingsOf(parameters: readonly Parameter[]): Record<string, unknown> {
  return Object.fromEntries(
    parameters.map(({ key, value, list }) => [key, list === undefined ? value : rowsOf(list)]),
  );
}

function rowsOf(rows: readonly Parameter[]): Record<string, unknown> {
  return Object.fromEntries(
    rows.map(({ map = [] }) => {
      const { parameter, parameterValue } = settingsOf(map);
      return [parameter, parameterValue];
    }),
  );
}

const pageValues = {
  page_location: "{{page_address}}",
  page_title: "{{page_name}}",
  page_referrer: "{{page_referrer}}",
};

test("WS-11.5 the container has tags, triggers and variables of our own alone", () => {
  expect(containerFile.exportFormatVersion).toBe(2);
  // No variable that Tag Manager fills from the page, no template of somebody else, no zone.
  expect(Object.keys(container).sort()).toEqual([
    "accountId",
    "container",
    "containerId",
    "containerVersionId",
    "name",
    "path",
    "tag",
    "trigger",
    "variable",
  ]);
  expect(container.tag.map(({ name, type }) => [name, type])).toEqual([
    ["Google tag", "googtag"],
    ["Count a page", "gaawe"],
    ["Count an action", "gaawe"],
  ]);
});

test("WS-11.5 every variable reads one value that is handed over, by the same name", () => {
  expect(container.variable.map(({ name }) => name)).toEqual([...handedOverNames]);
  const home = "https://dbtablesketch.com/";
  const defaultValues: Partial<Record<string, string>> = {
    page_name: "home",
    page_address: home,
    page_referrer: home,
  };
  for (const { name, type, parameter } of container.variable) {
    const defaultValue = defaultValues[name];
    expect(type, name).toBe("v");
    expect(settingsOf(parameter), name).toEqual({
      name,
      dataLayerVersion: "2",
      // Without one, Google's tag would take the browser's address, title and referrer.
      setDefaultValue: String(defaultValue !== undefined),
      ...(defaultValue === undefined ? {} : { defaultValue }),
    });
  }
  const usedNames = [...JSON.stringify(container).matchAll(/\{\{(.*?)\}\}/g)].map(
    ([, name]) => name,
  );
  expect([...new Set(usedNames)].sort()).toEqual(["_event", ...handedOverNames].sort());
});

test("WS-11.5 the Google tag has our address, title and referrer, and advertising is off", () => {
  const googleTag = container.tag[0]!;
  expect(settingsOf(googleTag.parameter)).toEqual({
    tagId: "{{measurement_id}}",
    configSettingsTable: {
      send_page_view: "false",
      update: "true",
      ...pageValues,
      allow_google_signals: "false",
      allow_ad_personalization_signals: "false",
    },
  });
  // It has no trigger: each of the other two runs it first, with the values of that moment.
  expect(googleTag).not.toHaveProperty("firingTriggerId");
});

test("WS-11.5 one tag counts a page and one an action, each after the Google tag", () => {
  const [, pageTag, actionTag] = container.tag;
  const sharedSettings = {
    sendEcommerceData: "false",
    enhancedUserId: "false",
    measurementIdOverride: "{{measurement_id}}",
  };
  expect(settingsOf(pageTag!.parameter)).toEqual({
    ...sharedSettings,
    eventName: "page_view",
    eventSettingsTable: { ...pageValues, site_version: "{{site_version}}" },
  });
  expect(settingsOf(actionTag!.parameter)).toEqual({
    ...sharedSettings,
    eventName: "action_counted",
    eventSettingsTable: {
      ...pageValues,
      action_name: "{{action_name}}",
      action_kind: "{{action_kind}}",
      site_version: "{{site_version}}",
    },
  });
  for (const [index, tag] of [pageTag!, actionTag!].entries()) {
    expect(tag.setupTag).toEqual([{ tagName: "Google tag", stopOnSetupFailure: true }]);
    expect(tag.firingTriggerId).toEqual([container.trigger[index]!.triggerId]);
  }
  for (const tag of container.tag) {
    expect(tag.consentSettings, tag.name).toEqual({
      consentStatus: "NEEDED",
      consentType: { type: "LIST", list: [{ type: "TEMPLATE", value: "analytics_storage" }] },
    });
  }
});

test("WS-11.5 the triggers wait for our two events and look at nothing else", () => {
  expect(container.trigger).toHaveLength(handedOverEvents.length);
  for (const [index, eventName] of handedOverEvents.entries()) {
    const { type, name, customEventFilter, ...otherFields } = container.trigger[index]!;
    expect({ type, name }).toEqual({ type: "CUSTOM_EVENT", name: eventName });
    expect(customEventFilter.map((filter) => [filter.type, settingsOf(filter.parameter)])).toEqual([
      ["EQUALS", { arg0: "{{_event}}", arg1: eventName }],
    ]);
    expect(Object.keys(otherFields).sort()).toEqual(["accountId", "containerId", "triggerId"]);
  }
});

test("WS-11.5 the file names no ID of ours", () => {
  expect(JSON.stringify(containerFile)).not.toMatch(/GTM-|G-[A-Z0-9]/);
});
