---
title: Single sign-on
searchTitle: Single sign-on with OpenID Connect
description: Let people sign in with the account they have at your organization, decide who gets in, fill teams from groups, and turn passwords off.
---

People can sign in to a
[self-hosted server](../getting-started.md#run-your-own-server) with the
account they have at your organization. It works with one provider that supports
OpenID Connect. An admin of the server sets it up. It is off at first, and
passwords go on working beside it.

## Set it up

1. Set [`DBTABLESKETCH_PUBLIC_URL`](./https-and-proxy.md#the-public-address)
   and restart the server. The provider sends people back to this address.
2. Open **Settings > Instance**, go to **Single sign-on**, and click **Copy
   address** beside **Redirect address**. It looks like this:

   ```text
   https://diagrams.example.com/api/auth/oidc/callback
   ```

3. Register the server at your provider, as a web application with a client
   secret, and give it that address. You get a client ID and a client secret.
   [Below](#keycloak) are the steps for Keycloak.
4. Back in **Single sign-on**, fill in the fields:

   | Field | What to enter |
   | --- | --- |
   | **Issuer** | The provider's address, exactly as the provider writes it, also with a slash at the end if it has one. It starts with `https://` |
   | **Client ID** and **Client secret** | What the provider gave you |
   | **Name of the provider** | What people read on the button: "Continue with Example" |

5. Click **Save single sign-on**. The server asks the provider whether the
   issuer is right, and saves nothing if it is not.
6. Try it: [connect your own account](#connect-the-account-you-have), sign out,
   and click **Continue with** and the provider's name on the sign-in page.

The client secret is stored [encrypted](./email.md#the-secret-key) and never
shown again. When you change the issuer or the client ID, enter it again. To
turn single sign-on off, empty **Issuer** and save.

### Keycloak

In the admin console, in the realm of your people:

1. Under **Clients**, click **Create client**. Keep the type **OpenID Connect**,
   enter a **Client ID** such as `diagrams`, and click **Next**.
2. Turn on **Client authentication** and leave **Standard flow** on. Click
   **Next**.
3. Paste the redirect address into **Valid redirect URIs** and save.
4. Copy the client secret from the **Credentials** tab.

The issuer is `https://id.example.com/realms/office`, with your host and the
name of your realm.

To send people's [groups](#fill-teams-from-groups) along:

1. In the client, open **Client scopes** and click the scope that ends with
   `-dedicated`.
2. Add a mapper of the type **Group Membership**.
3. Enter `groups` as **Token Claim Name**, and leave **Add to ID token** on.
4. With **Full group path** on, a group is called `/designers`. Turn it off for
   `designers`.

### Another provider

The server asks for the scopes `openid`, `email` and `profile`, and uses the
authorization code flow with PKCE. It reads the name, the email and every other
claim from the ID token only. If the provider leaves the email out there, a
sign-in cannot make an account.

## Who gets an account

An account belongs to a person at the provider, never to an email. Somebody who
has an account here and signs in at the provider for the first time is **not**
connected to it, even with the same email. They read "This sign-in has no
account here" and [connect their account](#connect-the-account-you-have) first.

For people without an account there are two ways:

- **Create accounts at the first sign-in** makes one for everybody who signs in
  at the provider. It is off at first.
- **An invitation** has the button **Continue with** too. It makes the account
  if the email at the provider is the invited one. For a team or a diagram,
  [**Accounts by invitation**](./accounts-and-settings.md#let-people-in) has to
  be on, or the setting above.

An account made this way is a member, not an admin, and has no password. It gets
the name and the email from the provider. The email counts as
[confirmed](./email.md#confirm-your-address) if the provider says that it is.

### Only some of the people

To let in only a part of the people at the provider, fill in **Required claim**
and **Required value**, such as `groups` and `designers`. The claim must have
exactly this value, or have it in its list. The server looks at every sign-in,
so somebody who loses the value cannot sign in there again.

## Fill teams from groups

If the provider sends a person's groups, a team can take its people from them.

1. An admin of the server enters the claim's name, often `groups`, in **Claim
   with the groups** and saves.
2. An owner or admin of the team opens it under **Settings > Teams** and goes to
   **Members from**, followed by the provider's name.
3. They enter a group in **Value**, exactly as the provider writes it, choose
   **Member** or **Admin**, and click **Add**.

From then on, every sign-in at the provider brings the person's teams up to
date:

- They join each team that lists one of their groups. With more than one group
  in it, they get the higher role.
- They leave a team they were in only because of a group they no longer have,
  or that the team no longer lists. The diagrams they created stay there.
- Memberships from an invitation are never changed.

This makes no accounts by itself: that is what the settings above decide. If
the provider sends no groups for a person, that counts as being in none.

The team's page marks these people **From the sign-in provider**. Nobody can
remove them there or switch them between member and admin. An owner can make one
an owner; the provider then leaves that person alone. They can leave the team,
but come back with their next sign-in.

If you empty **Claim with the groups** or remove the provider, these people stay
in their teams, and the owners and admins decide about them again.

## Connect the account you have

For everybody with an account and a password:

1. Open **Settings > Account** and go to **Sign in with**, followed by the
   provider's name.
2. Click **Connect**, enter your password, and sign in at the provider. You come
   back to the same page.

You can now sign in both ways. **Disconnect** ends that, after your password. It
signs you out where you signed in through the provider, except in this browser,
and takes you out of the teams you are in because of it. You cannot disconnect
while it is the only way you can sign in.

### An account without a password

Where others enter their password, for example to change their email or delete
their account, you sign in at the provider again. Under **Password** you can set
one, to sign in without the provider too.

## How long a sign-in lasts

Whoever signed in at the provider is signed out after 24 hours, however much
they use the app. **Hours until people sign in again** changes that, from 1 to
720. The app does not hear when somebody leaves your organization, so this is
also the longest they can stay in. To end it at once,
[suspend the account](./users.md#suspend-an-account).

Signing out here does not sign you out of the provider. The sign-in page then
offers that, if the provider can do it.

## Turn passwords off

With **Sign in with a password** off, only admins of the server can use one.
Nobody can create an account with a password either.

1. Give people time to connect their accounts.
2. Turn the switch off and save. A question says how many people have not
   connected yet: once signed out, they cannot sign in again.
3. Click **Turn off passwords**. Nobody is signed out by that.

### The way back in

If the provider does not answer, or its settings are wrong, an admin of the
server still gets in:

1. On the sign-in page, click **Sign in as admin** and use the password.
2. Under **Settings > Instance**, mend the provider's settings, or turn **Sign
   in with a password** on again.

So make sure that an admin has a password and knows it. An admin without one
gets one from the
[command line](./accounts-and-settings.md#a-forgotten-password). Without a
provider set, passwords work for everybody, whatever the switch says.

## Set it up from outside

You can give the settings to the server when it starts, for example in
`compose.yaml`:

```yaml
environment:
  DBTABLESKETCH_PUBLIC_URL: https://diagrams.example.com
  DBTABLESKETCH_SSO_ISSUER: https://id.example.com/realms/office
  DBTABLESKETCH_SSO_CLIENT_ID: diagrams
  DBTABLESKETCH_SSO_CLIENT_SECRET: change-me
  DBTABLESKETCH_SSO_BUTTON_NAME: Example
```

[Configuration](./configuration.md#every-setting) has the others. What you set
this way wins over the page, which shows it as **Set by the environment.** and
does not let you change it. This holds for passwords too: with
`DBTABLESKETCH_SSO_PASSWORD_SIGN_IN` set to `false`, change it there and restart
the server to turn them on again.

## If signing in does not work

- **"The server found no provider it can use at this address."** The server
  itself has to reach the issuer, not only your browser. Check the address, and
  the firewall between them.
- **"The provider at this address calls itself by another one."** Copy the
  issuer from the provider. Often only the slash at the end differs.
- **The provider shows an error about the redirect address.** Register exactly
  the address that **Single sign-on** shows.
- **"This sign-in has no account here."** The person has to connect their
  account, needs an invitation, or lacks the required value. The page does not
  say which. Whoever runs the server can look at the settings above.
- **"Signing in at the provider does not work at the moment."** An admin finds
  the reason under **Settings > Instance**, above the fields.

The [audit log](./audit-log.md) shows who signed in at the provider.
