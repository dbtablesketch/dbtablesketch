---
title: Versions
searchTitle: Save, compare and restore diagram versions
description: Keep named copies of a diagram, look at them, compare them with the diagram as it is now, and restore or delete them.
---

A version is a copy of the diagram with a name, such as "Before the billing
change". It stays as it was until you delete it, whatever you change later.

The app does not make versions while you work. Saving and autosave keep only
the newest state, and undo ends when you close the diagram, so tag a version
before a change you may want to take back.

There is one exception. On a server, applying a
[proposal](../ai-and-programs/proposals.md#go-back) first keeps the diagram as a
version, named "Before applying:" and the proposal's title.

## Tag a version

1. Choose **File > Tag a version**, or click **Tag a version** in the
   **History** tab.
2. Give it a name, and a note if you like.
3. Click **Tag**.

Unsaved changes are saved first. A diagram that was never saved asks where to
save it.

On a server, tagging and restoring need **Can edit**. The version has what
[others changed](../working-together/live-editing.md) up to that moment too.

## The History tab

**File > Version history** opens the **History** tab in the panel on the
right. It lists the versions, newest first, with their notes and when they
were tagged. On a server it also shows who tagged them.

Click a version to look at it. Its `...` menu, or a right-click, has **Open
preview**, **Restore**, **Compare with current** and **Delete version**.

From the keyboard, the Up and Down arrows move between versions, Enter opens
the preview and Shift+F10 opens the menu.

## Look at a version

**Open preview** shows the version in a new tab. You can move around, zoom
and select, but not change anything. Your diagram stays open in the first
tab. The bar at the top has **Compare with current** and **Restore**.

## Compare

**Compare with current** shows what changed between a version and the diagram
as it is now, with your unsaved changes.

- On the **Canvas**, what was added is green, what changed is amber and what
  was removed is red, drawn where it used to be. The bar counts each kind.
- **List** shows the same changes in two columns, side by side. **Show
  unchanged** adds the tables that are the same.
- **Previous** and **Next** go from change to change.
- The two menus in the bar choose what to compare: any version, or the
  **Current diagram**. **Swap** exchanges the sides.

Moving, resizing, coloring or collapsing something does not count as a
change. A new name counts as a change, not as one thing removed and another
added.

Nothing in your diagram changes while you compare. Press Escape or click
**Exit compare** to go back.

## Restore

1. Choose **Restore** in the version's menu.
2. Leave **Tag the current diagram first** checked to keep what you have now,
   as a version named "Before restoring" and the name.
3. Click **Restore**.

The version replaces the whole diagram: tables, relationships, groups, notes,
positions, name and settings. It is saved right away. One undo brings back
what you had, as long as the diagram stays open. The other versions stay.

A version tagged by a newer DBTableSketch cannot be restored until you update
the app.

### While others edit the diagram

On a server, the question says who is editing the diagram, and **Tag the current
diagram first** cannot be turned off, so nobody's work is lost. The others read
who restored which version.

Once somebody has changed the diagram after that, you cannot undo the restore.
The message names the version that has the diagram as it was before. Restore that
one to go back.

## Delete a version

Choose **Delete version** and confirm. The version is gone for good; the
diagram and its other versions stay.

## Where versions are kept

Versions are kept with the diagram: in this browser, or on your server.
Deleting the diagram deletes them too.

They are never part of a file. **Save as**, **Export** and **Make a copy**
take only the diagram as it is now, so a file you open on another computer
has no versions. To keep an old state in a file, restore it, save or export
it, and undo the restore.
