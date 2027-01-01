---
title: Set up the assistant
searchTitle: Connect an AI provider to your server
description: Connect your server to an AI provider or a model of your own, know what is sent to it, test it, and limit how much people ask.
---

On a [self-hosted server](../getting-started.md#run-your-own-server), people can
ask an [assistant](../ai-and-programs/assistant.md) about the diagram they have
open. It is off at first, and nothing in the app shows it then. An admin of the
server sets it up.

You choose who answers: a provider on the internet, with your key and at your
cost, or a model that runs on a computer of yours.

## What is sent

Read this first. Each message goes from your server to the provider, with:

- the messages of the chat, the newest ones up to 60,000 characters;
- the diagram's name, description and database;
- its tables, relationships, enums, groups and notes, with their comments;
- which tables are selected;
- for a review, also how the names are written and the
  [issues](../editor/issues.md) the app shows;
- when a person continues an answer that was cut off, the changes suggested so
  far.

Of a very large diagram, the names of the tables and the selected tables are
sent. The model then asks for the other tables it needs.

These are never sent:

- sample rows, versions, discussions and proposals;
- other diagrams;
- names and emails of people and teams, unless somebody wrote them into the
  chat or the diagram;
- who asks, and from where.

People read where their messages go, and what is sent, before their first one.
They read it again when you choose a provider at another host. What the
provider does with the messages is in its own terms.

Your server keeps no message and no answer, not even in its log. The chat is in
the browser of the person who asks.

## Before you start

You need:

- **The address** of the provider. Your server must be able to reach it.
- **A model** that can call tools and reads long texts. The test sends about
  30,000 tokens, and a long chat about a large diagram has more.
- **A key**, if the provider asks for one.

There are two kinds of provider:

| Kind of provider | For | Address |
| --- | --- | --- |
| **OpenAI-compatible (Chat Completions)** | Most providers, and most servers for a model of your own | Usually ends in `/v1`, such as `https://api.openai.com/v1` or `http://localhost:11434/v1` |
| **Anthropic (Messages API)** | Anthropic | `https://api.anthropic.com/v1` |

### A model of your own

- Choose **OpenAI-compatible (Chat Completions)**, and leave the key empty if
  your model's server asks for none.
- In Docker, `localhost` is the container itself. Enter an address at which the
  container reaches the computer with the model.
- Many such servers read only the first few thousand tokens unless you allow
  more. [The test](#send-a-test-request) finds that out.

## Set it up in the app

1. Open **Settings > Instance** and go to **Assistant**.
2. Fill in the fields:

   | Field | What to enter |
   | --- | --- |
   | **Kind of provider** | One of the two kinds above |
   | **Address** | As in the table above, without the part for one request, such as `/chat/completions` |
   | **Model** | The name the provider gives it |
   | **Key** | The key of the provider. Leave it empty if it asks for none |
   | **Longest answer in tokens** | From 1,000 to 128,000, at first 16,000. A model may allow less |
   | **Messages a day for each person** | From 1 to 10,000. Empty is no limit |
   | **Reasoning effort** | A word the model knows, such as `low` or `high`. Empty sends none. Only for an OpenAI-compatible provider |

3. Click **Save assistant settings**.
4. Click **Send a test request** and wait for the result.
5. Turn on **Turn the assistant on** and save again.

Whoever has a diagram open sees the assistant after loading the page again. Only
people who [can edit](../working-together/access.md) a diagram can ask about it.

### The key

The key is stored encrypted with [the secret key](./email.md#the-secret-key) of
your server, and never shown again. If the secret key is lost, the assistant
stops until you enter the provider's key again.

- **To keep it**, leave the field empty when you save.
- **To change the kind or the address**, enter the key again. The saved one is
  used only for the provider it was entered for.
- **To remove it**, turn on **Forget the saved key** and save.

If the address begins with `http`, the key and the diagrams travel unencrypted.
Use `https`, unless the provider runs on the same machine or in a network you
trust.

## Send a test request

The test sends one request as long as a real one, with the saved settings, and
asks the model to call a tool. It works while the assistant is still off, takes
two minutes at most, and can cost what such a request costs at your provider.

If it fails, the page says at which step, what to do, and the status and code of
the provider when there are any:

| The test failed at | What it means | What to do |
| --- | --- | --- |
| the connection | Nothing answers, the address points to another one, or what answers there is no provider of this kind | Check the address and the kind, and whether your server may reach it |
| securing the connection | The certificate is not trusted or is for another host, or the address needs `http` | Correct the address or the certificate |
| signing in | The key was refused or is missing, or the account is out of credit or at its limit | Enter another key, or look at the account at the provider |
| the model | There is no such model, it took too long, or the provider was busy or refused the request | Check the model's name and the end of the address. Try again, or choose another model |
| calling a tool | The model answered without the tool, or used it wrongly | Choose a model that can call tools, or allow longer answers if the page says so |
| the length of the request | The model reads less than it is sent | Give it a longer context on its server, or choose another model |

## Set it up from outside

You can give the same settings to the server when it starts, for example in
`compose.yaml`:

```yaml
environment:
  DBTABLESKETCH_ASSISTANT_KIND: openai_compatible
  DBTABLESKETCH_ASSISTANT_ADDRESS: https://api.example.com/v1
  DBTABLESKETCH_ASSISTANT_MODEL: example-model
  DBTABLESKETCH_ASSISTANT_KEY: change-me
```

`DBTABLESKETCH_ASSISTANT_ADDRESS` turns the assistant on.
[Configuration](./configuration.md) has the others. What you set this way wins
over the page, which shows it as **Set by the environment.** and does not let you
change it. With a key from outside, the kind and the address come from there too.

## Limits

**Messages a day for each person** counts all the diagrams of a person together,
from midnight to midnight UTC. People see how many they have left. A message that
failed before anything of the answer came does not count.

These limits are always there:

| What | At most |
| --- | --- |
| Answers at the same time | 1 for a person, 20 on the server |
| A message | 10,000 characters |
| One answer | 10 minutes, and 20 requests to the provider |
| Silence of the provider | 2 minutes |

One message can be several requests, for example when the model reads more tables
or corrects a change that did not fit. To limit what you spend, set a limit at the
provider too.

## People's own keys

Everybody with an account can ask the assistant with
[a key of their own](./accounts-and-settings.md#your-own-ai-key), which they pay for.
This works from the start, also while you have set up no assistant. Under **People's own
keys**, in the same section, you decide about it:

- **People can use their own key** is on at first. Turned off, no such key is used from the
  next question on.
- **More addresses to choose from** adds providers to the list, beside OpenAI and
  Anthropic: a name, the kind and the address. People cannot enter an address themselves,
  since your server connects to it.

Turning the switch off or removing an address deletes no keys. Their owners read why theirs
is not used, and can delete it.

You never see anybody's key. The [audit log](./audit-log.md) says who added, changed or
deleted one and for which provider. Questions asked with an own key count neither for
**Messages a day for each person** nor in the numbers below. The limits in the table above
hold for them too.

To set both from outside, use `DBTABLESKETCH_ASSISTANT_OWN_KEYS_ALLOWED` and
`DBTABLESKETCH_ASSISTANT_OWN_KEY_ADDRESSES`:

```yaml
environment:
  DBTABLESKETCH_ASSISTANT_OWN_KEYS_ALLOWED: "true"
  DBTABLESKETCH_ASSISTANT_OWN_KEY_ADDRESSES: Company models | openai_compatible | https://models.example.com/v1
```

## See how it goes

The same section has:

- **Last failed question**: what went wrong, when, and the status and code of the
  provider. It says nothing of who asked or what.
- **Last 30 days**: the messages, and the tokens the model read and wrote, of
  everybody together. Tokens are counted as far as the provider tells them.

The server keeps these numbers for each person and day, for 30 days, but the page
does not show them by person.

People who cannot get an answer read what to do, and to tell you if it is the key,
the credit or the model. They never see the address, the key or the provider's own
message, only the host and the model.

## Turn it off

Turn off **Turn the assistant on** and save. New questions are refused at once, and
the assistant is gone from the app when people load the page again. The settings and
the key are kept. [People's own keys](#peoples-own-keys) have a switch of their own.

If the address is set from outside, remove it there and restart the server.

[Take to your AI](../ai-and-programs/your-own-ai.md) and
[agents with a token](../ai-and-programs/connect-an-agent.md) do not need the
assistant and stay as they are.
