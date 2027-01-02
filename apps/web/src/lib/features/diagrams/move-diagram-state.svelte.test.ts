// The question before a diagram moves (DM-06.4, DM-06.5), on fake requests.
import { expect, test } from "vitest";

import type { MoveOutlook } from "#lib/server-api/diagram-place-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { MoveDiagramState, type AskedMove } from "./move-diagram-state.svelte.ts";

const toShop = { teamId: "shop", name: "Shop" };
const toLab = { teamId: "lab", name: "Lab" };
const orders: AskedMove = {
  diagram: { id: "orders", name: "Orders" },
  targets: [toShop, toLab],
};
const nobody: MoveOutlook = {
  losingAccessCount: 0,
  isPublic: false,
  threadCount: 0,
  canvasThreadCount: 0,
  proposalCount: 0,
};
const fourPeople: MoveOutlook = {
  losingAccessCount: 4,
  isPublic: true,
  threadCount: 4,
  canvasThreadCount: 2,
  proposalCount: 2,
};
const refusal = (status: number, code: string, message: string) =>
  new AuthRequestError({ status, code, message });

function moveWith(
  readMoveOutlook: (diagramId: string, teamId: string | null) => Promise<MoveOutlook>,
  { failure = null as AuthRequestError | null, hasSignIn = true } = {},
) {
  const happened: string[] = [];
  const state = new MoveDiagramState(
    {
      requests: {
        readMoveOutlook,
        moveDiagram: async (diagramId, teamId) => {
          if (failure !== null) {
            throw failure;
          }
          happened.push(`moved ${diagramId} to ${teamId}`);
        },
      },
      onMoved: ({ diagram }, target) => happened.push(`${diagram.name} is in ${target.name}`),
      ...(hasSignIn ? { onSignedOut: () => happened.push("signed out") } : {}),
    },
    "Not understood.",
  );
  return { state, happened };
}

test("DM-06.5 the move waits until it is known who loses access", async () => {
  const { state, happened } = moveWith(async () => fourPeople);
  const started = state.start(orders);
  expect(state.target).toEqual(toShop);
  expect(state.canMove).toBe(false);
  await state.move();
  expect(happened).toEqual([]);
  await started;
  expect(state.outlook).toEqual(fourPeople);
  await state.move();
  expect(happened).toEqual(["moved orders to shop", "Orders is in Shop"]);
  expect(state.isMoving).toBe(false);
});

test("DM-06.5 an answer about a place chosen before is dropped", async () => {
  const answers = new Map<string | null, (outlook: MoveOutlook) => void>();
  const { state } = moveWith(
    (_diagramId, teamId) => new Promise((resolve) => answers.set(teamId, resolve)),
  );
  const started = state.start(orders);
  const chosen = state.choose("lab");
  answers.get("shop")?.(fourPeople);
  await started;
  expect(state.outlook).toBeNull();
  answers.get("lab")?.(nobody);
  await chosen;
  expect(state.target).toEqual(toLab);
  expect(state.outlook).toEqual(nobody);
});

test("DM-06.4 a refusal is said and nothing has moved", async () => {
  const forbidden = refusal(403, "forbidden", "Only an owner or admin can.");
  const { state, happened } = moveWith(async () => nobody, { failure: forbidden });
  await state.start(orders);
  await state.move();
  expect(state.problem).toBe("Only an owner or admin can.");
  expect(happened).toEqual([]);
  expect(state.canMove).toBe(true);
});

test("DM-06.4 a team that is gone cannot be moved to, and another one can", async () => {
  const { state } = moveWith(async (_diagramId, teamId) => {
    if (teamId === "shop") {
      throw refusal(404, "not_found", "There is no such team.");
    }
    return nobody;
  });
  await state.start(orders);
  expect(state.problem).toBe("There is no such team.");
  expect(state.canMove).toBe(false);
  await state.choose("lab");
  expect(state.problem).toBeNull();
  expect(state.canMove).toBe(true);
});

test("DM-06.4 an ended session leads to signing in, or is said where work could be lost", async () => {
  const signedOut = refusal(401, "unauthenticated", "Sign in first.");
  const refuse = async () => {
    throw signedOut;
  };
  const onDashboard = moveWith(refuse);
  await onDashboard.state.start(orders);
  expect(onDashboard.happened).toEqual(["signed out"]);
  const inEditor = moveWith(refuse, { hasSignIn: false });
  await inEditor.state.start(orders);
  expect(inEditor.state.problem).toBe("Sign in first.");
});
