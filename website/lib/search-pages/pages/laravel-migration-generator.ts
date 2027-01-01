import type { SearchPage } from "../search-pages";

export const laravelMigrationGenerator: SearchPage = {
  id: "laravel-migration-generator",
  path: "/laravel-migration-generator/",
  name: "Laravel migration generator",
  title: "Laravel Migration Generator, Free Online",
  description:
    "Generate Laravel migrations from a database diagram or from the SQL of an existing database. One file for each table, in the right order. Free.",
  heading: "Laravel migration generator",
  intro:
    "Draw your tables, or bring them from a database you have, and download a Laravel migration for each one. The files are in the order the foreign keys need, so php artisan migrate runs them as they are.",
  ownStart: { label: "Start from your SQL", appPage: "tools/sql-to-diagram" },
  example: {
    title: "Two tables of a concert calendar",
    description:
      "A venue has many concerts, and deleting a venue deletes its concerts. The table concerts has a bit of everything: a foreign key, an enum, a price, the timestamps of Eloquent and an index over two columns.",
    format: "ddl",
    dialect: "mysql",
    fileName: "concerts.sql",
    text: `CREATE TABLE venues (
  id bigint unsigned AUTO_INCREMENT PRIMARY KEY,
  name varchar(120) NOT NULL,
  city varchar(80) NOT NULL
);

CREATE TABLE concerts (
  id bigint unsigned AUTO_INCREMENT PRIMARY KEY,
  venue_id bigint unsigned NOT NULL,
  title varchar(160) NOT NULL,
  starts_at datetime NOT NULL,
  price decimal(8,2) NOT NULL DEFAULT 0,
  status enum('draft','on_sale') NOT NULL DEFAULT 'draft',
  created_at timestamp NULL,
  updated_at timestamp NULL,
  INDEX concerts_status_starts_at_index (status, starts_at),
  FOREIGN KEY (venue_id) REFERENCES venues (id)
    ON DELETE CASCADE
);`,
    tables: [
      {
        name: "venues",
        color: "blue",
        left: 6,
        top: 50,
        width: 190,
        columns: [
          { name: "id", type: "bigint unsigned", key: "primary" },
          { name: "name", type: "varchar(120)" },
          { name: "city", type: "varchar(80)" },
        ],
      },
      {
        name: "concerts",
        color: "teal",
        left: 244,
        top: 50,
        width: 270,
        columns: [
          { name: "id", type: "bigint unsigned", key: "primary" },
          { name: "venue_id", type: "bigint unsigned", key: "foreign" },
          { name: "title", type: "varchar(160)" },
          { name: "starts_at", type: "datetime" },
          { name: "price", type: "decimal(8,2)" },
          { name: "status", type: "enum('draft','on_sale')" },
          { name: "created_at", type: "timestamp" },
          { name: "updated_at", type: "timestamp" },
        ],
      },
    ],
    relationships: [{ from: "concerts.venue_id", to: "venues.id" }],
  },
  exampleText: {
    id: "migration",
    place: "after-example",
    query: "SELECT migration FROM migrations;",
    title: "The migration the app writes for concerts",
    description:
      "This is the second file of the download, word for word. The one for venues comes before it, since concerts points there.",
    fileName: "create_concerts_table.php",
    format: "php",
    text: `<?php

// Untitled diagram
// Laravel migration for MySQL, exported from DBTableSketch

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::disableForeignKeyConstraints();

        Schema::create('concerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('venue_id')->constrained('venues')->onDelete('cascade');
            $table->string('title', 160);
            $table->dateTime('starts_at');
            $table->decimal('price', 8, 2)->default(0);
            $table->enum('status', ['draft', 'on_sale'])->default('draft');
            $table->timestamps();
            $table->index(['status', 'starts_at'], 'concerts_status_starts_at_index');
        });

        Schema::enableForeignKeyConstraints();
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::disableForeignKeyConstraints();

        Schema::dropIfExists('concerts');

        Schema::enableForeignKeyConstraints();
    }
};
`,
    copyLabel: "Copy the migration",
  },
  steps: {
    title: "From a diagram to php artisan migrate",
    description: "The app makes the files in your browser and sends them nowhere.",
    steps: [
      {
        title: "Bring or draw the tables",
        description:
          "Import the CREATE TABLE statements of your database, or let Laravel write them: this command saves them in database/schema. Without a database, draw the tables on the canvas.",
        commands: ["php artisan schema:dump"],
      },
      {
        title: "Export",
        description:
          "Choose File > Export, then Laravel migrations. Take the whole diagram, some tables or one group. You get a zip with a file for each table.",
      },
      {
        title: "Unpack and run",
        description:
          "Unpack the zip in the root of your application, where its files land in database/migrations. Read them, then run them on a database that does not have these tables yet.",
        commands: ["php artisan migrate"],
      },
    ],
  },
  limits: {
    title: "What is in the migrations",
    description:
      "They are written for Laravel 13 and for the database of your diagram, which can be any of the five the app knows.",
    keptTitle: "Written for you",
    kept: [
      "Laravel's own methods where they make the same type: id(), foreignId(), string(), timestamps()",
      "Foreign keys with what happens on delete and on update",
      "Indexes and unique keys, with their names",
      "Types without a method, as rawColumn, and checks and PostgreSQL enums as SQL",
    ],
    leftOutTitle: "Not part of it",
    leftOut: [
      "Changes to a table that exists: each file creates a whole table",
      "Models, for which there is another export, Laravel Blueprint",
      "Foreign keys to tables you did not select, which a comment names",
      "Sample rows, notes, colors and positions",
    ],
  },
  questionsTitle: "Questions about Laravel migrations",
  questions: [
    {
      id: "migrations-from-existing-database",
      question: "Can I generate migrations from an existing database?",
      answer:
        "Yes. Import its structure as SQL and export Laravel migrations. If you use schema:dump for that, leave out --prune, which deletes the migrations you have.",
      docsPath: "/docs/editor/import/",
      docsLabel: "Commands that get your schema",
    },
    {
      id: "circular-foreign-keys",
      question: "What if two tables point to each other?",
      answer:
        "Then no order is right for both. The tables are created first, and one more migration at the end adds the foreign keys that close the circle.",
      docsPath: "/docs/editor/export/",
      docsLabel: "How migrations are ordered",
    },
    {
      id: "models-and-blueprint",
      question: "Does it generate Eloquent models too?",
      answer:
        "Not by itself. The export Laravel Blueprint writes a draft.yaml with a model for each table, and the Blueprint package builds the classes from it.",
      docsPath: "/docs/editor/export/",
      docsLabel: "The Laravel Blueprint export",
    },
  ],
  docsPages: [
    { docsPath: "/docs/editor/export/", label: "Laravel, AdonisJS and other exports" },
    { docsPath: "/docs/editor/relationships/", label: "On delete and on update" },
  ],
  related: ["mysql-er-diagram", "ai-er-diagram"],
  relatedExample: "blog",
};
