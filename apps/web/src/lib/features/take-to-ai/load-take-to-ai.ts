// The dialog of Take to your AI is loaded when it is first opened, and by nothing before that, the
// idle prefetch (app-prefetch.ts) included (AI-10.7).
export const loadTakeToAi = () => import("./take-to-ai-dialog.svelte");
