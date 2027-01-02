---
title: Accounts and settings
searchTitle: Accounts and settings of your own server
description: Let people in, manage your own account, reset a forgotten password, find your diagrams, and change the settings of the server.
---

The first account, made during the setup, is the server's admin. Every other
account is a member, until an admin
[makes it one too](./users.md#more-than-one-admin). An admin runs the server,
but that opens nobody's diagrams to them:
[access](../working-together/access.md) is given for each diagram, and in
[teams](../working-together/teams.md).

## Let people in

On a new server, only people with an invitation can make an account. There are
three ways in, and [single sign-on](./single-sign-on.md#who-gets-an-account) can
be a fourth:

| Way | Who opens it | What the person gets |
| --- | --- | --- |
| [An invitation to the server](./users.md#invite-a-person) | An admin of the server | An account |
| An invitation to a [team](../working-together/teams.md#invite-people) or a [diagram](../working-together/access.md#guests) | Whoever runs the team or manages access to the diagram | An account, and the team or the diagram |
| **Public sign-up** | An admin of the server, for everybody | An account |

Two switches under **Settings > Instance** decide about them:

- **Accounts by invitation** is on at first. With it off, an invitation to a
  team or a diagram works only for people who have an account. Invitations to
  the server still make accounts.
- **Public sign-up** is off at first. While it is on, the sign-in page has
  **Create an account**, and anyone who can reach the server can make one. The
  server does not check that the email address is theirs. Leave it off on a
  server that is open to the internet.

## Signing in

You stay signed in for 30 days after your last visit, or for 24 hours if you
signed in at a [provider](./single-sign-on.md#how-long-a-sign-in-lasts). After 5
wrong passwords for one email, or 20 in all from one network address, the server
refuses more tries for up to 15 minutes. The page says how long to wait.

## Your account

Your avatar, in the top right corner of the list of your diagrams and of the
settings, opens a menu with **Profile settings** and **Sign out**. The first leads
to **Settings > Account**, which has:

- **Photo**: a picture in place of your initials. See
  [below](#your-photo).
- **Profile**: your name and email. A new email needs your current password.
  On a server that sends email, it also says whether your address is
  [confirmed](./email.md#confirm-your-address).
- **Password**: a new one signs you out everywhere except in this browser.
- **Sign in with** and the provider's name, on a server with single sign-on:
  [connect your account](./single-sign-on.md#connect-the-account-you-have) to it.
- **Your own AI key**, unless the server's admin turned it off: see
  [below](#your-own-ai-key).
- **Session**: **Sign out** ends it in this browser, and **Sign out
  everywhere** on every device.
- **Delete account**: see below.

An account [without a password](./single-sign-on.md#an-account-without-a-password)
signs in at the provider again where the page would ask for one.

On a server that sends email, **Settings > Notifications** has a switch for
each kind of [email about diagrams, discussions and
invitations](./email.md#which-emails-go-out).

### Your photo

1. Under **Photo**, click **Upload photo** and choose a PNG, JPEG, WebP or GIF
   file of up to 5 MB.
2. Look at how it will be shown, and click **Save photo**.

People who are signed in see it wherever your avatar is: in an open diagram, in
discussions, in your teams, in **Manage access**, on the **Users** page and beside
your decision about a proposal. Public links, embeds and emails never show it.

Your browser cuts out the middle of the picture and makes it small. Only that is
sent to the server. The original stays on your computer, and with it what the file
says of the place where it was taken.

**Change photo** and **Remove photo** are in the same place. An admin of the server
can [remove a photo](./users.md#remove-a-photo) too.

### Your own AI key

You can ask [the assistant](../ai-and-programs/assistant.md) with a key that you pay for
yourself, also on a server whose admin has set up no assistant. **AI** in the top bar of
the editor then has **Use your own AI key**, which leads here.

1. Under **Your own AI key**, choose a **Provider**: OpenAI, Anthropic, or one that
   the admin added.
2. Enter the **Model**, by the name the provider gives it, and your **Key**.
3. Click **Save AI key**, then **Send a test request**. The test is paid with your key,
   and says at which step it fails.

Your questions are then paid with your key, and do not count for the messages you have
in a day. Each one sends the chat and the schema of the diagram from this server to
the provider. The assistant says whose key it uses, and asks you again before your
questions go somewhere else.

- **The key** is stored encrypted and never shown again, not to you and not to an admin.
  **Replace** takes a new one.
- **If the server has an assistant too**, your key is used. **Use the server's AI in place
  of my key** switches, and keeps your key. When one of the two fails, the other is never
  used in its place.
- **Delete** makes the server forget the key, the provider and the model. To end the key
  itself, revoke it at the provider.

If the admin turns off people's own keys or removes your provider, the page says that your
key is not used any more. It stays saved until you delete it.

### Delete your account

**Delete account** deletes your account and your personal diagrams, for good. It
asks for your password and your email. Teams in which you are the only person
are deleted too. Diagrams in other teams stay there.

You cannot delete your account while you are:

- the only owner of a team with other people. Make one of them an owner first,
  or delete the team;
- the last admin of the server. [Make somebody else an
  admin](./users.md#more-than-one-admin) first.

## A forgotten password

On a server that [sends email](./email.md#a-new-password-by-email), use **Forgot
password** on the sign-in page.

Without email, or when no admin can sign in, whoever runs the server sets a new
password from the command line:

```sh
docker exec -it dbtablesketch dbtablesketch reset-password --email ana@example.com
```

It asks for the new password twice, and signs that person out everywhere. They
can then change it under **Settings > Account**. The app has no page where an
admin sets the password of somebody else.

With Compose, use `docker compose exec` in place of `docker exec -it`. Without Docker, run
`./dbtablesketch reset-password --email ana@example.com` in the folder that has the server's
`data` folder, with the [settings](./configuration.md) it runs with. In a script, add
`--password-stdin` and send the password as one line.

On Windows the program is `.\dbtablesketch.exe`. In a PowerShell script, set how text is sent first,
since Windows PowerShell turns letters such as `é` into `?` otherwise. Here the password is in
`$newPassword`:

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$newPassword | .\dbtablesketch.exe reset-password --email ana@example.com --password-stdin
```

## The dashboard

After signing in you see your diagrams as cards, one place at a time. The menu
above them switches between:

- **Personal**: your own diagrams;
- each of your [teams](../working-together/teams.md): the diagrams there that
  you can open;
- **Shared with me**: diagrams you are a
  [guest](../working-together/access.md#guests) on. It is there once somebody
  shared one with you.

The list opens at the place you used last. Within a place:

- Sort the cards by **Last edited**, **Created** or **Name**.
- Click the star on a card to find it under **Favorites**.
- Put diagrams into [folders](../working-together/access.md#folders).
- The `...` menu of a card, or a right-click, has **Open in a new tab**, **Edit**
  for the name and description, **Make a copy**, **Move to folder**, **Move to**
  and **Delete**. It shows only what you may do with that diagram.

**New diagram** starts with an empty diagram, an import or a diagram file. Once
you are in a team, it asks where to save.
[Saving on a server](../editor/saving.md#saving-on-a-server) explains the rest.

## Instance settings

**Settings > Instance** is there for the admins only. Click **Save** after a
change; no restart is needed.

| Setting | At first | What it does |
| --- | --- | --- |
| **Public sign-up** | Off | Lets [anyone](#let-people-in) create an account |
| **Accounts by invitation** | On | Lets people [invited](#let-people-in) to a team or a diagram create an account |
| **Playground without an account** | On | Opens the [playground](#the-playground) |
| **Tables per playground diagram** | No limit | The most tables a playground diagram may have, from 1 to 10000 |
| **Snapshot links expire** | Off | Deletes [snapshots](../sharing/snapshot-links.md#how-long-a-link-works) that nobody opens |
| **API for programs** | On | Lets [programs and agents](#programs-and-agents) in with a token |
| **API requests per minute** | No limit | The most requests a minute with one token, from 1 to 100000 |
| **Diagram links without a token** | Off | Lets [programs without a token](#programs-and-agents) make links that open a schema |
| **Update check** | Off | Looks for [new versions](#updates) |
| **Keep log for days** | 365 | How long the [audit logs](./audit-log.md) of the server and its teams keep an event, from 30 to 3650 days |

Below them are four sections of their own: [**Email**](./email.md),
[**Single sign-on**](./single-sign-on.md), [**Assistant**](./assistant.md) and
[**Updates**](#updates). The first three have their own save button.

### The playground

At `/draw`, people can use the editor without an account. The sign-in page
links to it as **Try without an account**. Their diagrams stay in their own
browser, as on this site, and are not sent to your server. The exception is a
[snapshot link](../sharing/snapshot-links.md), which stores a copy on it.

**Save to account** moves such a diagram to the server, after signing in. The
table limit does not count there.

If you turn the playground off, `/draw` leads to the sign-in page. Diagrams
that people have in their browsers are not deleted, and are there again when
you turn it back on. Snapshot links made before still open.

### Programs and agents

People can make [API tokens](../ai-and-programs/api-tokens.md) for their
programs and [connect AI agents](../ai-and-programs/connect-an-agent.md). A
token never opens more than its person can open.

- **API for programs** is on at first. With it off, every request of a program
  or an agent is refused, with a token or without one. The tokens are kept, and
  work again once it is on.
- **API requests per minute** keeps one program from taking the server for
  itself. Each token is counted on its own, for programs and agents together.
  Requests without a working token are counted for the network address they come
  from. Behind a proxy, set
  [`DBTABLESKETCH_TRUST_PROXY`](./https-and-proxy.md#trust-the-proxy) for that.
- **Diagram links without a token** lets any program that can reach the server
  send a schema to `/mcp` and get a link that opens it as a diagram. Nothing of
  it is stored, and the program can read and change nothing. Strangers can then
  use your server's time, so set a limit too.

### Updates

**Update check** decides when the server asks GitHub for new releases:

- **Off**: never.
- **Manual**: when you click **Check for updates**, at most once a day.
- **Daily**: once a day.

**Updates**, below the settings, shows the version you run and a newer one with
its release notes and how to get it. The server does not
[upgrade](./backup-and-upgrade.md#upgrade) itself. A beta is offered newer betas
and stable releases.

The request holds the version you run, and nothing about your diagrams or
accounts. Apart from it, the server connects only to what you set up: your
[mail server](./email.md), a [sign-in provider](./single-sign-on.md), your
[database](./database.md), the provider of the [assistant](./assistant.md), and those
of [people's own AI keys](./assistant.md#peoples-own-keys).
