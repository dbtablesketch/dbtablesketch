---
title: Configuration
searchTitle: Every setting of a self-hosted server
description: Every setting of a DBTableSketch server, with its default and three ways to set it.
---

A server needs no configuration to start. These settings are read once, when
it starts, so restart it after a change.

Who can sign up, the playground and the update check are not here. An admin
sets those [in the app](./accounts-and-settings.md#instance-settings). [Email](./email.md),
[single sign-on](./single-sign-on.md) and the [assistant](./assistant.md) can be set
in both places, and what is set here wins.

## Three ways to set a value

| Way | Example |
| --- | --- |
| An environment variable | `DBTABLESKETCH_PORT=9000` |
| An option on the command line | `--port 9000` |
| A settings file | `port = 9000` |

The option is the variable's name without `DBTABLESKETCH_`, in small letters
and with `-` for `_`: `DBTABLESKETCH_DATA_DIR` is `--data-dir`. In the file it
keeps the `_`: `data_dir`.

If a value is set in more than one place, the command line wins, then the
environment variable, then the file.

## Every setting

| Variable | Default | What it sets |
| --- | --- | --- |
| `DBTABLESKETCH_HOST` | `127.0.0.1` | The IP address to listen on. `127.0.0.1` is this computer only, and `0.0.0.0` is every network. The Docker image sets `0.0.0.0` |
| `DBTABLESKETCH_PORT` | `8080` | The port to listen on |
| `DBTABLESKETCH_PUBLIC_URL` | Not set | The address people open, such as `https://diagrams.example.com`. See [HTTPS and a proxy](./https-and-proxy.md) |
| `DBTABLESKETCH_SOURCE_URL` | Not set | Where the source code of a changed copy is. See [If you change the code](#if-you-change-the-code) |
| `DBTABLESKETCH_SETUP_TOKEN` | Not set | A secret that the [first setup](./docker.md#create-the-admin-account) asks for |
| `DBTABLESKETCH_TRUST_PROXY` | `false` | `true` only behind a proxy. See [Trust the proxy](./https-and-proxy.md#trust-the-proxy) |
| `DBTABLESKETCH_DATA_DIR` | `data` | The folder for the server's data, made if it is missing. The Docker image sets `/data` |
| `DBTABLESKETCH_DATABASE_URL` | Not set | The database. Without it, a SQLite file in the data folder. See [Database](./database.md) |
| `DBTABLESKETCH_DATABASE_CONNECT_SECONDS` | `30` | How long to wait for PostgreSQL when the server starts, in seconds |
| `DBTABLESKETCH_MAX_DIAGRAM_BYTES` | `67108864` | The largest diagram the server saves, in bytes. The default is 64 MiB |
| `DBTABLESKETCH_SECRET_KEY` | Not set | The key that encrypts the passwords the server stores for other services: 64 hexadecimal characters. Without it, the server makes `secret.key` in the data folder. Keep it: with another key those passwords must be entered again. See [The secret key](./email.md#the-secret-key) |
| `DBTABLESKETCH_SMTP_HOST` | Not set | The mail server's host, without a port. It turns [email](./email.md) on, which also needs `DBTABLESKETCH_PUBLIC_URL` |
| `DBTABLESKETCH_SMTP_PORT` | Not set | The mail server's port. Without it, 587 for `starttls`, 465 for `tls` and 25 for `none` |
| `DBTABLESKETCH_SMTP_SECURITY` | Not set | How the connection to the mail server is protected: `starttls`, `tls` or `none`. Without it, `starttls` |
| `DBTABLESKETCH_SMTP_USERNAME` | Not set | The username at the mail server. It needs `starttls` or `tls` |
| `DBTABLESKETCH_SMTP_PASSWORD` | Not set | The password at the mail server |
| `DBTABLESKETCH_SMTP_SENDER_ADDRESS` | Not set | The address mails come from. Email needs it |
| `DBTABLESKETCH_SMTP_SENDER_NAME` | Not set | The name mails come from |
| `DBTABLESKETCH_SSO_ISSUER` | Not set | The issuer of the OpenID Connect provider people sign in at, such as `https://id.example.com/realms/shop`. It turns [single sign-on](./single-sign-on.md) on, which also needs `DBTABLESKETCH_PUBLIC_URL` |
| `DBTABLESKETCH_SSO_CLIENT_ID` | Not set | The client id the provider gave this server |
| `DBTABLESKETCH_SSO_CLIENT_SECRET` | Not set | The client secret of that client. With it, the issuer and the client id are read from here only |
| `DBTABLESKETCH_SSO_BUTTON_NAME` | Not set | The provider's name on the sign-in page, after Continue with. Without it, `single sign-on` |
| `DBTABLESKETCH_SSO_CREATES_ACCOUNTS` | Not set | `true` makes an account for somebody who signs in at the provider and has none. Without it, `false` |
| `DBTABLESKETCH_SSO_REQUIRED_CLAIM` | Not set | A claim everybody needs to sign in at the provider, with the value below |
| `DBTABLESKETCH_SSO_REQUIRED_CLAIM_VALUE` | Not set | The value the required claim must have |
| `DBTABLESKETCH_SSO_GROUPS_CLAIM` | Not set | The claim whose values teams can take their members from |
| `DBTABLESKETCH_SSO_SESSION_HOURS` | Not set | How many hours somebody stays signed in after signing in at the provider, 1 to 720. Without it, 24 |
| `DBTABLESKETCH_SSO_PASSWORD_SIGN_IN` | Not set | `false` lets only the server's admins sign in with a password. Without it, `true` |
| `DBTABLESKETCH_ASSISTANT_KIND` | Not set | The kind of provider of the [assistant](./assistant.md): `openai_compatible` or `anthropic`. Without it, `openai_compatible` |
| `DBTABLESKETCH_ASSISTANT_ADDRESS` | Not set | The address of the provider, such as `https://api.example.com/v1`. It turns the assistant on, which also needs a model |
| `DBTABLESKETCH_ASSISTANT_MODEL` | Not set | The model the provider is asked for |
| `DBTABLESKETCH_ASSISTANT_KEY` | Not set | The key of the provider. With it, the kind and the address are read from here only |
| `DBTABLESKETCH_ASSISTANT_MAX_ANSWER_TOKENS` | Not set | The longest answer in tokens, 1000 to 128000. Without it, 16000 |
| `DBTABLESKETCH_ASSISTANT_REASONING_EFFORT` | Not set | The reasoning effort an `openai_compatible` provider is asked for, such as `low`. Without it, none is sent |
| `DBTABLESKETCH_ASSISTANT_MESSAGES_PER_DAY` | Not set | How many messages each person can send in a day, 1 to 10000. Without it, there is no limit |
| `DBTABLESKETCH_ASSISTANT_OWN_KEYS_ALLOWED` | Not set | Whether people can use an AI key of their own: `true` or `false`. Without it, they can |
| `DBTABLESKETCH_ASSISTANT_OWN_KEY_ADDRESSES` | Not set | The addresses people can choose for a key of their own, beside OpenAI and Anthropic. Each is a name, a kind and an address with a vertical bar between them, and a `;` stands between two |
| `DBTABLESKETCH_LOG_FORMAT` | `text` | `text`, or `json` for one JSON object per line |
| `DBTABLESKETCH_LOG_LEVEL` | `info` | How much is logged: `error`, `warn`, `info`, `debug` or `trace`, from least to most |
| `DBTABLESKETCH_CONFIG` | Not set | The path of a settings file |

A wrong value stops the server before it starts, with a message that names the
setting.

## The settings file

The file is TOML. Leave out what you do not want to change:

```toml
public_url = "https://diagrams.example.com"
trust_proxy = true
log_format = "json"
```

Mount the file into the container, and add `--config` with its path after the
image's name:

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data -v "$PWD/settings.toml":/settings.toml:ro ghcr.io/dbtablesketch/dbtablesketch:latest --config /settings.toml
```

Without Docker, use `./dbtablesketch --config settings.toml`.

In Docker, the user the server runs as, number 65532, must be able to read the file. The
image sets the host, the port and the data folder as environment variables, so those three lines of a file have no effect there. To use another
port, change the first number of `-p 8080:8080`.

A name that is not a setting stops the server too, so a typing mistake does
not go unnoticed. The
[example file](https://github.com/dbtablesketch/dbtablesketch/blob/develop/crates/dbtablesketch-server/config.example.toml)
has every setting.

## Larger diagrams

64 MiB is far more than a diagram with thousands of tables needs. If someone
does reach it, the editor says that the diagram is larger than the server
takes and keeps their changes. Raise `DBTABLESKETCH_MAX_DIAGRAM_BYTES`, and
the limit of your [proxy](./https-and-proxy.md) if it has one.

## If you change the code

DBTableSketch is under the [Apache License 2.0](../../../LICENSE). When you share
a changed copy, the license asks you to say in the files you changed that you
changed them, and to keep the [NOTICE](../../../NOTICE), which credits the
original project. The setup page, the sign-in page, the list of diagrams and **Help > About** have a
link **Star on GitHub**, which opens the source of the exact version you run.
If you publish your changes, set `DBTABLESKETCH_SOURCE_URL` to where they are: the link then says
**Source code** and leads there.
