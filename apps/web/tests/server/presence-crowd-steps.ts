// Many people in one diagram (RT-02.7), each with an account and a live connection of their own but no
// page: the connections are made here, so they take none of the measured page's time.
import type { APIRequestContext, PlaywrightWorkerArgs } from "@playwright/test";

import type {
  LiveDrawingMessage,
  LiveEditorMessage,
  LivePosition,
  Operation,
} from "@dbtablesketch/core-protocol";

import { expect } from "./server-fixture";
import { joinTeam } from "./team-steps";

/** Somebody with an account in the team, signed in. */
export type CrowdPerson = { name: string; email: string; cookie: string };

/** Makes accounts, as members of the team. Sign-up has to be open. */
export async function makeCrowd(
  {
    request,
    playwright,
  }: { request: APIRequestContext } & Pick<PlaywrightWorkerArgs, "playwright">,
  origin: string,
  teamId: string,
  count: number,
): Promise<CrowdPerson[]> {
  const people: CrowdPerson[] = [];
  for (let number = 1; number <= count; number++) {
    const name = `Person ${number}`;
    const email = `person-${number}@example.com`;
    const ownRequest = await playwright.request.newContext({ baseURL: origin });
    const signedUp = await ownRequest.post("/api/auth/sign-up", {
      data: { name, email, password: "many people ".repeat(3) },
    });
    expect(signedUp.status()).toBe(201);
    await joinTeam(request, ownRequest, teamId, { email, role: "member" });
    const { cookies } = await ownRequest.storageState();
    const cookie = cookies.map((kept) => `${kept.name}=${kept.value}`).join("; ");
    people.push({ name, email, cookie });
    await ownRequest.dispose();
  }
  return people;
}

const nowhere: LivePosition = {
  cursor: null,
  selection: [],
  code_selection: null,
  code_revision: null,
  view: null,
  place: "canvas",
  is_presenting: false,
  following: null,
};

type DrawnSteps = LiveDrawingMessage["steps"];

export type CrowdConnection = {
  person: CrowdPerson;
  /** Says where the person is; what is left out is nowhere. */
  tell: (position: Partial<LivePosition>) => void;
  /**
   * Shares what the person draws (RT-09), once they have told that they present. The steps can be made
   * from the time that the message says, on the clock of the laser's places.
   */
  draw: (steps: DrawnSteps | ((at: number) => DrawnSteps)) => void;
  sendOperation: (batchId: string, operation: object) => void;
  /** The revisions of the batches that came, in the order they came in. */
  batchRevisions: number[];
  /** What should not have come: a refusal, or the end of the connection. */
  problems: string[];
  /** The revision of the diagram, as the server told it last. */
  revision: () => number;
  leave: () => void;
};

/** Opens the diagram for the person, and resolves once the server has let them join. */
export async function connectPerson(
  person: CrowdPerson,
  origin: string,
  diagramId: string,
): Promise<CrowdConnection> {
  const headers = { cookie: person.cookie, origin };
  const [diagram, health] = await Promise.all([
    fetch(`${origin}/api/diagrams/${diagramId}`, { headers }),
    fetch(`${origin}/api/health`),
  ]);
  expect(diagram.status).toBe(200);
  let { revision } = (await diagram.json()) as { revision: number };
  const { version } = (await health.json()) as { version: string };

  const address = `${origin.replace(/^http/, "ws")}/api/diagrams/${diagramId}/live`;
  // Node's WebSocket takes headers, which the browser's type does not have.
  const socket = new WebSocket(address, { headers } as unknown as string[]);
  const send = (message: LiveEditorMessage) => socket.send(JSON.stringify(message));
  const batchRevisions: number[] = [];
  const problems: string[] = [];
  let isLeaving = false;
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => send({ type: "join", revision, app_version: version }));
    socket.addEventListener("message", ({ data }) => {
      const text = String(data);
      if (text.startsWith('{"type":"presence"') || text.startsWith('{"type":"drawings"')) {
        return;
      }
      const message = JSON.parse(text) as { type: string; revision: number };
      if (message.type === "joined") {
        resolve();
      } else if (message.type === "batch") {
        revision = message.revision;
        batchRevisions.push(revision);
      } else if (["refused", "reload_needed", "drawing_refused"].includes(message.type)) {
        problems.push(text);
      }
    });
    socket.addEventListener("close", ({ code }) => {
      if (!isLeaving) {
        problems.push(`closed with ${code}`);
      }
      reject(new Error(`${person.name}'s connection closed with ${code}`));
    });
  });
  const connectedAt = performance.now();
  return {
    person,
    tell: (position) => send({ type: "presence", ...nowhere, ...position }),
    draw: (steps) => {
      const at = Math.round(performance.now() - connectedAt);
      send({ type: "drawing", at, steps: typeof steps === "function" ? steps(at) : steps });
    },
    sendOperation: (batchId, operation) =>
      send({
        type: "batch",
        batch_id: batchId,
        base_revision: revision,
        created_ids: [],
        operations: [operation as Operation],
      }),
    batchRevisions,
    problems,
    revision: () => revision,
    leave: () => {
      isLeaving = true;
      socket.close();
    },
  };
}

/** How often each of the crowd says where they are: as often as an editor does at most (RT-02.7). */
const tellEveryMilliseconds = 100;

/**
 * Has everybody say a new place all the time, not at the same moment, until the answer is called.
 * `placeOf` gives the place of the person with this number at this step.
 */
export function keepMoving(
  crowd: readonly CrowdConnection[],
  placeOf: (personNumber: number, step: number) => Partial<LivePosition>,
): () => void {
  let isMoving = true;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  crowd.forEach((connection, personNumber) => {
    let step = 0;
    const tellNext = () => {
      if (isMoving) {
        connection.tell(placeOf(personNumber, step));
        step += 1;
      }
    };
    const firstDelay = (personNumber * tellEveryMilliseconds) / crowd.length;
    const start = setTimeout(() => {
      tellNext();
      timers.add(setInterval(tellNext, tellEveryMilliseconds));
    }, firstDelay);
    timers.add(start);
  });
  return () => {
    isMoving = false;
    for (const timer of timers) {
      clearInterval(timer);
    }
  };
}
