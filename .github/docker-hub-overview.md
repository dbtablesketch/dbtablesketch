# DBTableSketch

**DBTableSketch is a free, open source ER diagram tool and database schema designer.** Draw tables on a canvas, write them as DBML, or turn SQL into a diagram. This image is the whole server for you and your team: the app, its API and a database, in one container.

## Quick reference

- **Website and docs**: [dbtablesketch.com](https://dbtablesketch.com), [Run it with Docker](https://dbtablesketch.com/docs/self-hosting/docker/)
- **Source code**: [github.com/dbtablesketch/dbtablesketch](https://github.com/dbtablesketch/dbtablesketch)
- **Questions**: [Discussions](https://github.com/dbtablesketch/dbtablesketch/discussions)
- **Bug reports**: [Issues](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose)
- **Processors**: `linux/amd64`, `linux/arm64`
- **Also at**: `ghcr.io/dbtablesketch/dbtablesketch`, the same image with the same tags

## Supported tags

| Tag | What you get |
| --- | --- |
| `latest` | The newest stable release |
| `X` and `X.Y` | The newest stable release whose version starts with it |
| `X.Y.Z` | That stable release, always |
| `beta` | The newest beta. It does not move to a stable release, so it can be older than `latest` |
| `X.Y.Z-beta.N` | That beta, always |

What changed in each release is in the [changelog](https://dbtablesketch.com/changelog/).

## What it does

- Diagrams for PostgreSQL, MySQL, MariaDB, SQL Server and SQLite
- Import from SQL, DBML and a Rails `schema.rb`; export to SQL, DBML, Laravel and AdonisJS migrations, images and PDF
- Teams, editing together live, discussions, versions and public links
- Accounts of your own or single sign-on, a REST API and an MCP server
- Every feature for everybody: no plans and no paid tiers

## How to use this image

### Start a server

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data shibbirweb/dbtablesketch:latest
```

Open `http://localhost:8080` and create the admin account.

Until that account exists, anyone who can open the address can create it. If other people can reach the server before you do, add `-e DBTABLESKETCH_SETUP_TOKEN=` with a long random text. The setup page then asks for it.

### With Docker Compose

Save this as `compose.yaml` and run `docker compose up -d` in the same folder:

```yaml
name: dbtablesketch

services:
  dbtablesketch:
    image: shibbirweb/dbtablesketch:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      DBTABLESKETCH_SETUP_TOKEN: change-me
    volumes:
      - dbtablesketch-data:/data

volumes:
  dbtablesketch-data:
    name: dbtablesketch-data
```

Write a long random text in place of `change-me`.

## Settings

The server needs none to start. These are the ones most servers set:

| Variable | What it sets |
| --- | --- |
| `DBTABLESKETCH_PUBLIC_URL` | The address people open, such as `https://diagrams.example.com` |
| `DBTABLESKETCH_SETUP_TOKEN` | A secret that the first setup asks for |
| `DBTABLESKETCH_TRUST_PROXY` | `true` only behind a proxy |
| `DBTABLESKETCH_DATABASE_URL` | A PostgreSQL database, version 15 or later, in place of the built-in SQLite file |
| `DBTABLESKETCH_SMTP_HOST` | The mail server, for invitations and forgotten passwords |

[Every setting](https://dbtablesketch.com/docs/self-hosting/configuration/) is in the docs, and so is [HTTPS behind a proxy](https://dbtablesketch.com/docs/self-hosting/https-and-proxy/), which you need before people use the server over a network.

## Your data

Accounts, diagrams and settings are in the volume at `/data`. You can delete and replace the container, but do not delete the volume. With PostgreSQL the diagrams are in your database, and the volume still has the key to stored passwords.

To upgrade, [make a backup](https://dbtablesketch.com/docs/self-hosting/backup-and-upgrade/) first. Then, with Compose:

```sh
docker compose pull
docker compose up -d
```

## Good to know

- The server does not run as root. It uses the user id `65532`, which must be able to write to a folder of your own that you mount at `/data`.
- There is no shell in the image.
- The health check is built in: `docker ps` shows `healthy` once the server answers.
- Logs are in `docker logs dbtablesketch`.

## License

[Apache-2.0](https://github.com/dbtablesketch/dbtablesketch/blob/develop/LICENSE)
