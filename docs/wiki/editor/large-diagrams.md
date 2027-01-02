---
title: Large diagrams and working offline
searchTitle: Large ER diagrams and working offline
description: Keep a diagram with hundreds of tables fast and readable, see how much memory it uses, install the app and work without a connection.
---

DBTableSketch does not limit the number of tables. Only the admin of a
self-hosted server can [set a limit](../self-hosting/accounts-and-settings.md#instance-settings),
for its playground. These settings help when a diagram gets large.

## Optimized view

If moving around gets slow, open **File > Preferences** and turn on
**Optimized view**. Tables then show less as you zoom out:

| Zoom | What a table shows |
| --- | --- |
| 50% and more | Every row |
| Below 50% | Key columns only |
| Below 25% | Its name only |
| Below 15%, with 500 or more tables in view | A plain colored rectangle |

Click a rectangle to select its table, or double-click to zoom to it.

The switch is off until you turn it on. This browser remembers it, for every
diagram, and the diagram itself does not change.

## Find your way

- Press Ctrl+F (Cmd+F on a Mac) to
  [find a table](./canvas.md#find-a-table) or a column by a part of its name.
- Click in the [minimap](./canvas.md#minimap) to jump to another part.
- Press `F` to dim every table that has no link to the selected ones.
- Show [only the keys or the names](./canvas.md#choose-what-tables-show), at
  every zoom.
- Put tables that belong together in a
  [group](./groups-and-notes.md).

## Memory and performance

The status bar at the bottom has a short summary: the memory of the diagram
engine (**Core**) and the frame rate. Click it for the rest, such as the
browser's memory, its storage and the number of tables, columns and
relationships. Some browsers do not tell a page all of these.

**View > Memory and performance** turns the summary off and on again, and your
browser remembers it. A window narrower than 768 pixels, such as a phone's, has
no room for it. It measures only while you work: when nothing moves, or the tab
is in the background, it rests.

While it is on, the summary turns amber when memory or storage passes 80% of
its limit, and a message offers two ways out: **Names only** shows less on
the canvas, and **Save to file** keeps the diagram outside the browser.

## Work offline

On this site, the app also works without a connection. Open it once while you are
online and leave it open for a moment: it keeps all of its files in your browser
in the background. From then on it opens offline too, in a tab or as an
[installed app](#install-the-app), and you can draw, import, export and save as
usual.

Only what comes from the internet needs a connection, such as an import from
GitHub or a page of these docs. Clearing the browser's data for this site removes
the app's files as well as your diagrams.

### Install the app

An installed app has its own icon and its own window, without the browser's bars.
Choose **Help > Install app** in the editor, and the browser asks you to confirm.
The entry is there only when the browser offers to install, as Chrome and Edge
do, and not in the installed app itself. Firefox and Safari do not offer it here;
the app works the same in a tab, also offline.

It is the same app, and has the same diagrams as the browser you installed it
from. To open a file in it, use **File > Open** or drop the file on its window.

### A new version

The app gets new versions in the background. When one is ready, a message says **A
new version is ready.** Click **Reload** to change to it. Nothing reloads by
itself. Changes you had not saved are
[offered to you again](./saving.md#get-your-work-back) after the reload, and other
open tabs go on with the version they have.

### On a self-hosted server

A server's app cannot be installed, and opening it needs the server. Once a
diagram is open, you can keep editing when the server cannot be reached.
[Your changes wait](./saving.md#the-server-did-not-save) and are sent once the
connection is back. Keep the tab open until then.
