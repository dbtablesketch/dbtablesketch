import { DesignDemo } from "./design-demo";
import { SectionHeading } from "./section-heading";

/** The two ways to design a diagram: draw it on the canvas, or write it as DBML in code mode. */
export function TwoWaysSection() {
  return (
    <section
      id="two-ways"
      aria-labelledby="two-ways-heading"
      className="scroll-mt-20 border-y bg-fd-card/50"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="two-ways-heading"
          query="-- two ways to design, one diagram"
          title="Draw it or write it"
          description="Design on the canvas, or in code mode as DBML. Split shows both side by side: the diagram follows what you type, and a change on the canvas rewrites only its own lines, so your comments stay."
        />
        <DesignDemo />
      </div>
    </section>
  );
}
