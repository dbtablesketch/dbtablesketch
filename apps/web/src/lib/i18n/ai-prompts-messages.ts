// The strings of the page with prompts for an AI chat (AL-01). They are a file of their own, so
// neither the editor nor the other tools pages load them (AL-01.6).
import { toolCardMessages } from "./tool-card-messages.ts";

export const aiPromptsMessages = {
  ...toolCardMessages["ai-prompts"],
  metaDescription:
    "Prompts with which any AI chat designs a database and answers with a link that opens it as a diagram, for MySQL, MariaDB, PostgreSQL, SQL Server or SQLite.",
  kindHeading: "What the chat writes",
  kinds: {
    ddl: { label: "Tables, as SQL", detail: "Tables, columns, keys and relationships" },
    patch: {
      label: "A whole diagram",
      detail: "The same, with notes and with groups around tables that belong together",
    },
  },
  prompt: "Prompt",
  copy: "Copy",
  copied: "Copied",
  copiedAnnouncement: "The prompt is copied. Paste it into a chat.",
  copyByHand:
    "The browser did not allow copying. The prompt is selected: copy it with your keyboard.",
  stepsHeading: "How to use it",
  steps: [
    "Copy the prompt and paste it into a chat.",
    "Below its last line, write what your database is for, and send it.",
    "Open the link the chat answers with. Nothing is saved until you choose Save.",
  ],
  longAnswerHeading: "When the chat gives a code block instead of a link",
  longAnswerLine:
    "A large diagram does not fit into a link. The chat then answers with the whole text in a code block, which you import:",
  longAnswerSteps: {
    copy: "Copy what is in the code block.",
    open: (dialectName: string) => `Open a new ${dialectName} diagram`,
    paste: "Choose File > Import, paste the text, and go on with Next until Import.",
  },
};
