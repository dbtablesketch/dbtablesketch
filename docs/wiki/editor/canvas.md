---
title: The canvas
searchTitle: Move around and arrange an ER diagram
description: Move around the diagram, zoom, use the minimap and the grid, choose what tables show, lay everything out again and present the diagram.
---

The canvas in the middle of the editor shows your tables and the lines
between them. It has no edges: you can move as far as you like in any
direction.

Above the canvas are **Table**, **Note** and **Group**, and on a self-hosted
server also **Thread**, for a
[conversation](../working-together/discussions.md) at a place on the canvas. The
bar at the
bottom right has the tools, undo and redo, zoom and a `...` menu with more
options.

An empty diagram shows **Start your diagram**, a card with a few tips. Close
it and it stays hidden in this browser.

## Move around

- **Drag empty space** to move the view.
- **Hold Space** and drag to move the view from anywhere, even over a table.
- Press `H` for the **Pan** tool, where every drag moves the view, and `V`
  to go back to **Select**.
- **Scroll with two fingers** on a trackpad to move the view.

When you drag something to the edge of the canvas, the view scrolls along.

## Zoom

- **Pinch** on a trackpad, or turn the **mouse wheel**, to zoom around the
  pointer.
- Press `=` to zoom in and `-` to zoom out, or use the `+` and `-` buttons
  at the bottom right. Zoom goes from 10% to 200%.
- Click the percentage between the buttons to choose 50, 75, 100, 150 or
  200%, **Fit to view** or **Zoom to selection**.
- **Fit to view** (`Shift+1`) shows the whole diagram. It does not zoom out
  below 45%, so that names stay readable; the rest of a larger diagram is a
  drag away.
- **Zoom to selection** (`Shift+2`) shows the selected tables, group, note
  or line.

## Minimap

The minimap above the zoom buttons shows the whole diagram, with a frame
around the part you see. Click or drag in it to go there. `Alt+M`
(`Option+M` on a Mac) shows or hides it.

## Find a table

Press Ctrl+F (Cmd+F on a Mac) and type a part of a table's or a column's
name. The [Tables list](./tables.md#the-tables-list) shows only what
matches, and the other tables on the canvas are dimmed until you clear the
search.

Ctrl+K (Cmd+K) opens the **Command palette**, which also finds actions. Type
a few letters, choose with the arrow keys and press Enter: an action runs,
and a table or column opens in the Tables list and moves to the middle of
the view. It also finds
[your other diagrams](./saving.md#go-to-another-diagram) by name.

### Search these docs

The command palette finds pages of these docs too. Type at least three letters,
such as `foreign key` or `how do I undo`, and look under **Help**, below the
diagrams. It lists up to five places, each with the text that was found. Enter
opens the page in a new tab.

The search runs in your browser. What you type is sent nowhere.

## Choose what tables show

These are in the `...` menu at the bottom right. They change only what you
see, not the diagram.

- **Columns**: **Every column**, **Keys only** (primary and foreign keys) or
  **Table names only**.
- **Line labels**: **No labels**, the **Kind** (`1:1`, `N:1`) or the
  **Constraint name**.
- **Focus on the selection** (`F`) dims every table that has no link to the
  selected ones.
- **Collapse every table** and **Expand every table** are different: they
  collapse the tables to their headers in the diagram itself, so they are
  saved with it and can be undone.

The comment button beside the menu, or **View > Show comments**, writes each
table's comment under its header and each column's comment under its row.

For very large diagrams, **Optimized view** in **File > Preferences** hides
rows as you zoom out, so that moving around stays smooth.
[Large diagrams](./large-diagrams.md) has more.

## Grid and snapping

- The grid is lines or dots: choose under **Grid** in the `...` menu, or
  with **View > Use a dot grid**.
- Things you move or resize snap to the grid. **View > Turn off snap to
  grid** stops that.
- While you drag a table, a dashed guide shows when its edge or center lines
  up with another table's.

This browser remembers both choices.

## Lay out everything again

**Reset all positions** in the `...` menu asks first, then moves every table
into a tidy layout that follows the relationships. Tables of a group stay
together, notes move beside the tables they were near, and every line goes
back to its automatic route.
[Locked tables](./tables.md#collapse-and-lock) stay where they are. One undo
puts everything back.

To line up only some tables, use
[Arrange](./selecting-and-editing.md#arrange-and-nudge). On a server with the
assistant, you can ask it to
[arrange some tables](../ai-and-programs/assistant.md#arrange-tables) or a group.

## Present

**Present**, in the top bar, shows the canvas alone, for a meeting or a
screen share. Nothing in the diagram can be changed while you present, but
you can still move around and zoom.

The bar at the bottom has the tools, five colors, three sizes, undo and a full
screen button. The pointer looks like the tool you chose:

- **Laser pointer**, which you start with, leaves a trail that fades at once. It
  is thick at first and keeps a size of its own.
- **Pen**, **Highlighter**, **Arrow**, **Box** and **Text** draw on the diagram.
- **Move drawings** drags one of your drawings to another place.
- **Eraser** removes a drawing, and **Clear all drawings** removes them all.
- **Pan** moves the view.

Drawings are never saved: they are gone when you stop. Press Escape or click
**Stop presenting** to return to the editor.

### Draw together

On a self-hosted server, several people can present the same diagram and see what
the others draw. Turn on **Share my drawings** in the bar. Everyone who presents
the diagram then sees your drawings while you draw them, and your laser pointer
with your name.

- It is off each time you start presenting, and each person turns it on for their
  own drawings. The bar says who shares theirs.
- People who do not present see none of it.
- Undo, the eraser and **Clear all drawings** change only your own drawings.
- Your drawings go away for the others when you turn it off, stop presenting or
  close the tab.

## Panels and fullscreen

- The panel on the left has **Tables** and **Inspector**. Drag its edge to
  resize it. Ctrl+Shift+`\` (Cmd+Shift+`\`) shows or hides it.
- The panel on the right has [Issues](./issues.md) and
  [History](./versions.md#the-history-tab). On a self-hosted server it also has
  [Discussions and Threads](../working-together/discussions.md) and
  [Proposals](../ai-and-programs/proposals.md), and **AI** once an admin has set
  up [the assistant](../ai-and-programs/assistant.md). **View > Toggle the right
  panel** shows or hides it.
- **View > Fullscreen** fills the screen with the editor. It is missing in
  browsers that cannot do that.
