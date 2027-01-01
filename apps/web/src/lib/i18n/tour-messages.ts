// The words of the guided tour (NV-10), apart from en.ts: nothing that loads without the tour has them.
// They say what the user docs say (docs/wiki/).
export const tourMessages = {
  card: {
    title: "New here? Take the tour",
    text: "It shows the editor on an example, in a few minutes.",
    start: "Start the tour",
    decline: "No thanks",
  },
  stepCount: (stepNumber: number, stepTotal: number) => `${stepNumber} of ${stepTotal}`,
  back: "Back",
  next: "Next",
  finish: "Finish",
  skip: "Skip tour",
  steps: {
    tables: {
      title: "The Tables list",
      text: "Every table is listed here. Open one to edit its columns, or search for the name of a table or a column.",
    },
    canvas: {
      title: "The canvas",
      text: "This is where you draw. Press T to add a table, and drag a table by its header to move it.",
    },
    relationship: {
      title: "A relationship",
      text: "A line joins a foreign key and the column it refers to. Drag from the dot beside a column to another table to draw one, and click a line to change it.",
    },
    inspector: {
      title: "The Inspector",
      text: "Select a table, and its name, color, group and comment are here.",
    },
    code: {
      title: "The same diagram as code",
      text: "Write tables and relationships as text, in a language called DBML. The code and the canvas always follow each other.",
    },
    import: {
      title: "Import a schema",
      text: "File > Import draws the schema you already have, from SQL, DBML or a Rails schema.rb. You see what it found before anything is added.",
    },
    export: {
      title: "Export the diagram",
      text: "File > Export writes SQL, DBML, Laravel and AdonisJS files, an image, a PDF and more.",
    },
    issues: {
      title: "Issues",
      text: "What is wrong in the diagram, or probably is, is listed here while you work. Some issues have a button that fixes them.",
    },
    saving: {
      title: "Saving",
      text: "Once a diagram has been saved, it saves itself while you work. File > Save, or Ctrl+S (Cmd+S on a Mac), saves it at once.",
    },
    sharing: {
      title: "Share it",
      text: "Share gives a diagram to others: for your own you choose who can open it and what they can do with it. Here it makes a link that holds the whole example.",
    },
  },
  end: {
    title: "Ready for your own diagram?",
    text: "This one was only for the tour, and nothing you changed in it is kept. Your diagrams and the templates are on the start page.",
    newDiagram: "New diagram",
    startPage: "Go to the start page",
  },
};
