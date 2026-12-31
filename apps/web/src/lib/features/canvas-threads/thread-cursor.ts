// The pointer over the canvas with the Thread tool (DS-11.1): a pin whose point is where the thread goes.
// Drawn from Lucide's map-pin (ISC license), dark with a light edge, so it shows in both themes.
const outlines =
  '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><path d="M9 10h6M12 7v6"/>';
const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#fff" stroke-width="4">${outlines}</g><g stroke="#111" stroke-width="2">${outlines}</g></svg>`;

/** A value of `cursor`, with a crosshair where the browser cannot show the drawing. */
export const threadCursor = `url("data:image/svg+xml,${encodeURIComponent(drawing)}") 12 22, crosshair`;
