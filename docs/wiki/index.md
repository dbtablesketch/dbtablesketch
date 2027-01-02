---
title: Introduction
searchTitle: User guide to the ER diagram tool
description: What DBTableSketch is, what differs between this site and your own server, and where your diagrams are kept.
---

DBTableSketch is an open source tool for database diagrams (ER diagrams).
You draw tables, columns and relationships on a canvas, or write them as
code in [DBML](./editor/code-mode.md), and each side follows the other. You
can also start from a schema you already have, and export the result as SQL,
code, images, a PDF or documentation.

It works with MySQL, MariaDB, PostgreSQL, SQL Server and SQLite.

## Two ways to use it

- **Browser: on this site.** [The app](https://dbtablesketch.com/app/) runs in
  your browser. There is nothing to install and no account.
- **Self-Hosted: on your own server.** You run DBTableSketch with
  [Docker](./self-hosting/docker.md) or from [a single
  file](./self-hosting/binaries.md). People sign in, and their diagrams are saved on
  the server.

The editor is the same in both: drawing, code, import and export. This is
what differs:

|                           | Browser                              | Self-Hosted                                      |
| ------------------------- | ------------------------------------ | ------------------------------------------------ |
| Account                   | None                                 | Each person has one                              |
| Diagrams are saved        | In your browser, or in a file        | On the server                                    |
| Open them somewhere else  | Take the file with you               | Sign in from any browser                         |
| Show a diagram to someone | A link with a copy, a file, an image | Also a public link, or embedded in another page  |
| Work with others          | Send them a copy                     | Teams, live editing and discussions              |
| Work with an AI           | Take a diagram to any AI chat        | Also an assistant, and agents that propose changes |
| Without an account        | Everything                           | A playground that keeps diagrams in your browser |
| Without a network         | [Opens and works](./editor/large-diagrams.md#work-offline) | An open diagram can be edited, and is saved later |

[Getting started](./getting-started.md) covers both. Sharing has pages on
[public links](./sharing/public-link.md), [embeds](./sharing/embeds.md) and
[snapshot links](./sharing/snapshot-links.md). Working together, on a server,
has pages on [teams](./working-together/teams.md),
[access to a diagram](./working-together/access.md),
[editing together](./working-together/live-editing.md) and
[discussions and threads](./working-together/discussions.md).

AI and programs has pages on [your own AI](./ai-and-programs/your-own-ai.md),
for both ways, and for a server on
[the assistant](./ai-and-programs/assistant.md),
[proposals](./ai-and-programs/proposals.md),
[API tokens](./ai-and-programs/api-tokens.md) and
[connecting an agent](./ai-and-programs/connect-an-agent.md).

## Where your diagrams are

**On this site**, a diagram stays on your computer: in the browser's own
storage, or in a file you choose. It is not uploaded. Another browser or
another computer does not see it, and clearing the browser's data for this
site deletes what is only there, so save a file of anything you want to
keep. [Your diagrams and saving](./editor/saving.md) has more.

**On your own server**, diagrams are in the server's database, on the
machine you run it on. Whoever runs the server is responsible for its
[backups](./self-hosting/backup-and-upgrade.md).

If you import a schema from GitHub, your browser asks GitHub for that file.

## Systems and browsers

You need a browser of today on Windows, macOS or Linux. Before a stable release comes out,
these have to pass the tests:

- **The app** in Chromium, the browser that Chrome and Edge are built on, on all three
  systems. On Windows, working with files and the installed app also in Edge itself.
- **The app** in Firefox on Linux, and on macOS in WebKit, the engine of Safari.
- **The server** as a file on Windows, macOS and Linux, and as a Docker image for
  `amd64` and `arm64`.

Firefox and Safari cannot do a few things, such as [saving into a file on your
computer](./editor/saving.md). The pages of these docs say where that is so.

## Free, with every feature

Every feature is there for everyone. There are no plans and no paid tiers,
and the number of diagrams you can have is not limited. DBTableSketch is
licensed under the [Apache License 2.0](../../LICENSE).

## Stable and beta

From version 1.0.0 on, this site has the app and these docs in two versions:

- **Stable** is the newest release, for everyday work.
- **Beta** has what the next release will have. Its pages are under `/next/` and have
  **Beta** at the top. Its app keeps its diagrams apart from those of the stable one, so
  take a diagram from one to the other as a file.

**Stable** and **Beta** above the list of these docs switch between the two. Until 1.0.0
is out, there is no switch, and the site has the newest changes.

A server runs the release you installed. Its **Help** menu leads to these docs, which can
describe something that an older release does not have. The [release
notes](https://github.com/dbtablesketch/dbtablesketch/releases) say what came with each
release, and the [changelog](../../CHANGELOG.md) lists every change.

## Next steps

- [Getting started](./getting-started.md): make a first diagram, then run
  your own server.
- [Templates](./editor/saving.md#start-from-a-template): open a finished diagram
  and change it.
- [The canvas](./editor/canvas.md): move around, zoom and arrange.
- [Tables](./editor/tables.md), [columns](./editor/columns.md) and
  [relationships](./editor/relationships.md): build the schema.
- [Your own AI](./ai-and-programs/your-own-ai.md): ask a chat about your diagram
  and bring its changes back.
