import { basePath } from "@/lib/base-path";
import { exampleDiagramOf } from "@/lib/examples/example-pages";
import type { ExampleId } from "@/lib/examples/example-ids";
import { cn } from "@/lib/utils";

const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];

export function pictureAddress(id: ExampleId, theme: Theme): string {
  return `${basePath}/examples/${id}-${theme}.svg`;
}

/** The example's diagram as the app exports it, in the theme in use; the browser loads only that one. */
export function ExamplePicture({
  id,
  text,
  className,
}: {
  id: ExampleId;
  /** What the picture shows; empty where the text beside it says the same. */
  text: string;
  className?: string;
}) {
  const { width, height } = exampleDiagramOf(id).picture;
  return themes.map((theme) => (
    // A plain image: the site is a static export with no image service.
    <img
      key={theme}
      src={pictureAddress(id, theme)}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      alt={text}
      className={cn(
        "h-auto w-full",
        theme === "light" ? "block dark:hidden" : "hidden dark:block",
        className,
      )}
    />
  ));
}
