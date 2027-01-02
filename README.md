<p align="center">
  <a href="https://dbtablesketch.com/app/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.webp">
      <img alt="DBTableSketch: a database diagram of an online shop on the canvas, and beside it the list of its tables with the columns of one open for editing" src=".github/assets/banner-light.webp" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://dbtablesketch.com/app/"><b>Open the app</b></a> ·
  <a href="https://dbtablesketch.com/docs/">Documentation</a> ·
  <a href="https://dbtablesketch.com/docs/self-hosting/docker/">Self-Hosted</a> ·
  <a href="https://dbtablesketch.com/changelog/">Changelog</a> ·
  <a href="https://github.com/dbtablesketch/dbtablesketch/discussions">Discussions</a>
</p>

<p align="center">
  <a href="https://github.com/dbtablesketch/dbtablesketch/releases">
    <img alt="Newest release" src="https://img.shields.io/github/v/release/dbtablesketch/dbtablesketch?include_prereleases&sort=semver&label=release"></a>
  <a href="https://github.com/dbtablesketch/dbtablesketch/actions/workflows/ci.yml">
    <img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/dbtablesketch/dbtablesketch/ci.yml?branch=develop&label=ci"></a>
  <a href="https://dbtablesketch.com">
    <img alt="Whether the website is up" src="https://img.shields.io/website?url=https%3A%2F%2Fdbtablesketch.com&label=website"></a>
  <a href="https://github.com/dbtablesketch/dbtablesketch/commits/develop">
    <img alt="Last commit" src="https://img.shields.io/github/last-commit/dbtablesketch/dbtablesketch/develop"></a>
  <a href="LICENSE">
    <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
</p>

<p align="center">
  <a href="https://dbtablesketch.com/docs/editor/databases/">
    <img alt="Databases: PostgreSQL, MySQL, MariaDB, SQL Server and SQLite" src="https://img.shields.io/badge/databases-PostgreSQL%20%7C%20MySQL%20%7C%20MariaDB%20%7C%20SQL%20Server%20%7C%20SQLite-336791.svg"></a>
  <a href="https://hub.docker.com/r/shibbirweb/dbtablesketch">
    <img alt="Newest version on Docker Hub" src="https://img.shields.io/docker/v/shibbirweb/dbtablesketch?sort=semver&label=docker%20hub&logo=docker&logoColor=white"></a>
  <a href="https://dbtablesketch.com/docs/self-hosting/docker/">
    <img alt="Docker image for amd64 and arm64" src="https://img.shields.io/badge/docker-amd64%20%7C%20arm64-2496ED.svg?logo=docker&logoColor=white"></a>
</p>

<p align="center">
  <a href="Cargo.toml">
    <img alt="Written in Rust" src="https://img.shields.io/badge/Rust-000000.svg?logo=rust&logoColor=white"></a>
  <a href="apps/web">
    <img alt="App made with Svelte 5" src="https://img.shields.io/badge/Svelte%205-FF3E00.svg?logo=svelte&logoColor=white"></a>
  <a href="package.json">
    <img alt="Tools run with Bun" src="https://img.shields.io/badge/Bun-14151A.svg?logo=bun&logoColor=white"></a>
  <a href="https://github.com/dbtablesketch/dbtablesketch/issues/new/choose">
    <img alt="Issues and ideas are welcome" src="https://img.shields.io/badge/issues%20and%20ideas-welcome-brightgreen.svg"></a>
</p>

**DBTableSketch is a free, open source ER diagram (ERD) tool and database schema designer.** Turn SQL into a diagram, draw your tables on a canvas, or write them as [DBML](https://dbtablesketch.com/docs/editor/code-mode/). Canvas and code follow each other. Use it [online in your browser](https://dbtablesketch.com/app/) without an account, or run it on your own server and work on a diagram together.

## Features

- 🆓 **Free, with every feature**: no plans, no paid tiers and no limit on diagrams.
- 🗄️ **Five databases**: MySQL, MariaDB, PostgreSQL, SQL Server and SQLite, each with its own types.
- 🎨 **A canvas for schemas**: tables, relationships, groups, sticky notes and a minimap, in light and dark mode.
- ⌨️ **Code beside the canvas**: edit the same diagram as DBML, and see each change on the other side.
- 📥 **Import what you have**: SQL, DBML, a Rails `schema.rb`, or a file from GitHub.
- 📤 **Export what you need**: SQL, DBML, migrations for Laravel and AdonisJS, PNG, SVG, WebP, JPG and PDF.
- 🧩 **Templates to start from**: an online shop, a blog, a project tracker, a booking site and a school, each a complete diagram.
- 🩺 **Issues with fixes**: a missing primary key, a foreign key without an index and more, found while you draw.
- 🕘 **Versions**: tag a diagram, compare two versions and restore one.
- 📖 **Docs from the diagram**: a page for each table that you can search, or a data dictionary as PDF.
- 🎤 **Made for presenting**: show the canvas alone, and draw on it with a pen, arrows and a laser pointer.
- 🤖 **Works with any AI chat**: copy the schema and your question, paste the answer, and look at the changes before you apply them.
- 🔒 **Private by default**: in the browser app, a diagram stays on your computer.
- 📴 **Works without a network**: once you have visited the browser app, it opens offline too, and you can install it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/code-dark.webp">
  <img alt="The same diagram as DBML code on the left and on the canvas on the right" src=".github/assets/code-light.webp" width="100%">
</picture>

## Self-Hosted

Run DBTableSketch on your own server, for yourself or for your team. It has everything above, and also:

- 🤝 **Live editing**: see the pointers and changes of others as they work, on the canvas and in the code.
- 💬 **Discussions**: talk about a table, a group or a note right where it is, or pin a thread to any spot of the canvas.
- 👥 **Teams and access**: folders, groups, guests, and view, comment or edit for each diagram.
- 🔗 **Public links and embeds**: show a diagram to anybody, or put it into another page.
- ✨ **An assistant**: ask an AI about the open diagram, with the provider of the admin or a key of your own, and look at its changes before you apply them.
- 🔌 **An API and MCP**: programs and AI agents read your diagrams, make new ones and propose changes, which a person applies.
- 🔑 **Single sign-on** with OpenID Connect, and an **audit log** for the admin.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/live-editing-dark.webp">
  <img alt="Two people edit one diagram at the same time, each with a pointer and a selection in their own color" src=".github/assets/live-editing-light.webp" width="100%">
</picture>

## Quick start

**In the browser:** open [the app](https://dbtablesketch.com/app/). There is nothing to install. New here? The guided tour shows the editor on an example.

**On your own server**, with Docker:

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/dbtablesketch/dbtablesketch:latest
```

The tag `latest` is there from version 1.0.0 on. Before that release, write `beta` in its place. Version 1.0.0 also brings [a single file](https://dbtablesketch.com/docs/self-hosting/binaries/) for Linux, macOS and Windows, to run it without Docker.

Then open `http://localhost:8080` and create the admin account. Until you do, anybody who can open the address can create it: [Run it with Docker](https://dbtablesketch.com/docs/self-hosting/docker/) shows how to protect it with a setup token, and has a Compose file.

## Documentation

- [Getting started](https://dbtablesketch.com/docs/getting-started/): a first diagram, by hand or from SQL
- [Import](https://dbtablesketch.com/docs/editor/import/) and [export](https://dbtablesketch.com/docs/editor/export/)
- [Code mode](https://dbtablesketch.com/docs/editor/code-mode/) and the [DBML reference](https://dbtablesketch.com/docs/reference/dbml/)
- [Keyboard shortcuts](https://dbtablesketch.com/docs/editor/keyboard-shortcuts/)
- AI and programs: [any AI chat](https://dbtablesketch.com/docs/ai-and-programs/your-own-ai/), [the assistant](https://dbtablesketch.com/docs/ai-and-programs/assistant/), [the API](https://dbtablesketch.com/docs/ai-and-programs/api-tokens/) and [MCP](https://dbtablesketch.com/docs/ai-and-programs/connect-an-agent/)
- Your own server: [configuration](https://dbtablesketch.com/docs/self-hosting/configuration/), [HTTPS](https://dbtablesketch.com/docs/self-hosting/https-and-proxy/), [backup and upgrade](https://dbtablesketch.com/docs/self-hosting/backup-and-upgrade/)

## Contributing

You help most by telling us what is wrong and what is missing:

- **A bug:** [report it](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose), with the steps to see it.
- **A feature you miss:** [request it](https://github.com/dbtablesketch/dbtablesketch/issues/new/choose), and say what you want to do with it.
- **A security problem:** report it privately, as the [security policy](.github/SECURITY.md) says.
- **A question or an idea:** start a [discussion](https://github.com/dbtablesketch/dbtablesketch/discussions).

The [contributing guide](.github/CONTRIBUTING.md) says what a good report has, and how to build the project yourself.

DBTableSketch is built with Rust, which also runs in the browser as WebAssembly, and with Svelte. The website uses Next.js, and Bun runs all scripts.

## Sponsors

DBTableSketch is free, with every feature, and sponsors help to keep it going. Sponsors are named here and on the website, with a logo and a link if they like. Nobody is here yet: [be the first](https://dbtablesketch.com/sponsor/).

## License

[Apache License 2.0](LICENSE). You can use, change and share DBTableSketch freely, at work and in products of your own too. When you share it or something made from it, keep the [NOTICE](NOTICE), which credits this repository, and say in the files you changed that you changed them. The releases up to `0.1.0-beta.3` are under the AGPL-3.0.
