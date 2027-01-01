# DBTableSketch

Design databases as ER diagrams, by drawing on a canvas or by writing DBML. This image is the whole server for you and your team: the app, its API and a database, in one container. Free and open source, every feature included.

## Start it

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data shibbirweb/dbtablesketch:beta
```

Open `http://localhost:8080` and create the admin account. Accounts, diagrams and settings are in the `dbtablesketch-data` volume: you can replace the container, but keep the volume.

## Tags

| Tag | What it is |
| --- | --- |
| `beta` | The newest beta |
| `X.Y.Z-beta.N` | One beta |
| `latest` | The newest stable release, from 1.0.0 on |
| `X`, `X.Y`, `X.Y.Z` | One stable version or its newest patch, from 1.0.0 on |

Each tag is for `linux/amd64` and `linux/arm64`. The same images are at `ghcr.io/shibbirweb/dbtablesketch`.

## More

- Website and the app in your browser: https://dbtablesketch.com
- Docs for your own server: https://dbtablesketch.com/docs/self-hosting/docker/
- Source, questions and bug reports: https://github.com/shibbirweb/dbtablesketch

License: Apache-2.0
