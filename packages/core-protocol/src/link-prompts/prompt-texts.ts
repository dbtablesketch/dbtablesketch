// The prompts a person copies into any AI chat (AL-01), which answers with a link that opens the
// diagram in the app the prompt was copied from. They are for somebody, and for a model, that has
// never seen the app: everything needed to write the link is in them.
import type { Dialect } from "../generated/Dialect";
import type { OperationType } from "../operations";

import {
  choiceStyles,
  commonTypes,
  exampleKeyOfSeveralColumns,
  exampleText,
  type ChoiceStyle,
} from "./examples";
import {
  dialectNames,
  encodeLinkText,
  linkStart,
  longestChatLinkLength,
  newDiagramAddress,
  plainCharacters,
  writeLink,
  type PromptLinkKind,
} from "./link-rules";

/** The fields of an object by name, each with what a prompt says about it. */
type FieldMeanings = Record<string, string>;

/** An operation the patch prompt explains. A test holds its names to the published contract. */
export type ExplainedOperation = {
  name: OperationType;
  purpose: string;
  /** The field with the new object, and the object's definition in the contract. */
  objectField: string;
  definition: string;
  fields: FieldMeanings;
  /** Fields beside the object. */
  otherFields?: FieldMeanings;
};

const enumOperation: ExplainedOperation = {
  name: "enum.add",
  purpose: "a type for columns that take one of a few values",
  objectField: "enum",
  definition: "NewEnum",
  fields: {
    id: "its id",
    name: "its name in the database",
    values: 'a list such as [{"name":"new","comment":""},{"name":"paid","comment":""}]',
  },
};

const operationsOfEveryDialect: ExplainedOperation[] = [
  {
    name: "table.add",
    purpose: "a table with its columns",
    objectField: "table",
    definition: "NewTable",
    fields: {
      id: "its id",
      name: "its name in the database",
      comment: "what it is for (may be left out)",
      columns: "a list of columns in order, explained below",
      indexes: `only for a primary key of several columns, with those columns in "parts": ${JSON.stringify([exampleKeyOfSeveralColumns])} (else left out)`,
    },
  },
  {
    name: "relationship.add",
    purpose: "a foreign key, after both of its tables",
    objectField: "relationship",
    definition: "NewRelationship",
    fields: {
      id: "its id",
      kind: '"many_to_one", or "one_to_one" when the foreign key is unique; for many to many add a table between the two, with a foreign key to each',
      from: 'the table with the foreign key and its columns, such as {"table_id":"t2","column_ids":["c4"]}',
      to: 'the table it refers to and the columns there, such as {"table_id":"t1","column_ids":["c1"]}',
      to_optional: "true when the foreign key may be NULL (may be left out)",
      on_delete:
        '"cascade", "restrict", "set_null", "set_default" or "no_action" (may be left out)',
    },
  },
  {
    name: "note.add",
    purpose: "a sticky note, for what the tables do not say by themselves",
    objectField: "note",
    definition: "NewNote",
    fields: {
      id: "its id",
      content: "its text",
      color:
        '"yellow", "orange", "pink", "purple", "blue", "teal", "green" or "gray" (may be left out)',
    },
  },
  {
    name: "group.add",
    purpose: "a named frame around tables and notes that belong together, after all of them",
    objectField: "group",
    definition: "NewGroup",
    fields: {
      id: "its id",
      name: "its title",
      color: 'a color such as "#3b82f6" (may be left out)',
    },
    otherFields: {
      member_ids:
        'the ids of its tables and notes, such as ["t1","t2","n1"]; each is in one group at most',
    },
  },
];

const choiceExplanations: Record<ChoiceStyle, string> = {
  named_enum:
    'For a type made with enum.add it is {"enum_id":"e1","array_dims":0}, with the id of that type.',
  inline_enum:
    'For one of a few values it is {"name":"enum","params":[],"array_dims":0,"values":["new","paid"]}.',
  check: 'For one of a few values use a text type and "checks".',
};

/** The operations the patch prompt explains for a dialect, in the order a patch has them. */
export function explainedOperations(dialect: Dialect): ExplainedOperation[] {
  return choiceStyles[dialect] === "named_enum"
    ? [enumOperation, ...operationsOfEveryDialect]
    : operationsOfEveryDialect;
}

/** The fields of a column (`NewColumn` in the contract) the patch prompt explains. */
export function explainedColumnFields(dialect: Dialect): FieldMeanings {
  const types = commonTypes[dialect].join(", ");
  const choiceStyle = choiceStyles[dialect];
  return {
    id: "its id",
    name: "its name in the database",
    type: `such as {"name":"decimal","params":[10,2],"array_dims":0} for decimal(10,2). All three fields are needed; "params" has the length of a text type too, such as [255], and is [] for a type without any. Common names: ${types}. ${choiceExplanations[choiceStyle]}`,
    primary_key:
      'true for the primary key, in one column at most: for a key of several columns leave it out and give the table "indexes"',
    auto_increment: "true for a number that counts up by itself",
    nullable: "true when it may be NULL; without it the column is NOT NULL",
    unique: "true when no two rows have the same value",
    default:
      '{"kind":"string","value":"new"}, {"kind":"number","value":0}, {"kind":"boolean","value":false} or, for SQL, {"kind":"expression","value":"CURRENT_TIMESTAMP"}',
    ...(choiceStyle === "check"
      ? {
          checks:
            'a list such as [{"id":"k1","name":null,"expression":"status IN (\'new\', \'paid\')"}]',
        }
      : {}),
    comment: "what it is for",
  };
}

const listFields = (fields: FieldMeanings): string[] =>
  Object.entries(fields).map(([name, meaning]) => `  - "${name}": ${meaning}`);

function explainOperation(operation: ExplainedOperation): string[] {
  const { name, purpose, objectField, fields, otherFields = {} } = operation;
  const otherNames = Object.keys(otherFields).map((field) => `,"${field}":[...]`);
  return [
    `- {"op":"${name}","${objectField}":{...}${otherNames.join("")}} adds ${purpose}. In "${objectField}":`,
    ...listFields(fields),
    ...(otherNames.length > 0 ? [`  Beside "${objectField}", not in it:`] : []),
    ...listFields(otherFields),
  ];
}

const explainOperations = (dialect: Dialect): string[] =>
  explainedOperations(dialect).flatMap(explainOperation);

function sqlInstructions(dialect: Dialect): string[] {
  return [
    `Write the schema as ${dialectNames[dialect]} CREATE TABLE statements, each ending with a semicolon.`,
    "- Give every table a primary key, and write every relationship as a foreign key.",
    "- Write only what makes the schema: no INSERT, no comments behind -- and no indentation. That keeps the link short.",
  ];
}

function patchInstructions(dialect: Dialect): string[] {
  return [
    `Write the diagram, for ${dialectNames[dialect]}, as JSON on one line without spaces between its parts: {"version":1,"ops":[...]}. "ops" is a list of operations that run in order.`,
    '- You choose the ids: short ones such as "t1", "c1" or "r1". No two objects of any kind have the same id, columns included.',
    "- An operation may only name ids that an operation before it has made.",
    "- Use only the operations and fields below. One mistake, and the link opens nothing.",
    "- Places and sizes are not needed: the app lays the diagram out.",
    "",
    "The operations:",
    ...explainOperations(dialect),
    "",
    'A column in "columns" has "id", "name" and "type"; leave out every other field that does not apply:',
    ...listFields(explainedColumnFields(dialect)),
  ];
}

/** The characters a schema has most, with their codes, so a chat need not work them out. */
const commonCharacters = [..."\"#%&'()*+,/:;<=>[]_`{}"];

/** How a link's text is encoded, as a list in Markdown. */
export function encodingRules(): string[] {
  const words = plainCharacters.map(({ inWords }) => inWords);
  const codes = commonCharacters.map((character) => `${character} ${encodeLinkText(character)}`);
  return [
    `- Only these characters stay as they are: ${words.slice(0, -1).join(", ")} and ${words.at(-1)}`,
    "- Write every other character as a percent sign and two hexadecimal digits, for each byte it has in UTF-8.",
    `- A space is ${encodeLinkText(" ")}, never a plus sign, and a line break is ${encodeLinkText("\n")}. The others you will need most:`,
    `  ${codes.join("  ")}`,
    "- The underscore and the parentheses are encoded too, or the link breaks in a chat.",
    "- Encode the whole text once, and leave nothing out. If you can run code, let it encode the text by these rules.",
  ];
}

const promptWords: Record<PromptLinkKind, { text: string; instructions: typeof sqlInstructions }> =
  {
    ddl: { text: "SQL", instructions: sqlInstructions },
    patch: { text: "JSON", instructions: patchInstructions },
  };

/**
 * The prompt for a kind of link and a dialect, for the app at `appAddress`. The person's own words
 * go at its end.
 */
export function writePrompt(kind: PromptLinkKind, dialect: Dialect, appAddress: string): string {
  const { text, instructions } = promptWords[kind];
  const example = exampleText(kind, dialect);
  return [
    `Design a ${dialectNames[dialect]} database for what I describe at the end, and answer with a link that opens it as a diagram in DBTableSketch, an app for database diagrams. The link itself holds the whole diagram, so you need no access to the app. If I describe nothing, ask me what I need first.`,
    "",
    `STEP 1: THE ${text}`,
    ...instructions(dialect),
    "",
    "STEP 2: THE LINK",
    `Directly behind this address, without a space, put the ${text}, encoded:`,
    linkStart(kind, dialect, appAddress),
    ...encodingRules(),
    "",
    "STEP 3: YOUR ANSWER",
    `- The whole link may have at most ${longestChatLinkLength.toLocaleString("en-US")} characters, and a code such as ${encodeLinkText(" ")} counts as three. If it fits, answer with it as a Markdown link, [Open the diagram](the link), not in a code block.`,
    `- If it is longer, give no link and do not shorten the ${text}. Give the whole ${text} in one code block, not encoded, and tell me to open ${newDiagramAddress(dialect, appAddress)} then choose Import and paste it there.`,
    "- Below that, say in a few sentences what you decided.",
    "",
    "EXAMPLE",
    `This ${text}:`,
    example,
    "gives this link:",
    writeLink(kind, dialect, appAddress, example),
    "",
    "WHAT I NEED",
    "",
  ].join("\n");
}
