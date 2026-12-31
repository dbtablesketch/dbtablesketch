---
title: Backup and upgrade
description: Back up and restore a DBTableSketch server on SQLite or PostgreSQL, and move to a new version.
---

Everything a server keeps is in its database, except one file: `secret.key` in
the data folder, the [key](./email.md#the-secret-key) to the passwords it stores
for other services. Back up both, and keep your [settings](./configuration.md)
with them. A copy of the data folder, as below for SQLite, has both.

A backup holds every diagram and the accounts of everyone, so store it as
carefully as the server itself.

## SQLite in Docker

The database can be spread over several files while the server runs. Stop the
server first, so that the copy is complete:

```sh
docker stop dbtablesketch
docker run --rm -v dbtablesketch-data:/data -v "$PWD":/backup alpine tar -czf /backup/dbtablesketch-backup.tar.gz -C /data .
docker start dbtablesketch
```

This writes `dbtablesketch-backup.tar.gz` into the current folder. With
Compose, use `docker compose stop` and `docker compose start`.

### Restore it

This **replaces everything on the server** with the backup:

```sh
docker stop dbtablesketch
docker run --rm -v dbtablesketch-data:/data -v "$PWD":/backup alpine sh -c "rm -rf /data/* && tar -xzf /backup/dbtablesketch-backup.tar.gz -C /data"
docker start dbtablesketch
```

On a new machine, run only the second command, then
[start the server](./docker.md#start-it) with the same volume.

## SQLite without Docker

Stop the server, copy the whole `data` folder, and start it again. To restore,
stop the server and put the copy in place of the folder.

## PostgreSQL

The database is not in the data folder here, so copy `secret.key` from that
folder once, or set `DBTABLESKETCH_SECRET_KEY` yourself and keep it.

PostgreSQL can be backed up while the server runs. With the
[Compose file](./database.md#with-compose) of the database page:

```sh
docker compose exec -T database pg_dump -U dbtablesketch -d dbtablesketch -Fc > dbtablesketch.dump
```

### Restore it

This **replaces everything on the server** with the backup:

```sh
docker compose stop dbtablesketch
docker compose exec -T database dropdb -U dbtablesketch --maintenance-db=postgres dbtablesketch
docker compose exec -T database createdb -U dbtablesketch --maintenance-db=postgres dbtablesketch
docker compose exec -T database pg_restore -U dbtablesketch -d dbtablesketch < dbtablesketch.dump
docker compose start dbtablesketch
```

Without Docker, use the same `pg_dump`, `dropdb`, `createdb` and `pg_restore`
commands with the address of your database server.

## Upgrade

1. Read the
   [release notes](https://github.com/shibbirweb/dbtablesketch/releases).
2. Make a backup.
3. Replace the server:

   With Compose:

   ```sh
   docker compose pull
   docker compose up -d
   ```

   With `docker run`, get the new image, remove the container, and start it
   with the command you used the first time:

   ```sh
   docker pull ghcr.io/shibbirweb/dbtablesketch:beta
   docker rm -f dbtablesketch
   docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:beta
   ```

   A server that runs from a file [moves to Docker](#from-a-file-to-docker).

The server updates its database when it starts. People stay signed in, and
changes that somebody had not saved yet are still in their browser.

An admin can have the server
[look for new versions](./accounts-and-settings.md#updates).

### From a file to Docker

The betas up to 0.1.0-beta.3 could also be downloaded as a single file. Newer ones
come with Docker alone. To go on with the same accounts and diagrams:

1. Stop the server and make a backup.
2. The volume has to be new, since the copy writes over what is in it. List the
   volumes you have:

   ```sh
   docker volume ls
   ```

   If `dbtablesketch-data` is there, for example because you tried Docker before,
   use another name in the next two steps, such as `dbtablesketch-moved`.
3. In the folder that has the `data` folder, copy its content into the volume:

   ```sh
   docker run --rm -v dbtablesketch-data:/data -v "$PWD/data":/old alpine sh -c "cp -a /old/. /data/ && chown -R 65532:65532 /data"
   ```

4. [Start the server](./docker.md#start-it) with the same volume name in
   `-v dbtablesketch-data:/data`, and give it the [settings](./configuration.md)
   you had. With Compose, the name is in the last line of `compose.yaml`.

If the server uses PostgreSQL, the diagrams stay there, and this copies the secret
key. Set `DBTABLESKETCH_DATABASE_URL` again.

### Going back

An older version does not start on a database that a newer one has updated. It
says so and changes nothing. To go back you need the backup from before the
upgrade. It works with the version it was made with, and with every newer one.

1. Put the old version in place of the new one, by its number instead of `beta`.
   In these examples it is `0.1.0-beta.3`.

   With Compose, change the `image` line in `compose.yaml` to
   `ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.3`, then:

   ```sh
   docker compose up -d
   ```

   With `docker run`:

   ```sh
   docker rm -f dbtablesketch
   docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:0.1.0-beta.3
   ```

   If the old version ran from a file, stop the container and start that file
   again in the folder that has `data`. With SQLite you are done: that folder is
   still as it was when you copied it.
2. The old version now stops as soon as it starts, because the database is still
   the new one. Restore the backup, for [SQLite](#sqlite-in-docker) or for
   [PostgreSQL](#postgresql). The last command there starts the old version.

Keep this order. If you restore the backup first, the new version starts on it
and updates it again.
