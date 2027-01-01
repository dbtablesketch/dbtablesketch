/** The templates of the app's start page (apps/web/src/lib/features/templates), in its order. */
export const exampleIds = ["online-shop", "blog", "project-tracker", "booking", "school"] as const;

export type ExampleId = (typeof exampleIds)[number];
