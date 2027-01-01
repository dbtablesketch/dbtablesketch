import { AppUsageChoice } from "./usage-choice.svelte.ts";

/** The page's one answer. Only loaded in a browser, by load-usage-analytics.ts. */
export const pageUsageChoice = new AppUsageChoice(window);
