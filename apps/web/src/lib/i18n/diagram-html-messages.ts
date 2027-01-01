// What a diagram's HTML file says when it is opened from the disk (EX-14). A file of its own, since only
// its writer needs it and the start page's first load has a budget (PF-03.1).
export const diagramHtmlMessages = {
  pageTitle: (diagramName: string) => `${diagramName} - DBTableSketch`,
  tableCount: (count: number) =>
    `A database diagram with ${count.toLocaleString("en")} ${count === 1 ? "table" : "tables"}`,
  whatItIs:
    "This file holds the diagram, with its comments, notes and sample data. It opens in DBTableSketch, a free app in your browser. You need no account.",
  open: "Open in DBTableSketch",
  tooLargeForLink:
    "This diagram is too large to open with one click. Open DBTableSketch, click Open file there and choose this file.",
  openApp: "Open DBTableSketch",
  opensByItself:
    "DBTableSketch opens by itself with the diagram. If it does not, click the first button.",
  noNetwork:
    "This browser has no network connection, which DBTableSketch needs to open. Connect, then click the first button.",
  noJavaScript:
    "JavaScript is off in this browser, and the diagram opens only with it. Turn JavaScript on, then open this file again.",
  save: "Save the diagram",
  saveDetail:
    "Saves it as a .dbts.json file, which Open file in DBTableSketch takes. If nothing is saved, choose this file there instead.",
  saveFailed:
    "The diagram could not be saved. This file may be damaged, or the browser may be too old: ask for the file again, or open it in another browser.",
  address: "The app is at",
  staysHere: "The diagram stays in your browser and is sent to no server.",
};
