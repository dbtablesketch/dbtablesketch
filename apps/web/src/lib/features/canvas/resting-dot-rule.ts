// The zoom that the see-through connection dots of one canvas have their size from, in a style rule
// that only the dots match (#1557). The number could stand on the canvas's outer element, but every
// element inherits it from there, so each change would style the whole canvas again.

export type RestingDotRule = {
  setZoom: (zoom: number) => void;
  remove: () => void;
};

/** Adds the rule to the page, for the canvas with this id in `data-resting-dots-of`. */
export function addRestingDotRule(canvasId: string): RestingDotRule {
  const styleSheet = new CSSStyleSheet();
  styleSheet.insertRule(`[data-resting-dots-of="${canvasId}"] .column-dot {}`);
  const rule = styleSheet.cssRules[0] as CSSStyleRule;
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, styleSheet];
  return {
    setZoom(zoom) {
      rule.style.setProperty("--resting-dot-zoom", String(zoom));
    },
    remove() {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (adopted) => adopted !== styleSheet,
      );
    },
  };
}
