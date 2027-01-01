---
title: Audit log
searchTitle: Audit log of a self-hosted server
description: See who signed in, who changed accounts and settings, and who gave whom access to a team's diagrams. Filter it and export it.
---

A [self-hosted server](../getting-started.md#run-your-own-server) writes down
who changed what. There is nothing to turn on. There are two kinds of logs:

| Log | Where | Who reads it |
| --- | --- | --- |
| Of the server | **Settings > Audit log** | The admins of the server |
| Of a team | **Settings > Teams**, the team, **See the audit log** | The owners and admins of that team |

The two are apart. An admin of the server does not see what happens in a team
they are not in. Of a deleted team, the server's log has only the id.

## What is in it

**The server's log** has:

- sign-ins, with a password or at the
  [provider](./single-sign-on.md), and signing out everywhere;
- failed sign-ins to an account that exists;
- accounts that were created, deleted, suspended or made admin, and invitations
  to the server;
- changed passwords and emails, and accounts connected to the provider or
  disconnected;
- [API tokens](../ai-and-programs/api-tokens.md) for personal diagrams that were
  made or revoked;
- [AI keys of their own](./accounts-and-settings.md#your-own-ai-key) that people added,
  changed or deleted, with the provider and never the key;
- photos that an admin removed;
- changed settings of the server, and deleted teams.

Each event has the network address it came from. Behind a proxy, that is the
proxy's own address until you set
[`DBTABLESKETCH_TRUST_PROXY`](./https-and-proxy.md#trust-the-proxy). A password
that was [reset from the command line](./accounts-and-settings.md#a-forgotten-password)
is there as done by **The operator of the server**.

**A team's log** has:

- who joined, left, was removed, was invited or got another role;
- changes of the team's name, its groups and who is in them;
- API tokens for the team that were made or revoked;
- who got access to a diagram, lost it or got another level, guests too;
- diagrams made public or private, and public links that were replaced;
- diagrams moved into the team or out of it, or deleted, and deleted versions of
  other people.

A team's log has no network addresses.

### What is never in it

- Passwords, links, tokens and other secrets. When one changes, the log says only that.
- Anything from inside a diagram. The log is not a history of edits: that is
  what [versions](../editor/versions.md) are for.
- What happens with personal diagrams.
- Failed sign-ins with an email that has no account.

Nobody can change or delete an event in the app.

## Find something

The newest events come first, 50 at a time. **Show more** loads the next ones.
Point at a time to read it exactly. Above the list are the filters:

- **Person** finds what somebody did, and what was done to them.
- **What happened** finds one kind of event, such as **Sign-in failed**.
- **From** and **Until** are days in your time zone, both included.

The filters are in the page's address, so you can keep it as a bookmark.

## Export it

**Export as CSV** and **Export as JSON** download every event that fits the
filters, not only those on the page. Times are in UTC. The export is an event in
the log itself.

In the CSV, a cell that a spreadsheet would run as a formula starts with a `'`.

## How long events stay

Events are kept for 365 days. An admin of the server changes that with **Keep
log for days** under
[**Settings > Instance**](./accounts-and-settings.md#instance-settings), from 30
to 3650, for the server and all teams. Older events are deleted once a day, for
good. To keep them longer, export them.

A team's log is deleted with the team. When an account is deleted, its events
stay, but show **Deleted account** in place of the name.
