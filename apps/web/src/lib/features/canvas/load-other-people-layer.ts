// The others on the canvas are there on a server only (RT-02); the build's constant is read here (as in
// load-live-saving.ts).
export const loadOtherPeopleLayer =
  __APP_MODE__ === "server"
    ? async () => (await import("./other-people-layer.svelte")).default
    : undefined;
