---
title: Teams
searchTitle: Teams, roles and groups on your server
description: Make a team on your server, invite people with a link, give them roles, and sort them into groups.
---

The people of a team work on its diagrams together. Teams need a
[self-hosted server](../getting-started.md#run-your-own-server). Everyone with
an account there can make one, and a person can be in as many as they like.

## Make a team

1. On the list of your diagrams, choose **Settings**, then **Teams**.
2. Click **New team**, enter a name and click **Create team**.

You are its owner. **New team** is also in the menu above your diagrams, which
switches between **Personal**, for your own diagrams, and each of your teams.

A diagram is in one place: **Personal** or one team. **New diagram** and **Make
a copy** ask where to save once you are in a team.
[Move to](./access.md#move-a-diagram) takes a diagram to another place.

## Invite people

Owners and admins of the team invite:

1. Under **Settings > Teams**, open the team and click **Invite**.
2. Enter the person's email and choose **Member** or **Admin**.
3. Click **Create link**, or **Send invitation** on a server that
   [sends email](../self-hosting/email.md).
4. Copy the link and give it to them. It is shown only this once.

The link works once, for 7 days, and only for an account with that email.
Whoever opens it signs in, or creates an account for that email, and clicks
**Join**. They can create one while public sign-up is off too, unless the
server's admin turned off
[**Accounts by invitation**](../self-hosting/accounts-and-settings.md#let-people-in).

**Pending invitations** on the team's page lists the links nobody has used.
**Revoke** ends one. Inviting the same email again makes a new link, and the
old one stops working. A link also stops working when the person who made it is
no longer an owner or admin of the team.

### Members from a sign-in provider

On a server with [single sign-on](../self-hosting/single-sign-on.md), a team can
take its people from [groups at the
provider](../self-hosting/single-sign-on.md#fill-teams-from-groups). They join
and leave by themselves when they sign in, and are marked **From the sign-in
provider**. Nobody can remove them by hand or switch them between member and
admin, but an owner can make them an owner.

## Roles

| What | Member | Admin | Owner |
| --- | --- | --- | --- |
| See the team, its people, groups and folders | Yes | Yes | Yes |
| Make diagrams in the team | Yes | Yes | Yes |
| Make, rename and delete [folders](./access.md#folders) | Yes | Yes | Yes |
| Leave the team | Yes | Yes | Yes, if there is another owner |
| Open and change every diagram, and manage its access | No | Yes | Yes |
| Rename the team, invite and remove people | No | Yes | Yes |
| Change a role between member and admin | No | Yes | Yes |
| Make and change groups | No | Yes | Yes |
| Make an [API token](../ai-and-programs/api-tokens.md) for the team | Yes | Yes | Yes |
| See and revoke everybody's API tokens for the team | No | Yes | Yes |
| Read the team's [audit log](../self-hosting/audit-log.md) | No | Yes | Yes |
| Make somebody an owner, or change or remove an owner | No | No | Yes |
| Delete the team | No | No | Yes |

Which diagrams a member can open, and what they can do there, is decided for
each diagram: see [Access to a diagram](./access.md). In a new team, every
member can edit every diagram.

To change a role, open the team and choose another one beside the person's
name. A team can have several owners and always has at least one.

The server's admin has no role in a team they are not in, and cannot open its
diagrams.

## Groups

A group gives several people of the team access to a diagram in one step. Every
member sees the groups; owners and admins change them.

1. On the team's page, click **See the groups**.
2. Click **New group**, enter a name and choose its **Default level**.
3. Click **Create group**, then **Members** to choose who is in it.

You can now add the group to a diagram in
[Manage access](./access.md#manage-access), like a person. Somebody who joins
the group gets its access, and somebody who leaves it loses that access.

### Default level

The default level is what the group gets on every diagram that is made in the
team or moved into it **from now on**. Changing it changes nothing on the
diagrams that are there already.

Every team has the group **Everyone**, which always holds the whole team and
cannot be renamed or deleted. Its default level is **Can edit**. For a team
where people see only what they are given, set it to **None** before you make
diagrams. Then only the person who made a diagram and the team's owners and
admins can open it, until somebody adds others.

### Delete a group

**Delete** says how many diagrams are shared with the group and asks first. Its
members keep the access they have in other ways, and stay in the team.

## Leave a team or remove somebody

- **Leave team**, on the team's page, is there for everyone. The only owner
  makes somebody else an owner first, or deletes the team.
- **Remove**, beside a person's name, is there for owners and admins. Only an
  owner can remove an owner.

Either way the person can no longer open the team or its diagrams, and the
invitations they made stop working. The diagrams they created stay in the team.
If they come back with a new invitation, they do not get back the access they
were given before.

## Delete a team

An owner clicks **Delete team** at the bottom of the team's page and types the
team's name to confirm. This deletes all its diagrams for everybody, with their
versions and discussions, and cannot be undone. To keep a diagram,
[move it](./access.md#move-a-diagram) out of the team first.

If you delete your account, the teams where you are the only person are deleted
with it. While you are the only owner of a team with other people, your account
cannot be deleted: make one of them an owner first.
