---
title: Getting started
searchTitle: Make your first database diagram
description: Make your first diagram by hand or from SQL, save it, and run DBTableSketch on your own server.
---

The first sections use
[the app on this site](https://dbtablesketch.com/app/), with nothing
to install. The last ones are about a server of your own, where people can work
together.

## Take the tour

The tour points at the parts of the editor, one after the other, and takes a few
minutes. Start it with **Start the tour** on the start page, which shows the
offer until you have a diagram or click **No thanks**. Later, choose **Help >
Take the tour** in the editor: it opens in a new tab, so the diagram you have
open stays as it is.

It runs on a copy of the **Online shop** template. Try out whatever you like:
nothing you change there is kept. **Next** and **Back** go from step to step, and
**Skip tour** or Escape ends it.

## Create a diagram

1. Open [the app](https://dbtablesketch.com/app/).
2. Click **New diagram**, type a name, pick **PostgreSQL** under
   **Database** and click **Create**.

The empty diagram opens in the editor. The canvas is in the middle, and the
**Tables** list, where you edit columns, is on the left.

The top bar says `not saved yet`. Press Ctrl+S (Cmd+S on a Mac) and choose
**Browser** to keep the diagram in this browser. From then on it saves itself.

To look at a finished diagram first, click one of the
[templates](./editor/saving.md#start-from-a-template) below the list of your
diagrams. It opens as a diagram of your own that you can change.

## Draw two tables

This makes a `users` table and a `posts` table that belongs to it.

1. Press `T`. A table appears with an `id` primary key, and its name is
   ready to type over in the Tables list. Type `users` and press Enter.
2. Click **Add column**, type `email` and press Enter. In the type field,
   type `varchar(255)` and press Tab.
3. Click an empty part of the canvas and press `T` again. Name this table
   `posts`.
4. Click **Add column**, type `user_id` and press Enter. New columns are
   `bigint`, the same type as `users.id`, so leave the type as it is.
5. Under the column, click **Link to users.id?**. A line now joins the two
   tables: `user_id` is a foreign key.

Drag a table by its header to move it. To draw a line yourself, point at a
table and drag from the dot beside a column to a column of another table.
Click a line to change what kind of relationship it is and what happens on
delete.

Made a mistake? Ctrl+Z (Cmd+Z on a Mac) undoes any step. [Keyboard
shortcuts](./editor/keyboard-shortcuts.md) lists what else the keyboard does.

## Start from SQL instead

If the database already exists, let DBTableSketch draw it.

1. In a diagram, choose **File > Import** (Ctrl+I, or Cmd+I on a Mac).
2. Choose **Paste text** and paste your `CREATE TABLE` statements. To try
   it, use these:

   ```sql
   CREATE TABLE users (
     id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     email varchar(255) NOT NULL UNIQUE
   );

   CREATE TABLE posts (
     id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
     title varchar(200) NOT NULL
   );
   ```

3. Click **Next**. The format and the database are detected; correct them if
   they are wrong.
4. Click **Next** again to review what will be imported, then **Import**.

The tables are placed for you, with their relationships drawn. One undo
takes the whole import back.

For a database with many tables, open **How to get your schema** in the
first step. It has the command that writes the schema of each database to
copy. You can also drop an `.sql` file on the list of your diagrams, which
makes a new diagram from it. [Import](./editor/import.md) has the details.

## Save it and take it with you

The first **Save** asks where to keep a diagram. One kept in the browser saves
itself about a second after you stop editing. The top bar says whether
everything is saved, and where.

- **To keep a file**, choose **File > Save as**. In Chrome and Edge, **This
  device** writes a `.dbts.json` file to a folder you pick, and later saves
  update that file. In Firefox and Safari, **Download** downloads it.
- **To get SQL, code, an image or a PDF**, choose **File > Export** (Ctrl+E, or
  Cmd+E on a Mac) and pick a format. [Export](./editor/export.md) says what
  each one holds.
- **To go back to the list of your diagrams**, click the logo at the top
  left.

[Your diagrams and saving](./editor/saving.md) explains the rest.

## Pick a light or dark theme

The app and this site follow your system. The sun and moon button in the
header switches between light and dark. In the editor, **View > Theme** also
has **System**, which follows your system again.

## Run your own server

A server gives everyone an account and saves diagrams in one place. With
[Docker](https://docs.docker.com/get-started/get-docker/) installed, run:

```sh
docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/dbtablesketch/dbtablesketch:latest
```

The tag `latest` is there from version 1.0.0 on. Before that release, write `beta` in
its place.

1. Open `http://localhost:8080`. The first time, it shows **Set up this
   server**.
2. Enter your name, your email and a password of at least 12 characters, and
   click **Create admin account**. This account is the server's admin.
3. Click **New diagram**. Under **Start with**, choose an empty diagram, an
   import or a diagram file.

Diagrams, accounts and settings are kept in the `dbtablesketch-data` volume,
so they are still there when you replace the container. Do not delete that
volume.

Until the admin account exists, anyone who can open the address can create
it. Do the setup right away, and before other people can reach the server.

**Self-host** on this site's home page opens the Download page, which has the
command for the newest release.

Then:

- [Run it with Docker](./self-hosting/docker.md) has a Compose file and a
  setup token. Without Docker, [run it from a single file](./self-hosting/binaries.md).
- [HTTPS and a proxy](./self-hosting/https-and-proxy.md) comes before people
  use it over a network.
- [Accounts and settings](./self-hosting/accounts-and-settings.md) lets other
  people in, and [Users](./self-hosting/users.md) invites and manages them.
- [Email](./self-hosting/email.md) sends invitations and links for forgotten
  passwords.
- [Set up the assistant](./self-hosting/assistant.md) lets people ask an AI about
  their diagrams.
- [Backup and upgrade](./self-hosting/backup-and-upgrade.md) keeps it safe.

<InstallWithAi />

## Work together

On a server, people work on the same diagrams:

1. [Make a team](./working-together/teams.md) and invite people to it. A new
   diagram asks whether it is for the team or for you alone.
2. Open a diagram together. Everyone sees each change
   [as it is made](./working-together/live-editing.md).
3. Right-click a table and choose **Discuss** to start a
   [discussion](./working-together/discussions.md) about it. To write at any spot of the
   canvas, press `C` and click there.

[Access to a diagram](./working-together/access.md) says who can view, comment,
edit or manage, and how to invite a guest to a single diagram.

## Work with an AI

- **Anywhere**, click **AI** in the editor's top bar and choose **Take to your
  AI**. It copies your question with the diagram for any AI chat, and shows the
  changes in the answer [before you apply
  them](./ai-and-programs/your-own-ai.md).
- **On a server**, [the assistant](./ai-and-programs/assistant.md) answers beside
  the diagram once an admin has set it up, or you have set [your own AI
  key](./self-hosting/accounts-and-settings.md#your-own-ai-key). An AI agent
  [with a token](./ai-and-programs/connect-an-agent.md) can read your diagrams,
  make new ones and [propose changes](./ai-and-programs/proposals.md).

## Get help

Questions and ideas are welcome in the
[Discussions on GitHub](https://github.com/dbtablesketch/dbtablesketch/discussions).
Problems go to the
[issues](https://github.com/dbtablesketch/dbtablesketch/issues).
