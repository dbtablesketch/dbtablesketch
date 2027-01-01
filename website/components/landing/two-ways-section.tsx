import { DesignDemo } from "./design-demo";
import { DocsLinks } from "./docs-links";
import { SectionHeading } from "./section-heading";
import { tintStyle } from "./table-tint";

/** The two ways to design a diagram: draw it on the canvas, or write it as DBML in code mode. */
export function TwoWaysSection() {
  return (
    <section id="two-ways" aria-labelledby="two-ways-heading" className="scroll-mt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="two-ways-heading"
          query="CREATE TRIGGER sync AFTER UPDATE OF canvas, code ON diagram;"
          title="Draw the diagram, or write it in DBML"
          description="Design on the canvas, or type in the DBML editor of code mode. Split shows both side by side: the diagram follows what you type, and a change on the canvas rewrites only its own lines, so your comments stay."
        />
        <DesignDemo />
        <DocsLinks
          links={[{ docsPath: "/docs/editor/code-mode/", label: "How code mode works" }]}
          tint={tintStyle("blue")}
        />
      </div>
    </section>
  );
}
