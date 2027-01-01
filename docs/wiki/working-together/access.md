---
title: Access to a diagram
searchTitle: Who can view or edit a diagram
description: Decide who can view, comment on, edit or manage a diagram on your server, invite a guest, and use folders and Move to.
---

On a [self-hosted server](../getting-started.md#run-your-own-server), each
diagram has its own list of who can open it and what they can do. The owner of
a personal diagram manages that list. In a [team](./teams.md), its owners and
admins do, and everyone who has **Can manage access** on the diagram.

## What each level allows

Each level includes the ones before it.

| What | Can view | Can comment | Can edit | Can manage access |
| --- | --- | --- | --- | --- |
| Open the diagram, its code, docs and history | Yes | Yes | Yes | Yes |
| Star it, export it, make a copy | Yes | Yes | Yes | Yes |
| Read its [discussions and threads](./discussions.md) | Yes | Yes | Yes | Yes |
| Start, answer, move and resolve discussions and threads | No | Yes | Yes | Yes |
| Read its [proposals](../ai-and-programs/proposals.md) | Yes | Yes | Yes | Yes |
| Have a program or an agent send a proposal | No | Yes | Yes | Yes |
| Delete a proposal | No | Only those of your own token | Yes | Yes |
| Apply, decline and reopen proposals | No | No | Yes | Yes |
| Change the diagram, import into it | No | No | Yes | Yes |
| [Lock and unlock](#a-locked-diagram) it | No | No | Yes | Yes |
| Ask [the assistant](../ai-and-programs/assistant.md) about it | No | No | Yes | Yes |
| Tag and restore versions | No | No | Yes | Yes |
| Put it into a folder | No | No | Yes | Yes |
| Delete other people's messages | No | No | Yes | Yes |
| Delete versions other people tagged | No | No | No | Yes |
| Give and take access, invite guests | No | No | No | Yes |
| Make it public or private | No | No | No | Yes |
| Delete the diagram | No | No | No | Yes |

[Moving a diagram](#move-a-diagram) has a rule of its own.

With **Can view** or **Can comment**, the editor opens with a **View only** or
**Can comment** badge, and the diagram cannot be changed.

These people always have **Can manage access**, and cannot be taken off the
list:

- the owner of a personal diagram;
- the owners and admins of the team a diagram is in.

Whoever makes a diagram in a team gets **Can manage access** on it too, but can
be given less later.

The server's admin gets no access to a diagram by being the admin.

### A locked diagram

While a diagram is [locked](../editor/saving.md#lock-a-diagram), nobody can change or
rename it, whatever their level. Its [proposals](../ai-and-programs/proposals.md) can be
read and declined, and applied only once it is unlocked. Everything beside the diagram
goes on: discussions, folders, access, the public link, and deleting it.

## Manage access

For everyone who has **Can manage access**. In the editor, click **Share** and
choose **Manage access**.

To add people of the team:

1. Under **People and groups**, choose a level beside the search field.
2. Enter a name or an email, or the name of a [group](./teams.md#groups).
3. Click the person or group in the list. They are added with that level.

To change a level or take somebody off the list, use the menu beside the name
and **Remove**. Each change counts at once; there is no save button.

A person can have access in more than one way: by themselves and by several
groups. **The highest level counts.** So if you give somebody **Can view** while
their group can edit, they can still edit. The list says so: "Still can edit,
from Everyone." To take that away, change the group's level on this diagram.

**General access** below makes the diagram [public](../sharing/public-link.md):
anyone with the link can then look at it. A public link does not put anybody on
the list.

## Guests

A guest can open one diagram without being in its team. On a personal diagram,
everyone you invite is a guest. For everyone who has **Can manage access**:

1. In **Manage access**, click **Invite a guest**.
2. Enter their email and choose **Can view** or **Can comment**.
3. Give them the link. As with a [team](./teams.md#invite-people), it works
   once, for 7 days, and only for an account with that email.

Guests cannot edit. To edit together, use a team.

A guest finds the diagram under **Shared with me**, in the menu above their
diagrams. They see nothing else of the team, not even its name. **Leave**, in
the card's menu, ends their access.

**Manage access** lists the guests and the invitations nobody has used yet. You
can change a guest's level, remove a guest, or **Revoke** an invitation.

## When access changes

A change reaches people who have the diagram open, without a reload:

- **Less than Can edit**: the editor says "You can no longer edit this
  diagram." and turns read-only.
- **No access**: it says "You no longer have access to this diagram."
- **Can edit again**: they can go on editing.

What they changed before that is saved and stays in the diagram. A last change
that was not saved yet stays on their screen, with **Save as a copy** and
**Export** to keep it.

If you lower or remove your own access in **Manage access**, the app asks first,
since you cannot give it back to yourself.

## Folders

Folders sort the diagrams of one place, **Personal** or a team. They do not
change who can open a diagram.

- **New folder**, on the list of diagrams, makes one. A diagram you make while
  a folder is open goes into it.
- **Move to folder**, in a card's menu, puts a diagram into a folder, or takes
  it out with **No folder**. It needs **Can edit**. A diagram is in one folder
  at most.
- The menu of a folder has **Rename** and **Delete**. Deleting a folder keeps
  its diagrams.

Every member of a team can make, rename and delete the team's folders. Your
personal folders are yours alone. A folder counts only the diagrams you can
open.

## Move a diagram

**Move to** takes a diagram to another place: from **Personal** to one of your
teams, from a team to your own **Personal**, or to another team you are in. It
is in the card's menu and in **Diagram settings**, for:

- the owner of a personal diagram;
- the owners and admins of the team it is in. **Can manage access** on the
  diagram alone is not enough.

**What goes with it**: its versions, its discussions and threads, its proposals, and
its public link if it has one.

**What does not**: its folder, and the access people were given, guests and
open invitations included. In a team, the groups get their
[default level](./teams.md#default-level) on it, as on a new diagram, and you
keep **Can manage access**. In **Personal**, only you can open it.

Before you click **Move**, the dialog says how many people lose access, and how many
discussions, threads and proposals go along.
