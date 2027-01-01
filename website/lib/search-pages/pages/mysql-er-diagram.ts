import type { SearchPage } from "../search-pages";

export const mysqlErDiagram: SearchPage = {
  id: "mysql-er-diagram",
  path: "/mysql-er-diagram/",
  name: "MySQL ER diagram",
  title: "MySQL ER Diagram Generator, Free Online",
  description:
    "Generate an ER diagram from mysqldump or SHOW CREATE TABLE. Reads unsigned, enum, AUTO_INCREMENT and index prefixes, and writes MySQL again. Free.",
  heading: "MySQL ER diagram generator",
  intro:
    "Turn the output of mysqldump into a diagram of your tables. MySQL's own way of writing is understood: backticks, unsigned numbers, enum values in the column, AUTO_INCREMENT, and indexes on the first characters of a text.",
  ownStart: { label: "Paste your MySQL dump", appPage: "tools/sql-to-diagram" },
  example: {
    title: "A small hotel, as mysqldump writes it",
    description:
      "A stay belongs to one room and one guest. Both foreign keys stand at the end of the table as constraints with a name, and the names come along.",
    format: "ddl",
    dialect: "mysql",
    fileName: "hotel.sql",
    text: `CREATE TABLE \`rooms\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`number\` varchar(10) NOT NULL,
  \`beds\` tinyint unsigned NOT NULL DEFAULT '1',
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`rooms_number\` (\`number\`)
) ENGINE=InnoDB;

CREATE TABLE \`guests\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`name\` varchar(150) NOT NULL,
  \`phone\` varchar(20) COMMENT 'With country code',
  PRIMARY KEY (\`id\`),
  KEY \`guests_name\` (\`name\`(20))
) ENGINE=InnoDB;

CREATE TABLE \`stays\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`room_id\` int unsigned NOT NULL,
  \`guest_id\` int unsigned NOT NULL,
  \`status\` enum('held','paid') NOT NULL,
  \`updated_at\` timestamp DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  CONSTRAINT \`stays_room\` FOREIGN KEY (\`room_id\`)
    REFERENCES \`rooms\` (\`id\`),
  CONSTRAINT \`stays_guest\` FOREIGN KEY (\`guest_id\`)
    REFERENCES \`guests\` (\`id\`) ON DELETE CASCADE
) ENGINE=InnoDB;`,
    tables: [
      {
        name: "rooms",
        color: "teal",
        left: 5,
        top: 30,
        width: 210,
        columns: [
          { name: "id", type: "int unsigned", key: "primary" },
          { name: "number", type: "varchar(10)" },
          { name: "beds", type: "tinyint unsigned" },
        ],
      },
      {
        name: "guests",
        color: "rose",
        left: 5,
        top: 220,
        width: 210,
        columns: [
          { name: "id", type: "int unsigned", key: "primary" },
          { name: "name", type: "varchar(150)" },
          { name: "phone", type: "varchar(20)" },
        ],
      },
      {
        name: "stays",
        color: "blue",
        left: 275,
        top: 90,
        width: 240,
        columns: [
          { name: "id", type: "int unsigned", key: "primary" },
          { name: "room_id", type: "int unsigned", key: "foreign" },
          { name: "guest_id", type: "int unsigned", key: "foreign" },
          { name: "status", type: "enum('held','paid')" },
          { name: "updated_at", type: "timestamp" },
        ],
      },
    ],
    relationships: [
      { from: "stays.room_id", to: "rooms.id" },
      { from: "stays.guest_id", to: "guests.id" },
    ],
    importLog: ["Column stays.updated_at: ON UPDATE CURRENT_TIMESTAMP is not kept"],
  },
  steps: {
    title: "Generate the diagram with mysqldump",
    description:
      "The option --no-data makes a small file that has the tables and none of their rows.",
    steps: [
      {
        title: "Write the file",
        description:
          "Use the user you normally connect with. For a single table, run the second line in the MySQL client and copy the statement it prints, with a semicolon at its end.",
        commands: ["mysqldump -u root -p --no-data shop > shop.sql", "SHOW CREATE TABLE users;"],
      },
      {
        title: "Generate",
        description:
          "Paste the text and check that the database found is MySQL, then choose Create diagram. The tables are placed for you, and you move them as you like.",
      },
      {
        title: "Go on working",
        description:
          "Draw a line between two columns for a key that is missing, add comments, and export MySQL again, or migrations for Laravel or AdonisJS.",
      },
    ],
  },
  limits: {
    title: "How MySQL's own features come through",
    description:
      "The diagram shows how tables are built and linked. Settings of the storage underneath are not part of it.",
    keptTitle: "Read and written back",
    kept: [
      "unsigned on number types, and AUTO_INCREMENT",
      "The values of enum and set, on the column they belong to",
      "An index on the start of a text, such as KEY (name(20))",
      "Comments of tables and columns, and the names of foreign keys",
    ],
    leftOutTitle: "Lost on the way in",
    leftOut: [
      "ON UPDATE CURRENT_TIMESTAMP: the column stays, without it",
      "PARTITION BY: the table comes in as one, without its partitions",
      "The expression of a computed column, which becomes a plain column",
      "Triggers, views and stored procedures",
    ],
  },
  questionsTitle: "Questions about MySQL diagrams",
  questions: [
    {
      id: "mariadb-dump",
      question: "Does it work with MariaDB?",
      answer:
        "Yes, as a database of its own, since the two differ in some types: MariaDB has a uuid type, for example, and MySQL does not. Use mariadb-dump with the same option, and choose MariaDB if it is not detected.",
      docsPath: "/docs/editor/databases/",
      docsLabel: "The five databases",
    },
    {
      id: "index-prefix",
      question: "Can I set the prefix length of an index?",
      answer:
        "Not in the editor. A length in the SQL you import is kept and is in the SQL you export, but there is no field for it, and DBML has no word for it.",
      docsPath: "/docs/editor/indexes/",
      docsLabel: "Indexes on part of a text",
    },
    {
      id: "draw-mysql-from-scratch",
      question: "Can I draw a MySQL database from scratch?",
      answer:
        "Yes. Make a new diagram for MySQL and add tables on the canvas or as code. The type list has the types of MySQL alone, and the Issues panel says what the database would refuse.",
      docsPath: "/docs/editor/issues/",
      docsLabel: "What the Issues panel checks",
    },
  ],
  docsPages: [
    { docsPath: "/docs/editor/tables/", label: "How to add tables" },
    { docsPath: "/docs/editor/relationships/", label: "Kinds of relationships" },
  ],
  related: ["sql-to-er-diagram", "laravel-migration-generator"],
  relatedExample: "school",
};
