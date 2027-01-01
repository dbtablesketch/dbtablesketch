---
title: Run it with Docker
searchTitle: Self-host with Docker
description: Start a DBTableSketch server from the Docker image, create the admin account, and keep it running with Compose.
---

The Docker image holds the whole server: the app, its API and a database. It
needs one port and one volume. To run it without Docker, take the
[single file](./binaries.md).

## Start it

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/dbtablesketch/dbtablesketch:latest
```

The tag `latest` is there from version 1.0.0 on. Before that release, write `beta`
in its place: see [Tags](#tags).

Open `http://localhost:8080`, or the address of the machine it runs on.

Accounts, diagrams and settings are in the `dbtablesketch-data` volume. You
can delete and replace the container; do not delete the volume.

## Create the admin account

The first time, every page leads to **Set up this server**. Enter your name,
your email and a password of 12 to 128 characters, and click **Create admin
account**. You are signed in, and this account is the server's admin.

Until then, anyone who can open the address can create that account. If other
people can reach the server before you do, start it with a setup token:

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data -e DBTABLESKETCH_SETUP_TOKEN=change-me ghcr.io/dbtablesketch/dbtablesketch:latest
```

Use a long random text in place of `change-me`. The setup page then asks for
it as **Setup token**. After the setup it is not needed any more.

## Use Compose

Save this as `compose.yaml`:

```yaml
name: dbtablesketch

services:
  dbtablesketch:
    image: ghcr.io/dbtablesketch/dbtablesketch:latest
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

Then start it in the same folder:

```sh
docker compose up -d
```

Any other [setting](./configuration.md) goes under `environment` too.

## Tags

| Tag | What you get |
| --- | --- |
| `latest` | The newest stable release, from version 1.0.0 on |
| `1` | The newest release whose version starts with `1.` |
| `1.0` | The newest release whose version starts with `1.0.` |
| A version, such as `1.0.0` or `0.1.0-beta.4` | That release, always |
| `beta` | The newest beta. It does not move to a stable release, so it can be older than `latest` |

The image runs on `amd64` and `arm64` machines. Docker picks the right one.

A new release does not change a container that is running. See
[Upgrade](./backup-and-upgrade.md#upgrade).

## Good to know

- **The server does not run as root.** It uses the user id `65532`. If you
  mount a folder of your own at `/data` in place of a volume, that user must
  be able to write to it.
- **There is no shell in the image.** `docker exec` can run only
  `dbtablesketch` itself, for example to
  [reset a password](./accounts-and-settings.md#a-forgotten-password).
- **The health check is built in.** `docker ps` shows `healthy` once the
  server answers. Other tools can ask `/api/health`, which needs no account
  and answers with status 200, or 503 when the database does not answer.
- **Logs** are in `docker logs dbtablesketch`.

## Next steps

- [HTTPS and a proxy](./https-and-proxy.md), before people use it over a
  network.
- [Accounts and settings](./accounts-and-settings.md), to let others in.
- [Email](./email.md), for invitations and forgotten passwords.
- [Backup](./backup-and-upgrade.md).
