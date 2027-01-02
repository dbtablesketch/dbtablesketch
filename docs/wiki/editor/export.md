---
title: Export
searchTitle: Laravel, AdonisJS and SQL export
description: Get SQL, DBML, Laravel or AdonisJS files, documentation, an image, a PDF or an HTML file out of a diagram, for all of it or a part, and what each format can and cannot hold.
---

Choose **File > Export** (Ctrl+E, or Cmd+E on a Mac), then a format. The
dialog asks for three things:

1. **What to export**: **Whole diagram**, **Selected tables** or **A group**.
2. **Format**.
3. **Options**, when the format has some.

**Download** writes the file from the diagram as you see it, with changes you
have not saved yet. The file is made in your browser and sent nowhere.

A diagram with [issues](./issues.md) can be exported too.

## Which format to choose

| You want | Choose |
| --- | --- |
| To create the tables in a database | [SQL](#sql) |
| To keep or send the whole diagram | [JSON](#json) |
| To send the diagram to someone who does not use DBTableSketch | [HTML file](#html-file) |
| The schema as text you can edit | [DBML](#dbml) |
| Files for a Laravel application | [Laravel migrations](#laravel-migrations) or [Laravel Blueprint](#laravel-blueprint) |
| Files for an AdonisJS application | [AdonisJS migrations](#adonisjs-migrations) |
| To give the schema to an AI assistant | [Markdown for AI](#markdown-for-ai) |
| A document to read or print | [Data dictionary (PDF)](#data-dictionary-pdf) |
| A picture | [An image](#images) |
| A picture that opens as a diagram again | [PNG or SVG with the diagram in it](#the-diagram-in-an-image) |
| The diagram on one page, to print or send | [PDF](#pdf) |

## A part of the diagram

With **Selected tables** or **A group**, only those tables are written.
Relationships to other tables are left out. The columns stay.

- **Laravel migrations** and **AdonisJS migrations** name each foreign key left
  out in a comment.
- **Markdown for AI** still names the other table, marked "(not in this
  export)".

## SQL

Writes a `CREATE TABLE` statement for each table, with keys, checks, indexes
and enums. Foreign keys come at the end as `ALTER TABLE`, and on SQLite inside
each table.

Only the diagram's own database can be chosen. For another one,
[switch the diagram](./databases.md#switch-to-another-database) first, or
switch a copy of it.

| Option | At first | What it does |
| --- | --- | --- |
| **Include table and column comments** | On | Writes the comments too |
| **Start each table with DROP TABLE IF EXISTS** | Off | Removes tables of the same name first, **with their data** |
| **Wrap everything in one transaction** | Off | If one statement fails, none counts. Not on MySQL and MariaDB. |

The SQL creates a new schema. It does not compare with a database you have,
so it has no `ALTER TABLE` for what changed.

If the database would refuse something, such as a table without columns, it is
left out or changed, and a comment in the file says so.

**Not in the file**: positions, colors, groups, sticky notes and sample rows.

## JSON

Writes everything: tables, relationships, groups, notes, colors, positions
and the diagram's settings. It is the same content as a [`.dbts.json` file](../reference/file-format.md).
[Open it](./saving.md#open-a-diagram) to go on working, or
[import it](./import.md#a-diagram-file) into another diagram.

The file is a copy. Later saves do not change it, and it has no
[versions](./versions.md).

## HTML file

**HTML file**, under **Code**, writes one file that ends in `.dbts.html`. Send it
to somebody, and a double click opens it in their browser. They need no account
and install nothing.

- The file opens DBTableSketch with the diagram, as a new diagram of their own. It
  is not saved until they save it. The export dialog names the address of the app
  that the file opens.
- Opening the app needs a connection. The diagram itself stays in the browser and
  is sent to no server.
- A diagram that is too large to hand over with one click, or a browser without a
  connection or JavaScript, shows a page with the diagram's name and what to do.
  **Save the diagram** on it gives a `.dbts.json` file.
- **Open file** in DBTableSketch [takes the file too](./saving.md#open-a-diagram).

**Whoever has the file can open the diagram**, with its comments, notes and sample
rows. To send only a part, choose **Selected tables** or **A group**: nothing else
is in the file then.

## DBML

Writes tables, columns, relationships, enums, indexes, checks, comments,
groups with their colors, sticky notes and sample rows. If you wrote the
diagram [as code](./code-mode.md), you get your own text back, with your
comments and spacing. [DBML](../reference/dbml.md) explains the language.

**Not in the file**: positions, sizes and how lines are bent.

## Laravel migrations

Downloads a zip with one migration for each table, for Laravel 13. Unpack it
in the root of your application, look at the files, and run
`php artisan migrate`.

- The files are in the order the foreign keys need. Tables that point to each
  other in a circle get their foreign keys in one more migration at the end.
- A type that Laravel has no method for is written with `rawColumn`.
- Checks and PostgreSQL enums are written as SQL.
- Foreign key checks are off while the migrations run, and on again after.

**Not in the file**: positions, colors, groups, sticky notes and sample rows.

## Laravel Blueprint

Downloads a `draft.yaml` with a model for each table, for the
[Blueprint](https://blueprint.laravelshift.com/) package. Put it in the root
of your application and run `php artisan blueprint:build`.

A draft can say less than a diagram. For example, it has no checks and no
names of indexes. Comments at the top of the file list everything that was
left out or changed. When that matters to you, use Laravel migrations.

## AdonisJS migrations

Downloads a zip with one Lucid migration for each table. Choose **AdonisJS 7**
or **AdonisJS 6** under **AdonisJS version**. Unpack it in the root of your
application, look at the files, and run `node ace migration:run`.

- The files are in the order the foreign keys need. Tables that point to each
  other in a circle get their foreign keys in one more migration at the end.
- Schemas and enum types of PostgreSQL are made in a migration before the
  tables.
- A type that has no method of its own is written with `specificType`.
- What a migration cannot say otherwise is written as SQL.

**Not in the file**: positions, colors, groups, sticky notes and sample rows.

## Markdown for AI

Writes the schema as a short text for an AI assistant: tables with their
columns, keys, indexes and checks, then relationships, enums, groups and
notes. Paste it into a chat, or keep it in your repository.

Moving tables or changing colors does not change the text.

To ask a chat a question and bring its changes back into the diagram, use
[Take to your AI](../ai-and-programs/your-own-ai.md#take-to-your-ai).

To have a chat design a new database, use
[AI prompts](./links-and-tools.md#ai-prompts).

## Data dictionary (PDF)

Writes a PDF with a cover, a table of contents and a page for each table: its
columns with types and comments, indexes, checks and foreign keys. The table
names are links. Comments make it useful, so
[write them](./columns.md#comments) first.

The same content is on the screen in the
[documentation of a diagram](./docs-view.md), which also names the letters
that the PDF cannot show.

## Images

| Format | Good for |
| --- | --- |
| **WebP** | Documents and chats. The smallest file. |
| **PNG** | A sharp image without loss, with a transparent background if you like |
| **JPG** | Programs that do not open WebP |
| **SVG** | Any size without blur. Text stays text. |

- **Style**: **Online docs** looks like your canvas, in the theme you use now.
  **Print** is white, without grid and shadows.
- **Quality**, for WebP and JPG: **Standard (fast)** or **High quality**.
- **Scale**, not for SVG: **Standard (1.25x)** or **Large (2x)**.
- **Background**, for PNG and SVG: transparent, or not.

Safari cannot write WebP, and the app says so when you click **Download**. Choose
PNG or JPG there.

The image shows every table in full, also those outside the view.

An image can have up to 25 megapixels, and 16,384 pixels on each side. The
dialog says when it is too large: choose the smaller scale, export a group,
or use SVG or [PDF](#pdf).

If an SVG looks different on another computer, that computer has other fonts:
the file does not contain any.

### The diagram in an image

PNG and SVG have the option **Include the diagram**. The picture looks the same,
and the file also holds the diagram:
[open the image](./saving.md#open-a-diagram) in DBTableSketch, and you have a
diagram that you can change.

**Whoever has the image can open the diagram**, with its comments, notes and
sample rows, which the picture does not show. Only the tables you export are in
it. Turn the option off to give away the picture alone.

- It is on when the dialog opens. For a private diagram on a self-hosted server it
  is off.
- Some chats and websites convert the images you upload, and the diagram is lost
  then. Send the image as a file, or use an [HTML file](#html-file).

## PDF

**PDF**, under **Image**, writes the diagram on one page, as the canvas shows
it. Shapes stay sharp at any size, and you can search and copy the text. Every
table is there in full, also those outside the view.

- **Style**: **Online docs** or **Print**, as for [images](#images).
- **Page size**: **Fit to diagram** makes a page as large as the diagram. **A4**
  and **A3** make a large diagram smaller to fit on the paper, upright or on its
  side. A small one is not enlarged.

The dialog says how large the page is, and at how many percent the diagram is
drawn when it is made smaller. If the names get too small to read on paper,
export a group or the selected tables, or choose A3.

The fonts are in the file, so it looks the same on every computer. They have the
same letters as the [documentation as PDF](./docs-view.md#download-as-pdf):
others are drawn as boxes, and a message says which.

For a list of the tables with their columns and comments, use the
[data dictionary](#data-dictionary-pdf).
