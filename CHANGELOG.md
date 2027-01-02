# Changelog

All notable changes to DBTableSketch are documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

Every user-visible change adds a line under `[Unreleased]` in the same pull request. Release notes come only from this file; versions and dated sections are written by the release workflows, never by hand.

## [Unreleased]

### Fixed

- On the Users page with many accounts, the account you reach with the Tab key is always scrolled into view. In Safari it could stay out of view while the page was still scrolling, for example right after the End key.

## [1.0.0] - 2027-01-02

### In short

- **Draw a database or write it.** Tables, columns, relationships, groups and notes on a canvas, or the same diagram as DBML beside it. Each side follows the other.
- **Five databases.** PostgreSQL, MySQL, MariaDB, SQL Server and SQLite, each with its own types. A diagram can be switched from one to another.
- **Start from what you have.** Import SQL, a dump, DBML or a Rails `schema.rb`, or begin with one of five finished designs.
- **Take it with you.** Export SQL, DBML, migrations for Laravel and AdonisJS, images, PDF, or one HTML file that opens the diagram for somebody without an account.
- **Find mistakes early.** The Issues panel names what a database would refuse or what is easily forgotten, and often has a fix.
- **Keep track.** Tag versions, compare two of them on the canvas, and restore one.
- **Present it.** Show the canvas alone, and draw on it with a pen, arrows and a laser pointer.
- **Work with AI, in control.** Take a diagram to any AI chat and bring its suggestions back. You see them on the diagram first, and nothing changes until you apply it.
- **In your browser.** No account, nothing is uploaded, and it opens without a network once it has loaded.
- **On your own server.** One Docker container for teams, with live editing, discussions, public links, single sign-on, an assistant, a REST API and an MCP server.
- **Free, every feature.** No plans, no paid tiers, and the Apache-2.0 license.

### Upgrade notes

- The Docker image has a new address on GitHub's registry: `ghcr.io/dbtablesketch/dbtablesketch`, in place of `ghcr.io/shibbirweb/dbtablesketch`. Change it in your `compose.yaml` or your `docker run` command, once: this release and every later one are only at the new address, and a pull from the old one brings nothing new. Versions up to 0.1.0-beta.4 stay at the old address, and Docker Hub keeps `shibbirweb/dbtablesketch`.
- Servers of a version up to 0.1.0-beta.4 say "Could not check for updates" from now on, since the project's address on GitHub changed. Upgrade once by hand, and the check works again.

### Added

**Drawing**

- Draw on a canvas without edges: drag to move around, zoom from 10% to 200%, jump to a place with the minimap, and see the whole diagram with Fit to view.
- Press T for a table, N for a sticky note and Ctrl/Cmd+G to group the selected tables. A note has one of 8 colors and four text sizes.
- Groups have a name and a color, move with their tables, and are folders in the Tables list.
- Select several tables with Shift-click or a box, line them up or space them evenly with Arrange, and nudge them with the arrow keys. Guides and snapping to the grid help while you drag.
- Copy, cut, paste and duplicate tables with the lines between them, also into another diagram. Pasted in a text editor or a chat, they are DBML.
- Undo and redo say in plain words what they changed. An import or a new layout is one step.
- Reset all positions, in the canvas's `...` menu, lays the diagram out by its relationships. Lock a table to keep it in its place, or collapse it to its header, from its right-click menu.
- Choose what tables show: every column, keys only or names only, with or without comments. Focus (F) dims what is not linked to the selection.
- Ctrl/Cmd+F finds tables and columns. Ctrl/Cmd+K opens the command palette, which also finds actions, your other diagrams and pages of the documentation.
- Every action works from the keyboard, and screen readers hear what changes. Help > Keyboard shortcuts lists the shortcuts.
- Help > Take the tour shows the parts of the editor on an example where you can try everything. Nothing you do there is kept.
- A light and a dark theme, a grid of lines or dots, and fullscreen are in the View menu.
- There is no limit on the number of tables. Optimized view, in Preferences, keeps very large diagrams smooth, and View > Memory and performance shows what the browser uses.

**Tables and columns**

- The Tables list on the left has every table with its columns, keys and indexes. Type a whole table there without the mouse, and drag columns into another order.
- Tables have one of 12 header colors, a comment, and a width you drag or fit to the content with a double-click on a corner.
- The type field lists the types of your database and filters them as you type, with lengths such as `varchar(80)` and arrays on PostgreSQL. A type it does not know is kept as you wrote it.
- A column's attributes have its default value, auto increment or identity, unsigned on MySQL and MariaDB, and its checks. On SQL Server, identity has its own seed and increment.
- Enum values are typed, pasted and dragged into order under the column. On PostgreSQL an enum has a name, and several columns can share it.
- Primary keys, unique keys and indexes take one or several columns, and can be named and reordered.
- Check constraints go on a column or on the whole table, such as `price > 0`. Renaming a column writes its new name in the checks too.
- Tables of PostgreSQL and SQL Server can live in schemas, which you make, rename and delete in the table's settings.
- Templates, beside Add column, adds an `id` key, `created_at` and `updated_at`, or `deleted_at`, in the types of your database.
- File > Diagram settings has the name, a description, the default table color and column type, and how the ends of lines are drawn.

**Relationships**

- Drag from a column to another to link them, or choose Link to in the column's `...` menu. A table can link to itself.
- A column that looks like a foreign key, such as `user_id`, has a button under it that makes the link.
- Click a line to set one-to-one, one-to-many or many-to-one, optional ends, and what happens on delete and on update.
- Lines end in crow's feet or in labels such as `0..*`, and can show their kind or constraint name.
- Shape a line by dragging it, let Tidy line or Reset line put it in order again, and give it one of 12 colors.

**Databases**

- A diagram is for PostgreSQL, MySQL, MariaDB, SQL Server or SQLite. Switch it in the status bar: types, defaults and enums are converted, and types without an exact match are listed.
- The Issues panel names what the database would refuse, such as two tables of one name or cascades SQL Server does not take. A badge on a table shows how many it has.
- It also warns about what is easily forgotten: a missing primary key, a foreign key without an index or a relationship, types that do not match. Many have a button that fixes them.

**Code**

- Code and Split, beside Canvas in the top bar, show the diagram as DBML. Each side follows the other, and your comments and spacing stay.
- The code editor completes, folds, finds and formats. Mistakes are listed with their line, and the canvas keeps the last good state until they are fixed.
- A short comment on top of new code shows the syntax by example. Delete it, and it stays away.
- Relationships are written on lines of their own or in the column, as you choose in Diagram settings. Preferences puts the code on the left or on the right.
- Download the code as a `.dbml` file, or copy a link that opens it as a new diagram.

**Import**

- File > Import reads SQL of all five databases, also dumps from `mysqldump`, `pg_dump` and `sqlite3`, and from Supabase, Neon, PlanetScale, Amazon RDS and Azure SQL.
- It also reads DBML, the `schema.rb` of a Rails application and diagram files: paste, upload or drop them. With File > Open, each starts a new diagram.
- Take a schema from a public GitHub repository by its address. The schema files of Rails and Laravel are found for you.
- Review shows what will come in before anything changes, and what was changed or left out, with its line. One undo takes the whole import back.
- Import into a diagram that has tables: foreign keys link to the tables that are there, and for names already taken you choose Keep both or Override existing.
- How to get your schema, in the import dialog, has the command for your database, and for Laravel, Prisma and Rails.
- Templates on the start page has five complete diagrams to begin with: Online shop, Blog, Team project tracker, Booking and School.
- A link can hold a schema and open it as a new diagram: `#ddl=` for SQL, `#dbml=` for DBML, `#gh=` for a file on GitHub and `#patch=` for changes as JSON.
- Tools on the start page turns SQL or DBML into a diagram without opening the editor first, and has an SQL formatter for all five databases.

**Export**

- File > Export writes the whole diagram, the selected tables or one group. Every file is made in your browser.
- SQL for the diagram's database, with comments, `DROP TABLE` and one transaction as options. What the database would refuse is left out or changed, and a comment says so.
- Laravel migrations for Laravel 13, a Laravel Blueprint draft, and AdonisJS migrations for version 7 or 6, for diagrams of every database.
- DBML, and the diagram itself as JSON, which opens again with everything in it.
- Images as WebP, PNG, JPG or SVG, in the look of the canvas or plain for print.
- PNG and SVG can hold the diagram itself: open such an image in the app, and you can go on editing. Include the diagram turns it on and off.
- An HTML file for somebody without an account: opened in a browser, it goes to the app and shows the diagram as a new one.
- A PDF of the diagram on one page, in its own size, A4 or A3, with text you can search.
- Markdown for AI, a short text of the schema to paste into a chat or keep in your repository.

**Saving and versions**

- Without a server, diagrams are kept in your browser or in a file on your computer. In Chrome and Edge, Save writes that file; other browsers download it.
- Autosave keeps your work as you go. After a crash or a closed tab, the app offers the changes that were not saved.
- When a linked file was changed elsewhere, Save merges both versions, and asks only where both changed the same thing. Two tabs with one diagram merge in the same way.
- File > Switch diagram goes to another recent diagram, and File > Make a copy makes a new one or adds the tables to a diagram you have.
- File > Lock diagram makes a finished diagram read-only wherever it is opened, until somebody who can edit it unlocks it. View > Read-only is for your own tab alone.
- File > Tag a version keeps a named copy with a note. The History tab opens, restores and deletes versions.
- Compare a version with the diagram as it is now, or with another version, on the canvas or as a list: what was added, changed and removed.
- The app on the website opens without a network once you have visited it, and can be installed with Help > Install app. It says when a new version is ready, and never reloads by itself.

**Docs view**

- Every diagram has docs, a reference to read, behind Docs in the top bar: its tables by schema and group, its enums, and a page for each table with its columns, indexes, checks and links.
- Search finds any table or column, Copy link leads right to it, and Show on canvas goes to its place in the diagram.
- Download PDF makes a data dictionary of it, with a cover, a contents page and a page for each table. It is in File > Export too.

**Presenting**

- Present, in the top bar, shows the canvas alone for a meeting or a screen share. Nothing in the diagram can be changed meanwhile.
- Draw on it with a laser pointer, a pen, a highlighter, arrows, boxes and text, in five colors and three sizes. Move, erase or undo what you drew; it is gone when you stop.
- On a server, people who present the same diagram can share their drawings and laser with each other while they draw.

**AI**

- Edit > Take to your AI copies your question and the schema for any AI chat. Paste the answer back, and you see its changes on the diagram before you apply them.
- Every review of changes says first what would be removed, and which issues the changes add or solve. Nothing changes until you click Apply, and one undo takes it back.
- AI prompts, in Tools, let any AI chat design a new database for you and answer with a link that opens it as a diagram.
- An AI agent in your browser can open a schema it wrote, read the open diagram and suggest changes, in browsers with WebMCP. Preferences turns this off.
- On a server, an assistant beside the canvas answers questions about the diagram, and can design, add, arrange, explain or review tables. It uses OpenAI, Anthropic or a model of your own.
- On a server, what the assistant finds in a review comes as cards with the reason and the change. Apply one, take several together, or dismiss them.
- On a server, you can use the assistant with an AI key of your own, from Settings > Account. It is stored encrypted and never shown again.

**Sharing**

- A snapshot link shares a copy of a diagram from your browser. The copy is in the link itself, and no server gets it.
- On a server, a diagram drawn at `/draw` has a snapshot link too. The server keeps that copy, and the admin can let such links expire.
- On a server, a public link shows a diagram to anyone, read-only, with its docs and the names and dates of its versions. It follows every save, and can be closed or replaced.
- On a server, Copy as Markdown gives a link or a picture of a public diagram for a README, and the picture is kept up to date.
- On a server, a diagram or its docs can be embedded in another web page. A private diagram asks its readers to sign in there.
- On a server, Manage access decides for each diagram who can view, comment, edit or manage access, for people and for groups.
- On a server, a guest can be invited to one diagram, to view or comment, and sees nothing else.

**Teams and live editing**

- On a server, everybody who has a diagram open sees each change at once, in the canvas and in the code. Undo takes back only your own steps.
- On a server, you see who is here: avatars in the top bar, and pointers, selections and code cursors with names. Click an avatar to follow that person.
- On a server, when two people change the same thing at once, the last change stays and both read what happened.
- On a server, a lost connection costs no change: go on editing, and what is waiting is sent once the connection is back.
- On a server, discussions are about a table, a group, a note or the whole diagram, with replies, mentions, unread marks and Resolve. Badges on the canvas show where people talk.
- On a server, a thread is pinned right on the canvas: choose Thread (C) and click a spot. On a table or a group, the pin moves along.
- On a server, teams have owners, admins and members, and groups with a default level of access. Folders sort the diagrams.
- On a server, the dashboard shows your diagrams as cards with a picture, with favorites, and the ones shared with you. Move to takes a diagram to a team or back.
- On a server with email, you hear of mentions, new messages and diagrams shared with you while you are away. Settings > Notifications turns each kind off.

**Self-hosting**

- The server is one Docker container with every feature, for amd64 and arm64, with one port and one volume. It is on GitHub's registry and on Docker Hub, as `shibbirweb/dbtablesketch`.
- Each stable release also has the server as a single file for Linux, macOS and Windows, with checksums and proof of where it was built.
- On a server, data is kept in SQLite with nothing to set up, or in PostgreSQL 15 or later, also over an encrypted connection.
- On a server, the first visit leads to a page that makes the admin account, with a setup token if you want one.
- On a server, people can draw without an account at `/draw`. Save to account moves such a diagram to the server, and the admin can turn `/draw` off or limit its tables.

**Administration**

- On a server, the admin decides who can make an account: people with an invitation, or everybody with Public sign-up, which is off at first.
- On a server, Settings > Users lists the accounts, and invites, suspends and deletes people. There can be several admins, and none of them sees other people's diagrams by being one.
- On a server, people can sign in with your OpenID Connect provider. Its groups can fill teams, and passwords can be turned off.
- On a server, an audit log says who changed what, one for the server and one for each team, to filter and export as CSV or JSON.
- On a server, email is set up in Instance settings, with a test that says what failed. People can then replace a forgotten password by themselves; without email, `dbtablesketch reset-password` does it.
- On a server, people change their name, photo, email and password under Settings > Account, sign out everywhere, and can delete their account.
- On a server, the admin can limit the assistant's messages in a day, and decides whether people may use AI keys of their own, and with which providers.
- On a server, an update check can look for new releases by hand or once a day. It is off at first.

**API and MCP**

- On a server, a program can list and read diagrams over a REST API at `/v1`, as JSON or Markdown, and make new ones from SQL, DBML or JSON.
- On a server, Settings > API tokens makes tokens for your own diagrams or for one team, to read or also to write. Each one ends at a set time and can be revoked.
- On a server, AI agents connect through MCP at `/mcp` to read diagrams and make new ones. Connect an agent, in Settings > API tokens, has the settings to copy.
- On a server, programs and agents can propose changes to a diagram. The Proposals tab shows them on the canvas, and nothing changes until a person applies them.
- On a server, the admin can turn the API and MCP off, or limit how many requests a token may make in a minute.
- The website has a reference of the REST API and of the MCP tools, made from the files of each release, and `/agents.md` for agents that write links to diagrams.

**Website**

- The documentation covers what the app and the server do, with a search, and as text for AI agents at `/llms.txt`.
- Five finished designs under `/examples/` have their diagram and their SQL, and pages on SQL, DBML, PostgreSQL, MySQL, Laravel and AI chats show what comes through.
- The website and its app count which pages and tools you use, with Google Analytics, only if you choose Accept. Nothing of a diagram is sent, and your own server has nothing of this.

### Changed

- The app no longer asks where new diagrams are saved before you have seen it. A new diagram opens right away, and its first Save asks where to keep it. Preferences still has where new diagrams are saved.
- Your diagrams lists work that you never saved, such as after closing the tab, under Not saved yet: open it again and go on, or discard it. Don't save now throws such work away for good.
- In a narrow window, the editor's top bar shows the save status as an icon. Click it to save.
- The status bar shows the memory and the frame rate from the start. View > Memory and performance turns them off, and your browser remembers it.
- The top menu of the website has Sponsor, which leads to the page about sponsors.
- Help > About leads to the website, what is new, the form for a problem and the place for questions, and has a Sponsor button. It opens a page that says what sponsors pay for and how to help without money.
- The website and the app in the browser have moved to https://dbtablesketch.com. Diagrams saved in your browser do not move by themselves: if you have a `.dbts.json` file of one, open it there with File > Open.
- Diagram files have format version 9. Files of earlier versions open as before; 0.1.0-beta.4 and older open a new one read-only, so upgrade a server before it takes such files.
- A beta brings the server as a Docker image alone. The single files for Linux, macOS and Windows come with each stable release.

### Fixed

- On Windows, tables you copy with Ctrl+C are pasted with Ctrl+V again. Before, nothing happened, since Windows changes the line ends of copied text and the app did not know its own copy any more.
- On a server on Windows, a new password that a PowerShell script sends to `reset-password --password-stdin` works at the sign-in. Before, an invisible mark that Windows PowerShell can send first became part of it.
- On the Users page of a server, the keyboard goes on from the search when the account it was at is gone from the list. Before, it could start over at the top of the page.
- On a Mac, the editor's top bar fits a window 768 pixels wide, such as a tablet held upright. Before, its last button was cut off there.
- An arrow key pressed right after you dragged a table or a note goes on from where you dropped it. Before, on a slow computer, it could put it back to where the drag began.
- Holding an arrow key on the divider beside the code moves it by every step. Before, a slow computer could lose some of them.
- In Safari, a pinch on the trackpad zooms the canvas around the pointer. Before, it zoomed the whole page.
- Tab pressed quickly from table to table keeps the focus. Before, it could be lost when the view was still moving.
- Tab from a table that has just come into view always reaches its comment icon. Before, it could skip it on a Mac.
- When you open a very large diagram, the note about drawing stays until the last table in view is there.
- On a server, typing in a very large diagram no longer stops for a moment while the app prepares its picture.
- In Safari, a click on the mark of folded code opens it again.
- In Safari, a text you write while presenting stays where you typed it. Before, it jumped up a line, and a double-click or the Move tool missed it.
- In Safari, Option+Tab goes from table to table in reading order, as Tab does in other browsers, and leaves out none that is out of view.
- In Firefox, the app deletes the files of its old versions once no tab uses them. Before, each new version took more room in the browser.
- On a server, a diagram saved from Safari gets its picture on the card in the list too. Before, Safari could not write the picture in the one format the server took.
- In Safari, tables you copy are also on the clipboard as DBML, for a text editor or a chat, and Copy DBML link copies the link. Before, Safari could refuse both.
- A table that you let go where a guide lines it up with another table stays there. Before, it could jump to the grid and back for a moment.
- A line that you shape by its handles, or bend, follows the pointer. Before, with Snap to grid on, it could stay more than a whole step behind.
- A line stays selected when you let go of its handle beside it. Before, its handles and its options closed.
- An answer over 10 MB, pasted into Take to your AI, is refused at once. Before, the newest Chrome could stand still for minutes.
- In Firefox, an import says that a statement is nested too deeply to read. Before, it showed the browser's own words.
- The text of a red button, such as Delete, is easier to read while the pointer is on it.
- A redo pressed right after an undo is no longer lost when the undo has not finished yet.
- Undo pressed right after quick arrow keys takes back the whole move, and the same for the steps of a table's width. Before, on a slow computer, the table could stay where the last key put it.
- After Take the tour the canvas is where it was before, at the same zoom, however quickly you go through the steps. Before, in a small window, it could stay at another place and zoom.
- SQL of a PostgreSQL diagram that you switched to MySQL or MariaDB runs there: defaults for UUIDs, foreign keys over several columns, sample times and checks are written as those databases take them.
- SQL of a diagram that you switched between any other two databases runs there too. What the new database does not take is left out, and a comment says why.
- SQL export for MySQL puts the defaults of `text` and `json` columns, `CURRENT_DATE` and `CURRENT_TIME` in parentheses, which MySQL needs. Laravel and AdonisJS migrations do too.
- SQL export runs when a check of one column names another (MySQL and SQL Server) or a column that a foreign key changes (MariaDB), and a foreign key on SQL Server loses only the action that the server refuses.
- SQL that the app exported is imported for the database it was written for. Before, a MariaDB export was read as MySQL.
- SQL import and export for SQL Server keep the comments of indexes and keys, and a dump of PostgreSQL 15 or older no longer brings a warning about the owner of a sequence.
- Two relationships between the same columns each keep a line of their own in the code, and deleting one leaves the other.
- A new diagram that you have not changed yet opens again after a reload. Before, the app said that it was not in this browser.
- A keyboard shortcut pressed right after a dialog or a menu closes works. Before, it was lost while the dialog or menu faded out. That is so after the command palette too.
- In a narrow window, nothing in the editor's top bar lies over its neighbor any more, down to the width of a phone. Present, the lock and the badges show only their icons there.
- After you restore unsaved changes, you can go on editing at once. Before, the tab could say that the diagram was open in another tab.
- A new name from the list of diagrams is no longer undone by another tab that has the diagram open.
- While presenting, the view scrolls when you draw or move a drawing near its edge.
- In the browser app, the logo on the list of diagrams and on the Tools pages leads back to the website.
- In Diagram settings, the list of types under Default column type keeps its width when you choose a type with a length, such as `varchar`. Before, it shrank to a narrow strip, and the field for the length took the whole row.
