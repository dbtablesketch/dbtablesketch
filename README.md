<p align="center">
  <a href="https://shibbir.me/dbtablesketch/app/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.webp">
      <img alt="DBTableSketch: a database diagram of an online shop on the canvas, and beside it the list of its tables with the columns of one open for editing" src=".github/assets/banner-light.webp" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://shibbir.me/dbtablesketch/app/"><b>Open the app</b></a> ·
  <a href="https://shibbir.me/dbtablesketch/docs/">Documentation</a> ·
  <a href="https://shibbir.me/dbtablesketch/docs/self-hosting/docker/">Self-Hosted</a> ·
  <a href="https://shibbir.me/dbtablesketch/changelog/">Changelog</a> ·
  <a href="https://github.com/shibbirweb/dbtablesketch/discussions">Discussions</a>
</p>

<p align="center">
  <a href="LICENSE">
    <img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <a href="https://github.com/shibbirweb/dbtablesketch/releases">
    <img alt="Newest release" src="https://img.shields.io/github/v/release/shibbirweb/dbtablesketch?include_prereleases&label=release"></a>
  <a href="https://github.com/shibbirweb/dbtablesketch/actions/workflows/ci.yml">
    <img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/shibbirweb/dbtablesketch/ci.yml?branch=develop&label=ci"></a>
  <a href="https://github.com/shibbirweb/dbtablesketch/issues/new/choose">
    <img alt="Issues and ideas are welcome" src="https://img.shields.io/badge/issues%20and%20ideas-welcome-brightgreen.svg"></a>
</p>

DBTableSketch is an open source tool for database diagrams (ER diagrams). Draw your tables on a canvas or write them as [DBML](https://shibbir.me/dbtablesketch/docs/editor/code-mode/), and each side follows the other. Use it [in your browser](https://shibbir.me/dbtablesketch/app/) without an account, or run it on your own server and work on a diagram together.

## Features

- 🆓 **Free, with every feature**: no plans, no paid tiers and no limit on diagrams.
- 🗄️ **Five databases**: MySQL, MariaDB, PostgreSQL, SQL Server and SQLite, each with its own types.
- 🎨 **A canvas for schemas**: tables, relationships, groups, sticky notes and a minimap, in light and dark mode.
- ⌨️ **Code beside the canvas**: edit the same diagram as DBML, and see each change on the other side.
- 📥 **Import what you have**: SQL, DBML, a Rails `schema.rb`, or a file from GitHub.
- 📤 **Export what you need**: SQL, DBML, migrations for Laravel and AdonisJS, PNG, SVG, WebP, JPG and PDF.
- 🩺 **Issues with fixes**: a missing primary key, a foreign key without an index and more, found while you draw.
- 🕘 **Versions**: tag a diagram, compare two versions and restore one.
- 📖 **Docs from the diagram**: a page for each table that you can search, or a data dictionary as PDF.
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

**In the browser:** open [the app](https://shibbir.me/dbtablesketch/app/). There is nothing to install.

**On your own server**, with Docker:

```sh
docker run -d --name dbtablesketch -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:latest
```

The tag `latest` is there from version 1.0.0 on. Before that release, write `beta` in its place. Without Docker, run [a single file](https://shibbir.me/dbtablesketch/docs/self-hosting/binaries/) for Linux, macOS or Windows.

Then open `http://localhost:8080` and create the admin account. Until you do, anybody who can open the address can create it: [Run it with Docker](https://shibbir.me/dbtablesketch/docs/self-hosting/docker/) shows how to protect it with a setup token, and has a Compose file.

## Documentation

- [Getting started](https://shibbir.me/dbtablesketch/docs/getting-started/): a first diagram, by hand or from SQL
- [Import](https://shibbir.me/dbtablesketch/docs/editor/import/) and [export](https://shibbir.me/dbtablesketch/docs/editor/export/)
- [Code mode](https://shibbir.me/dbtablesketch/docs/editor/code-mode/) and the [DBML reference](https://shibbir.me/dbtablesketch/docs/reference/dbml/)
- [Keyboard shortcuts](https://shibbir.me/dbtablesketch/docs/editor/keyboard-shortcuts/)
- AI and programs: [any AI chat](https://shibbir.me/dbtablesketch/docs/ai-and-programs/your-own-ai/), [the assistant](https://shibbir.me/dbtablesketch/docs/ai-and-programs/assistant/), [the API](https://shibbir.me/dbtablesketch/docs/ai-and-programs/api-tokens/) and [MCP](https://shibbir.me/dbtablesketch/docs/ai-and-programs/connect-an-agent/)
- Your own server: [configuration](https://shibbir.me/dbtablesketch/docs/self-hosting/configuration/), [HTTPS](https://shibbir.me/dbtablesketch/docs/self-hosting/https-and-proxy/), [backup and upgrade](https://shibbir.me/dbtablesketch/docs/self-hosting/backup-and-upgrade/)

## Contributing

You help most by telling us what is wrong and what is missing:

- **A bug:** [report it](https://github.com/shibbirweb/dbtablesketch/issues/new/choose), with the steps to see it.
- **A feature you miss:** [request it](https://github.com/shibbirweb/dbtablesketch/issues/new/choose), and say what you want to do with it.
- **A security problem:** report it privately, as the [security policy](.github/SECURITY.md) says.
- **A question or an idea:** start a [discussion](https://github.com/shibbirweb/dbtablesketch/discussions).

The [contributing guide](.github/CONTRIBUTING.md) says what a good report has, and how to build the project yourself.

DBTableSketch is built with Rust, which also runs in the browser as WebAssembly, and with Svelte. The website uses Next.js, and Bun runs all scripts.

## License

[Apache License 2.0](LICENSE). You can use, change and share DBTableSketch freely, at work and in products of your own too. When you share it or something made from it, keep the [NOTICE](NOTICE), which credits this repository, and say in the files you changed that you changed them. The releases up to `0.1.0-beta.3` are under the AGPL-3.0.
