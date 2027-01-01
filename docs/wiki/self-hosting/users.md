---
title: Users
searchTitle: Invite and manage the users of your server
description: See who has an account on your server, invite people, suspend an account, share the admin's work, and delete an account.
---

**Settings > Users** is for the admins of a
[self-hosted server](../getting-started.md#run-your-own-server). It lists
everybody with an account, by name, with the day the account was made and the
last sign-in. **Search** finds a person by a part of their name or email.

An admin runs the server and its accounts. The page does not show anybody's
diagrams, and being an admin does not open them. Of teams it names only those
that need a new owner when you delete an account.

## Invite a person

An invitation makes an account for one email, whatever the
[settings for sign-up](./accounts-and-settings.md#let-people-in) are.

1. Click **Invite a person** and enter their email.
2. Click **Create link**, or **Send invitation** on a server that
   [sends email](./email.md).
3. Copy the link and give it to them. It is shown only this once. When it is
   sent by email too, you do not have to.

The person opens the link, enters a name and a password, and has an account. The
link works once, for 7 days, and always makes an account for the email you
entered. It does nothing for somebody who already has an account.

**Pending invitations**, below the list, has the links nobody has used. In the
menu of an invitation, **Revoke** ends it. Inviting the same email again makes
a new link, and the old one stops working. A link works only while the person
who made it is an admin.

To invite somebody to a team or a diagram in the same step, use the invitation
of the [team](../working-together/teams.md#invite-people) or the
[diagram](../working-together/access.md#guests). You do not have to be an admin
of the server for those.

## Suspend an account

**Suspend**, in the menu beside a person, keeps them out without deleting
anything:

- They are signed out everywhere at once.
- They cannot sign in, also not at a [provider](./single-sign-on.md). With the
  right password, the page tells them that the account is suspended.
- They cannot get a link for a new password, and get no emails about diagrams,
  discussions and invitations.

Their diagrams, their teams and what is shared with them stay as they are, so
others can go on working. **Unsuspend** lets them sign in again as
before.

## Remove a photo

People can [upload a photo](./accounts-and-settings.md#your-photo) of themselves.
If one does not belong on your server, choose **Remove photo** in the menu beside
the person. Their initials show again for everybody. They can upload another one,
and you cannot set one for them. The [audit log](./audit-log.md) says who removed
it.

## More than one admin

**Make admin** gives somebody else the same rights as you: they can change the
settings of the server and manage every account, yours too. **Remove as admin**
takes that back.

A server always keeps one admin who is not suspended. The last one cannot be
suspended, removed as admin or deleted. Make somebody else an admin first.

## Delete an account

1. Choose **Delete account** in the menu beside the person.
2. Read what goes with the account. If the person is the only owner of a team
   with other members, choose its new owner.
3. Type the person's email and click **Delete account**.

This cannot be undone. This is what becomes of the person's work:

| What | After |
| --- | --- |
| Their personal diagrams | Deleted, also for the guests on them |
| Teams with nobody else in them | Deleted, with their diagrams |
| Diagrams in other teams | Stay in the team |
| Messages in discussions of other diagrams | Stay, from **Deleted account** |

To keep a personal diagram, ask the person to
[move it](../working-together/access.md#move-a-diagram) to a team first. An
admin cannot do that for them. If you are not sure, suspend the account
instead.

You delete your own account under
[**Settings > Account**](./accounts-and-settings.md#delete-your-account).
