---
title: Connect an agent
searchTitle: Connect an AI agent to diagrams with MCP
description: Connect an AI agent to your server, so it can read your diagrams, make new ones and propose changes that you apply or decline.
---

An AI agent can work with the diagrams on a
[self-hosted server](../getting-started.md#run-your-own-server). It connects
through MCP, a protocol that many AI programs speak. Everyone with an account
can connect one, with an [API token](./api-tokens.md) of their own.

The address is the one of your server with `/mcp` behind it, for example
`https://diagrams.example.com/mcp`.

## Connect it

1. Choose **Settings**, then **API tokens**, and
   [make a token](./api-tokens.md#make-a-token). With **Read**, the agent reads
   your diagrams. With **Read and write**, it also makes new ones and proposes
   changes.
2. On the computer the agent runs on, put the token into the environment
   variable `DBTABLESKETCH_TOKEN`.
3. On the same page, go to **Connect an agent** and choose your program.
4. Click **Copy** and put the text into the file named there. If the file is
   there already, add the server to it.
5. Start the agent's program again, so it finds the token.
6. Ask the agent to list your diagrams.

The text has your server's address and the name of the variable, never the token
itself. You can commit the file, and each person uses a token of their own.

### Claude Code

For one project: `.mcp.json` in the project's folder.

```json
{
  "mcpServers": {
    "dbtablesketch": {
      "type": "http",
      "url": "https://diagrams.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DBTABLESKETCH_TOKEN}"
      }
    }
  }
}
```

### Codex

For one project: `.codex/config.toml`. For all your projects:
`~/.codex/config.toml`. Codex reads the file of a project only when you have
marked the project as trusted.

```toml
[mcp_servers.dbtablesketch]
url = "https://diagrams.example.com/mcp"
bearer_token_env_var = "DBTABLESKETCH_TOKEN"
```

### Grok Build

For one project: `.cursor/mcp.json`. For all your projects:
`~/.cursor/mcp.json`. Grok Build was called Cursor before, and its folder still
is.

```json
{
  "mcpServers": {
    "dbtablesketch": {
      "url": "https://diagrams.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${env:DBTABLESKETCH_TOKEN}"
      }
    }
  }
}
```

### VS Code

For one project: `.mcp.json`. For all your projects:
`~/.copilot/mcp-config.json`.

```json
{
  "mcpServers": {
    "dbtablesketch": {
      "type": "http",
      "url": "https://diagrams.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${DBTABLESKETCH_TOKEN}"
      },
      "tools": ["*"]
    }
  }
}
```

### Another program

It has to speak MCP over HTTP and send a header of your choice. Give it the
address with `/mcp`, and the header `Authorization` with `Bearer`, a space and
the token. The server has no sign-in page for agents, so a program that can only
connect through one does not work.

## What an agent can do

| What | **Read** | **Read and write** |
| --- | --- | --- |
| List the diagrams of the token's place | Yes | Yes |
| Read a diagram: all of it or some tables, short or in full | Yes | Yes |
| Give you the links to a diagram | Yes | Yes |
| Look up the column types of a database | Yes | Yes |
| Turn a schema it wrote into a link that opens it as a diagram | Yes | Yes |
| Make a new diagram from SQL or DBML | No | Yes |
| Propose changes to a diagram | No | Yes |
| See what became of its proposal | Yes | Yes |

A token opens [one place](./api-tokens.md#what-a-token-opens), and never more
than you can open yourself.

A **new diagram** is saved in the token's place, private. A **link** saves
nothing: the schema is in the link, and whoever opens it decides whether to save
the diagram. If the agent sends the same schema with the same name again within
24 hours, you still have one diagram.

### What it cannot do

- **Change a diagram.** It sends a [proposal](./proposals.md), and nothing changes until somebody
  who can edit the diagram applies it. To send one, you need at least **Can
  comment** on the diagram.
- Share a diagram, make it public or give somebody access.
- Delete anything.

### What people wrote in a diagram

A comment or a note can hold a sentence that reads like an order to an AI. The
server marks everything people typed for the agent, as data and not as
instructions. An agent can still make mistakes, so read what it proposes before
you apply it.

What an agent reads goes to the AI it runs on. Give it a token for a place whose
diagrams may go there.

## Links without a token

An admin of the server can let programs without a token make links that open a
schema as a diagram. The setting is **Diagram links without a token**, under
**Settings > Instance**, and is off at first.

Without a token, a program can do only this. It reads and saves nothing on the
server. But anyone who can reach the server can then use its time, so
[set a limit](../self-hosting/accounts-and-settings.md#programs-and-agents) if
it is open to the internet.

Somebody who is not signed in can open such a link while the
[playground](../self-hosting/accounts-and-settings.md#the-playground) is on.

## When it does not work

- **The agent says the token is missing or does not work.** Its program does not
  see the variable. Set it where the program is started, and start the program
  again. If that is right, look under **Settings > API tokens** whether the
  token has expired.
- **It asks you to sign in to the server.** You sign in only at a provider, and
  the last time is more than 30 days ago.
  [Sign in once](./api-tokens.md#when-a-token-stops-working) in a browser.
- **It does not find a diagram.** The diagram is in another place than the
  token's. Make a token for that place.
- **It can read, but not make or propose anything.** The token has only
  **Read**. Make one with **Read and write**.
- **It cannot reach the server.** The address has to work from where the agent
  runs. An agent in the cloud does not reach a server in your own network.
- **There is no Connect an agent on the page.** The admin has turned the API
  off, for agents too.
- **Its links begin with `/`.** The server does not know its own address. The
  admin sets the
  [public address](../self-hosting/https-and-proxy.md#the-public-address).
- **A schema is too long for a link.** Ask the agent to make a diagram instead,
  with a token that has **Read and write**.

## Every tool

An agent finds the tools by itself once it is connected. When the newest release
has their description, this site shows them as a page: **MCP server**, in the
menu of these docs.
