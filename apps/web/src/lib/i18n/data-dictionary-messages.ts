// The strings that only the data dictionary's PDF has (DC-05); what it shares with the docs' pages is
// in docs-messages.ts. The worker that writes the file loads both, so they are small.
export const dataDictionaryMessages = {
  title: "Data dictionary",
  contents: "Contents",
  database: "Database",
  exported: "Exported",
  counts: { tables: "Tables", columns: "Columns", relationships: "Relationships" },
  values: "Values",
  relationshipFields: {
    columns: "Columns",
    references: "References",
    referencedBy: "Referenced by",
    kind: "Kind",
    name: "Name",
    onDelete: "On delete",
    onUpdate: "On update",
  },
};
