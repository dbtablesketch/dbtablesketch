---
title: Email
searchTitle: Send email from your server over SMTP
description: Connect your server to a mail server, send a test email, and see which emails go out, to whom, and what they never hold.
---

A [self-hosted server](../getting-started.md#run-your-own-server) can send
emails through a mail server you have. It is off at first, and everything else
works without it. An admin of the server sets it up.

With email on:

- people who forgot their password [help themselves](#a-new-password-by-email);
- invitations go out by email, and you can still copy their links;
- people hear of diagrams shared with them, of accepted invitations and of
  discussions.

## Set it up in the app

You need the name of your mail server, and its username and password if it asks
for them.

1. Set [`DBTABLESKETCH_PUBLIC_URL`](./https-and-proxy.md#the-public-address)
   and restart the server. The links in emails start with this address, and
   email cannot be turned on without it.
2. Open **Settings > Instance** and go to **Email**.
3. Turn on **Send email** and fill in the fields:

   | Field | What to enter |
   | --- | --- |
   | **Mail server** | A host name such as `smtp.example.com`, without a port |
   | **Port** | Leave it empty for the usual one |
   | **Security** | **STARTTLS**, **TLS** or **None**, as your mail server asks. **None** works only without a username |
   | **Username** and **Password** | Leave them empty if the mail server does not ask for them |
   | **Sender address** | The address the emails come from |
   | **Sender name** | A name beside that address. It can be empty |

4. Click **Save email settings**.
5. Click **Send a test email**. It goes to your own address.

If the test does not go out, the page says which step failed: connecting,
securing the connection, signing in or sending. Below it is what the mail
server replied. "The mail server took a test email" means only that: if nothing
arrives, look in the spam folder and in the log of the mail server.

The password is stored encrypted and never shown again. When you change the
mail server, its port or the security, enter the password again.

## Set it up from outside

You can give the same settings to the server when it starts, for example in
`compose.yaml`:

```yaml
environment:
  DBTABLESKETCH_PUBLIC_URL: https://diagrams.example.com
  DBTABLESKETCH_SMTP_HOST: smtp.example.com
  DBTABLESKETCH_SMTP_USERNAME: diagrams
  DBTABLESKETCH_SMTP_PASSWORD: change-me
  DBTABLESKETCH_SMTP_SENDER_ADDRESS: diagrams@example.com
```

`DBTABLESKETCH_SMTP_HOST` turns email on. [Configuration](./configuration.md)
has the others and their defaults. What you set this way wins over the page,
which shows it as **Set by the environment.** and does not let you change it.
With a password from outside, the host, the port and the security come from
there too, or are the defaults.

## Which emails go out

| Email | To whom | Can be turned off |
| --- | --- | --- |
| Test email | The admin who clicks the button | No |
| Invitation to a team, a diagram or the server | The invited address | No |
| Link to set a new password | The address of the account | No |
| Link to confirm an address | The address of the account | No |
| The password was changed or reset | The address of the account | No |
| The email address was changed | The earlier address | No |
| The account was connected to a [sign-in provider](./single-sign-on.md#connect-the-account-you-have), or disconnected | The address of the account | No |
| An [API token](../ai-and-programs/api-tokens.md) was made | The address of the account | No |
| **Diagrams shared with you** | Whoever is given access to a diagram by name | Yes |
| **Accepted invitations** | Whoever invited to the team or the diagram | Yes |
| **Mentions** | Whoever is [mentioned](../working-together/discussions.md#mention-somebody) and has not read it | Yes |
| **New messages in discussions** | Whoever [takes part](../working-together/discussions.md#emails) and has not read them | Yes |

The last four go only to a [confirmed address](#confirm-your-address). Each
person turns them on and off under **Settings > Notifications**, which is there
while the server sends email. Each of these emails also ends with a link that
turns its kind off, without signing in.

None of these four is about something you did yourself.

### What emails never hold

- A password.
- What somebody wrote in a discussion.
- Anything from inside a diagram, such as its tables.

They do hold names: of the person who did something, and of the diagram or the
team. An invitation to a diagram does not name its team. Emails load no images
and nothing else from the internet.

## Confirm your address

For everyone with an account. **Settings > Account** says whether your address
is confirmed. Until it is, you get none of the last four emails above.

1. Click **Send confirmation**.
2. Open the link in the email, and sign in if you are asked to. It works once,
   for 24 hours.

The server does not send this email by itself. Setting a new password with a
link from an email confirms the address too. A new address has to be confirmed
again.

## A new password by email

1. On the sign-in page, click **Forgot password** and enter the email of the
   account.
2. Open the link in the email. It works once, for 1 hour.
3. Enter a new password. You are signed out everywhere, and sign in with it.

The page says the same after every address, so nobody learns from it who has an
account. If nothing arrives, check the address and the spam folder. A suspended
account gets no link. For an account that signs in only at the
[provider](./single-sign-on.md), the email has no link either: it says to use
**Continue with** and the provider's name.

Without email, whoever runs the server
[resets the password](./accounts-and-settings.md#a-forgotten-password).

## When an invitation did not arrive

The invitations that are still open say how their email stands:

- **Waiting**: it is on its way.
- **Sent**: your mail server took it.
- **Not sent**: it did not go out.

**Send again**, in the menu of the invitation, sends it with a new link, and
the old one stops working. The new link is shown to you too, to give it by
hand.

The server tries an email four times within about 20 minutes, and gives up at
once if the mail server refuses it for good. Its log says why. Emails that are
waiting when the server stops are lost.

## Limits

They keep a server from being used to flood somebody with emails:

| Email | At most |
| --- | --- |
| Invitations by one person | 20 an hour, and 3 a day to one address |
| Links to set a new password | 3 an hour to one address |
| Links to confirm an address | 3 an hour for one account |

Beyond the first limit, invitations are still made, and you give the link by
hand.

## The secret key

The server encrypts the password of the mail server, the client secret of
[single sign-on](./single-sign-on.md), the key of the
[assistant](./assistant.md)'s provider and people's
[own AI keys](./accounts-and-settings.md#your-own-ai-key) with a key of its own, so that a copy of the
database alone does not give them away. The first start makes this secret key and
puts it into the file `secret.key` in the data folder. You can set
`DBTABLESKETCH_SECRET_KEY` instead. This makes one:

```sh
openssl rand -hex 32
```

[Keep the key](./backup-and-upgrade.md) as you keep your backups. If it is
lost, the server starts with another one. Then:

- no email goes out until you enter the password again;
- nobody can sign in at the provider until you enter its client secret again;
- the assistant stops until you enter the key of its provider again, and everybody
  with an AI key of their own has to enter theirs again;
- the links in earlier emails that turn a kind off stop working.
