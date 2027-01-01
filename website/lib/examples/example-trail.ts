// The way to the examples and to each of them, for the breadcrumb and its structured data.
import { exampleDiagramOf, type ExamplePage, examplePath, examplesOverview } from "./example-pages";

export type PageTrailStep = { name: string; path: string };

export const examplesTrail: readonly PageTrailStep[] = [
  { name: "DBTableSketch", path: "/" },
  { name: examplesOverview.name, path: examplesOverview.path },
];

export function exampleTrail({ id }: ExamplePage): readonly PageTrailStep[] {
  return [...examplesTrail, { name: exampleDiagramOf(id).name, path: examplePath(id) }];
}
