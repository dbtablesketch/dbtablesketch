// The tools of one opening of a page or a diagram (MC-08.1), over a stand-in for the adapter. Effects
// do not run here: how tools follow what the page shows is in
// tests/e2e/agent-tools-in-browser.spec.ts.
import { beforeEach, expect, test, vi } from "vitest";

import type { AgentTool } from "./agent-tool.ts";
import { AgentToolSet } from "./agent-tools-state.svelte.ts";

const offers = vi.hoisted(() => [] as { name: string; signal: AbortSignal }[]);

// Only a build defines the constant this file reads.
vi.mock("./agent-tools-hook.ts", () => ({ extraAgentTools: null }));
vi.mock("./browser-tools.ts", () => ({
  offerTool: (tool: AgentTool, signal: AbortSignal) => {
    offers.push({ name: tool.name, signal });
    return Promise.resolve();
  },
}));

const toolNamed = (name: string): AgentTool => ({
  name,
  description: name,
  inputSchema: { type: "object" },
  isReadOnly: true,
  answersWhatPeopleTyped: false,
  run: () => Promise.resolve(name),
});
const offeredNames = () => offers.filter(({ signal }) => !signal.aborted).map(({ name }) => name);

beforeEach(() => {
  offers.length = 0;
});

test("MC-08.1 a tool that stays is left alone, one that goes is taken away", () => {
  const [first, second, third] = ["first", "second", "third"].map(toolNamed) as [
    AgentTool,
    AgentTool,
    AgentTool,
  ];
  const toolSet = new AgentToolSet();
  toolSet.offer([first, second]);
  toolSet.offer([first, third]);
  expect(offers.map(({ name }) => name)).toEqual(["first", "second", "third"]);
  expect(offeredNames()).toEqual(["first", "third"]);
  toolSet.offer([]);
  expect(offeredNames()).toEqual([]);
});

test("MC-08.1 another tool of the same name takes the place of the one before", () => {
  const toolSet = new AgentToolSet();
  toolSet.offer([toolNamed("first")]);
  toolSet.offer([toolNamed("first")]);
  expect(offers.map(({ signal }) => signal.aborted)).toEqual([true, false]);
});
