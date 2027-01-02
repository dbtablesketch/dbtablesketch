---
title: Your diagrams and saving
searchTitle: Save, recover and merge your diagrams
description: Where your diagrams are kept, how they save themselves, how to keep one in a file, merge changes made elsewhere or lock it, and how to get work back after a crash or a full browser.
---

Where a diagram is kept depends on where you use DBTableSketch.

- **On this site**, diagrams stay on your computer: in the browser's
  storage, or in a file you choose. Nothing is uploaded.
- **On a self-hosted server**, diagrams are saved on the server. See
  [Saving on a server](#saving-on-a-server). A server's
  [playground](../self-hosting/accounts-and-settings.md#the-playground), at
  `/draw`, needs no account and works as this site does.

Until you reach that section, this page is about this site and the
playground.

## Choose where new diagrams go

A new diagram is not saved until you press **Save**, which then asks where.
To have new diagrams saved without that question, open **Preferences**, on the
list of your diagrams or in the **File** menu, and choose under **New diagrams
are saved**:

| Choice | A new diagram is |
| --- | --- |
| **On this device** (Chrome and Edge) | A file in a folder you pick when you create it, with a copy in this browser |
| **In this browser** | Saved in this browser right away |
| **Decide each time** (at first) | Not saved until you press **Save**, which then asks where |

A diagram in the browser is only in that browser. Another browser, a private
window or another computer does not see it, and clearing the browser's data
for this site deletes it. Keep a file of anything that matters.

## Save

**File > Save** (Ctrl+S, or Cmd+S on a Mac) saves to the place the diagram
already has. If it has none yet, as a new diagram or an `.sql` file
you opened, **Save as** opens instead.

The top bar says how things stand: `not saved yet`, `unsaved changes`, or
when and where the diagram was last saved. Click it to save. A narrow window
shows an icon in place of the words.

### Autosave

Once a diagram has been saved, it saves itself about a second after you stop
editing, and at least every 20 seconds while you keep going. Turn this off
with **File > Autosave**; this browser remembers the choice.

Autosave does not run while the diagram is read-only, and it does not
download files.

## Keep a diagram in a file

**File > Save as** (Ctrl+Shift+S, or Cmd+Shift+S on a Mac) asks for a file
name and a place. The place becomes the one **Save** uses from then on.

| Place | Browsers | What Save does |
| --- | --- | --- |
| **This device** | Chrome and Edge | Writes the file in the folder you picked, and a copy in this browser |
| **Browser** | All | Keeps the diagram in this browser only |
| **Download** | Those without **This device**, such as Firefox and Safari | Keeps the diagram in this browser and downloads the file again |

Files end in `.dbts.json`. They are plain text in a fixed order, so saving a
diagram you have not changed writes the same file again. That makes them
easy to compare and to keep in Git. [Diagram file format](../reference/file-format.md)
says what is in them.

### Linked files

With **This device**, the diagram is linked to its file. A `.dbts.json` file
you open in Chrome or Edge is linked too. The file's name shows beside the
diagram's name, on its card in the list and at the top of the **File** menu.

- **After you reload the page**, the browser wants your permission before it
  writes the file again. Until you press **Save** or click the save status,
  autosave writes only the copy in the browser.
- **If the file was moved or deleted, or the browser may not write it**, the
  diagram is still saved in the browser and stays marked as unsaved. Use
  **Save as** to write it somewhere else.
- **To stop writing to the file**, choose **File > Unlink file**. The file
  stays on your computer.

### When the file changed on disk

If something else changed the file, such as Git, a text editor or another
computer, **Save** puts both versions together. What only one side added, changed
or deleted goes in without a question. A message then says how many changes came
in, with **View** to see them on the canvas and **Undo** to take them back.

If both sides changed the same thing, **Merge changes** opens before anything is
saved. It lists each such change with the value **Before**, **Mine** and
**Theirs**:

1. Choose **Mine** or **Theirs** for each. **Mine** is chosen at first. **Mine for
   all** and **Theirs for all** answer them at once.
2. Click **Merge**. **Cancel** leaves the diagram and the file as they were.

To keep only one of the two versions, use the buttons at the bottom: **Overwrite**
replaces the file with your diagram, and **Open the file's version** drops the
changes you made here.

- **Positions, sizes and colors** that both sides changed are not asked about.
  Yours stay.
- **The [code](./code-mode.md)** stays as you wrote it, with the merged changes
  written into it. If both sides changed it, comments that are only in the file's
  code are not taken over. The app says so.
- **Autosave never merges.** It leaves the changed file alone and saves in the
  browser only. The top bar says `The file changed elsewhere.`: click that, or
  press **Save**, to merge. A narrow window shows a warning sign in its place.

Some files cannot be merged: one that holds another diagram by now, one from a
newer version of the app, or one that cannot be read. Errors in the code of either
side can prevent it too. **The file changed on disk** then gives the reason and
asks for **Overwrite**, **Open the file's version** or **Cancel**. If the diagram
in the file is [locked](#lock-a-diagram), it offers **Save as a copy** in place of
**Overwrite**.

### Use a folder that syncs

Pick a folder that a cloud storage program keeps in sync, and the file
reaches your other computers. DBTableSketch only writes the file; the
program does the rest.

On the other computer, open the file with **File > Open > This device**. A
diagram opened from the list shows that browser's own copy, which can be
older than the file. When the browser may read the file without asking you, a
message says that the file changed. Its button is **Open the file's version**, or
**Merge** if this browser has changes that the file does not.

Let the program finish syncing before you switch computers. If you did change the
diagram on both, the next **Save** [merges](#when-the-file-changed-on-disk) the
file with what you have.

## Open a diagram

- **From the list**: click its card.
- **From a file**: click **Open file** on the list, choose **File > Open >
  This device** (Ctrl+O, or Cmd+O on a Mac), or drop the file on the page.
- **From the editor**: **File > Open > Browser** lists the diagrams saved in
  this browser.

Opening an `.sql`, `.dbml` or Rails `schema.rb` file makes a new diagram
from it. Saving never writes over that file. [Import](./import.md) has what is
read and what is left out.

A PNG or SVG image that was exported with
[**Include the diagram**](./export.md#the-diagram-in-an-image), and an
[HTML file](./export.md#html-file) from the export, open as a new diagram too. The
diagram is not linked to that file. On a self-hosted server, choose **New diagram**
and then **Open a file**, or drop the file on the list.

If the open diagram has unsaved changes, the app asks first: **Save and
open**, **Don't save**, or **New window** to keep both open. Hold Shift while
you drop a file to open it in a new tab.

The app always starts with the list. To get back to it from a diagram, choose
**File > Close** or click the logo at the top left. A link to a diagram, such as a
bookmark of the editor, opens that diagram.

### Start from a template

**Templates**, below the list of your diagrams, has five complete diagrams:
**Online shop**, **Blog**, **Team project tracker**, **Booking** and **School**.
They have groups, notes and sample rows. School is for MySQL, the others are for
PostgreSQL. Online shop has every kind of object to try.

Click one, and it opens as a diagram of your own. Click it again for a fresh
copy; the first one stays as you left it.

- **On this site**, it is saved in this browser right away, whatever you chose
  for new diagrams. To keep it in a file, use **File > Save as**.
- **On a self-hosted server**, it is saved in your account. If you are in a
  [team](../working-together/teams.md), the app asks whether it goes to
  **Personal** or a team.

### Go to another diagram

**File > Switch diagram** goes straight to another diagram, without the list
in between. It has the 10 you saved last, each with its database and when it
was saved. **All diagrams** goes to the list.

To find one by name, press Ctrl+K (Cmd+K on a Mac) and type a part of it. Your
diagrams are under **Diagrams**, below the actions, tables and columns.

If the open diagram has unsaved changes, the app asks or saves first, as when
you [close it](#you-are-leaving-with-unsaved-changes). The browser's Back
button returns to the diagram you came from.

## Name, copy and delete

- **Rename** a diagram from the `...` menu on its card, or in **File >
  Diagram settings** (Ctrl+comma, or Cmd+comma on a Mac), which also has a
  description.
- **File > Make a copy** makes **A new diagram** named "Copy of" and the
  name, or adds the tables, groups and notes to another diagram with **Add
  to a saved diagram**. If a table name is already used there, **Keep both**
  renames the copied table and **Override existing** replaces the one that
  was there.
- **Delete** a diagram from the `...` menu on its card. This also deletes its
  unsaved changes and its [versions](./versions.md), and cannot be undone.
  Files on your computer are not touched.

## Lock a diagram

**File > Lock diagram** protects a finished diagram from changes made by mistake.
It saves the diagram, and from then on it opens read-only wherever it is opened,
also from its file on another computer. The top bar shows a lock.

You can still look around, search, compare, export, tag a version and make a copy.
The copy is not locked. The name cannot be changed either.

To change the diagram again, click the lock in the top bar or choose **File >
Unlock diagram**. Your undo steps from before are still there if you have not
closed the tab. The lock does not keep anybody out: whoever can edit the diagram
can unlock it.

**View > Read-only** is for your own tab alone. Nothing is saved in the diagram,
and other tabs and people can go on editing it. Click the eye in the top bar to
end it. A reload ends it too.

## Get your work back

### You closed the tab, or the browser stopped

About a second after each change, the app keeps a recovery copy in the
browser. If there were unsaved changes, opening the diagram again offers
**Restore changes** or **Discard**. Restored changes are not saved yet, so
press **Save**.

A diagram that you never saved is on the list too, above the others, under **Not
saved yet**. Click it to go on where you stopped, then press **Save**. The bin on
its card discards it, after asking.

A new diagram that you have not changed yet is not on the list. It opens again when
you reload the page or come back to it in the same tab, but not in another tab or
after you close this one.

### You are leaving with unsaved changes

Inside the app you can choose **Save**, **Don't save** or **Cancel**. When
you close or reload the tab, the browser asks its own question.

### The diagram is open in another tab

Only one tab can edit a diagram. The other one is read-only and says **This
diagram is open in another tab, so it is read-only here.** Click **Edit
here** to edit in this tab; the other then turns read-only.

On this site, changes that a tab had not saved stay in it. Click **Edit here**
there to go on with them. The next **Save** merges them with what the other tab
saved, as for [a file that changed](#when-the-file-changed-on-disk). Until then
the top bar says `Another tab changed this diagram.`

### The editor stopped and restarted

The editor restarts by itself and opens the diagram from its recovery copy.
A change from the last second may be missing, and the undo history is gone.
If it keeps stopping, reload the page and choose **Restore changes**.

### The browser is full, or does not store anything

**Save** says so and offers **Save as**, so that you can keep the diagram in
a file.

- **Full**: delete diagrams or versions you no longer need, or clear the data
  of other sites.
- **Blocked**: private windows and some privacy settings do this. Allow site
  data for this page.

A browser may also clear stored data when the disk runs low. The first time
you save, the app asks the browser not to. If the browser refuses, the list
of your diagrams says so. Keep a file then.

### The file is from a newer version

A diagram saved by a newer DBTableSketch opens read-only, so that nothing in
it gets lost. You can look at it, search it and export it. To edit it,
update DBTableSketch; on this site, reload the page.

## Saving on a server

On a self-hosted server you sign in, and every change is saved as you make it.
There is nothing to press. [Others who have the diagram
open](../working-together/live-editing.md) see the change at once.

The top bar says `saving...` until the server has your change, and then when it
was saved. **Save** has nothing more to do. If you leave the editor right after
a change, it waits until the change is saved.

There is no **Save as**, and files are not linked. To keep a file of your own,
choose **File > Export** and then [**JSON**](./export.md#json). **Open file**
reads it again.

In one browser, only one tab can edit a diagram, as
[on this site](#the-diagram-is-open-in-another-tab).

### The server did not save

Your changes stay in the tab, with a recovery copy in this browser.

- **`Offline. 3 changes are waiting.`**: the server cannot be reached. Go on
  editing and leave the tab open. The changes are sent once the connection is
  back. [Without a network](../working-together/live-editing.md#without-a-network)
  says what happens if you close the tab or stay away for long.
- **`Fix the errors in the code to save it.`**: the code you typed has errors.
  Everything else is saved. See [Errors](./code-mode.md#errors).
- **"You have been signed out."** Click **Sign in**, which opens a new tab. Once
  you are signed in with the same account, your last changes are saved.
- **"You can no longer edit this diagram."** Your access was changed. See
  [When access changes](../working-together/access.md#when-access-changes).
- **"This change is larger than this server takes."** The change is not applied.
  The limit for a diagram is 64 MiB unless the person who runs the server
  [changed it](../self-hosting/configuration.md#larger-diagrams).

### Without a live connection

If the editor says "Live editing is not available", it does not send each change
by itself. It saves the whole diagram, with **Save** and autosave.

Autosave is a setting of each diagram, in **File > Diagram settings**. It is on
for a new diagram: it saves about a second after you stop editing. **Save at
least every** sets the longest wait while you keep editing: 20 seconds, 1 minute
or 5 minutes. With autosave off, the app asks before you leave with unsaved
changes.

With a live connection, these settings have no effect and cannot be changed.

If a save fails, the top bar says `not saved`. Point at it to read the reason.
Autosave keeps trying.

### Saved somewhere else

This too happens only without a live connection. If somebody else saved the
diagram since you opened it, saving does not write over their version. **Saved
somewhere else** asks:

- **Save as a copy** keeps what you have here as a new diagram. The other
  version stays as it is.
- **Reload** opens the version on the server and drops your changes here.

You can close the question to look around first. Nothing is saved until you
answer it; pressing **Save** shows it again.

### From the playground to your account

A diagram drawn at `/draw` is only in your browser. **Save to account**, in
the top bar and the **File** menu, moves it to the server. Its
[versions](./versions.md) are not moved: if it has any, the app asks first,
and they stay in the browser with the copy last saved there.
