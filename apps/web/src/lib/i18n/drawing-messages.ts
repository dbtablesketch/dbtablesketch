// The strings that are drawn on the canvas and in exported images and PDFs. They are a file of their
// own since the worker that writes the PDF has them too, and would carry the whole of en.ts.
export const drawingMessages = {
  columnCount: (count: number) => `${count} ${count === 1 ? "col" : "cols"}`,
  emptyNote: "Empty note, double-click to write",
};
