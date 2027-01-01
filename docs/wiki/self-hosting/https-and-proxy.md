---
title: HTTPS and a proxy
searchTitle: HTTPS with Caddy or nginx as the proxy
description: Put a DBTableSketch server behind Caddy or nginx with HTTPS, and tell it its address and its proxy.
---

The server itself speaks plain HTTP. When people reach it over a network, put
a reverse proxy with HTTPS in front of it. Otherwise passwords and diagrams
travel unprotected, and browsers turn off some features, such as the **Copy**
buttons.

Give DBTableSketch a host name of its own, such as `diagrams.example.com`. It
cannot run below a path of another site.

## Two settings

```yaml
environment:
  DBTABLESKETCH_PUBLIC_URL: https://diagrams.example.com
  DBTABLESKETCH_TRUST_PROXY: "true"
```

### The public address

`DBTABLESKETCH_PUBLIC_URL` is the address in the browser, with `https://`.
It does five things:

- The sign-in cookie is sent over HTTPS only.
- Changes are accepted only from pages at that address. If it does not match
  what people open, signing in fails with "This request came from another
  site."
- The links in [emails](./email.md) start with it. Without it, the server sends
  none.
- A provider for [single sign-on](./single-sign-on.md) sends people back to it.
  Without it, nobody can sign in there.
- The addresses of diagrams that [programs and
  agents](#programs-and-agents) get start with it. Without it, they get only
  paths, such as `/d/...`.

### Trust the proxy

The server counts wrong passwords by network address, to slow down guessing. It
also writes the address into the [audit log](./audit-log.md), and counts requests
of programs without a working token by it, if you
[set a limit](./accounts-and-settings.md#programs-and-agents).
Behind a proxy, every request seems to come from the proxy. Without this
setting, a few people who mistype their password can lock out everyone for up
to 15 minutes.

With `DBTABLESKETCH_TRUST_PROXY` set to `true`, the server takes the address
from the `X-Forwarded-For` header, which the proxy sets. It uses the last
address in it.

**Leave it off when there is no proxy.** Anyone can send that header. A person
who reaches the server directly could give a new address with every guess, and
the limit would never stop them. For the same reason, let only the proxy reach
the port. If it runs on the same machine, publish the port like this:

```yaml
ports:
  - "127.0.0.1:8080:8080"
```

With a second proxy in front, such as a CDN, the last address is that of the
CDN. Configure your own proxy to find the visitor's address and to pass on only
that.

## Caddy

Caddy gets the certificate by itself, sets the headers and lets live connections
through. This is the whole `Caddyfile`:

```text
diagrams.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

## nginx

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 443 ssl;
    server_name diagrams.example.com;

    ssl_certificate     /etc/ssl/diagrams.example.com/fullchain.pem;
    ssl_certificate_key /etc/ssl/diagrams.example.com/privkey.pem;

    client_max_body_size 64m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
    }
}
```

`client_max_body_size` matters: nginx refuses anything over 1 MB otherwise, so
a large diagram would not be saved. The `map` and the last three lines let
[live connections](#live-connections) through. `map` stands beside `server`, not
in it.

## Live connections

[Editing together](../working-together/live-editing.md) needs a WebSocket
connection from each open diagram, to `/api/diagrams/<id>/live`. In another
proxy, look for a setting named WebSocket or `Upgrade` and turn it on for this
server. The proxy must also pass on the `Host` header, or
`DBTABLESKETCH_PUBLIC_URL` must be set.

The server sends something on every connection about every 20 seconds, so the
usual limit of 60 seconds for a silent connection does not end it.

To see that it works, open a diagram on the server:

- If the proxy does not let the connection through, a message says "Live editing
  is not available. You see the changes of others after a reload." People can
  still edit and save.
- If it does, **File > Diagram settings** says "Changes are saved as you make
  them." under **Autosave**.

After a change of the proxy, reload the diagram: the editor tries again only
when a diagram is opened.

## Programs and agents

[Programs](../ai-and-programs/api-tokens.md) use the addresses below `/v1`, and
[AI agents](../ai-and-programs/connect-an-agent.md) use `/mcp`. Caddy and nginx
as above pass both on. In another proxy, two things matter:

- It must pass on the `Authorization` header, which has the token.
- If the proxy asks for a password or a sign-in of its own, leave out `/v1` and
  `/mcp`. A program cannot answer such a page, and a password of the proxy would
  need the same header as the token.

## If the proxy runs in Docker too

Put it in the same `compose.yaml`. It then reaches the server by the name of
its service, `dbtablesketch:8080` in place of `127.0.0.1:8080`, and the server
needs no `ports` at all.

## Pages in other sites

Only [embeds](../sharing/embeds.md), whose address starts with `/embed/`, may
be shown inside other sites. The server sends the headers for that. If your
proxy adds `X-Frame-Options` or `Content-Security-Policy` headers of its own,
leave them out for `/embed/`.

An embed of a [private diagram](../sharing/embeds.md#a-private-diagram) signs
people in through a small window, which then tells the embed about it. A
`Cross-Origin-Opener-Policy` header from your proxy can cut the two apart, so
leave it out for this server.
