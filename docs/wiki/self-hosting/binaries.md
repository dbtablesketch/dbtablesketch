---
title: Run it without Docker
searchTitle: Self-host without Docker
description: Download the server as a single file for Linux, macOS or Windows, check it, start it, and open it on a Mac.
---

The server is also a single file, with the app inside. There is nothing else to
install.

Version 1.0.0 and every stable release after it have these files. Betas come as the
[Docker image](./docker.md) alone.

## Download

**Self-host** on this site's home page opens the Download page, which has the files of
the newest release. They are also on the
[releases page](https://github.com/dbtablesketch/dbtablesketch/releases), under **Assets**.
Take the one for your system, and `SHA256SUMS`:

| System | The file name ends in |
| --- | --- |
| Linux, Intel and AMD | `x86_64-unknown-linux-musl.tar.gz` |
| Linux, ARM | `aarch64-unknown-linux-musl.tar.gz` |
| macOS, Apple silicon | `aarch64-apple-darwin.tar.gz` |
| macOS, Intel | `x86_64-apple-darwin.tar.gz` |
| Windows, Intel and AMD | `x86_64-pc-windows-msvc.zip` |

The Linux files run on any distribution. In the commands below, write the version you
downloaded in place of `1.0.0`.

## Check the download

In the folder with both files, on Linux:

```sh
sha256sum -c SHA256SUMS --ignore-missing
```

On macOS:

```sh
shasum -a 256 -c SHA256SUMS --ignore-missing
```

Both print `OK` beside the file. On Windows, in PowerShell, compare what this prints
with the file's line in `SHA256SUMS`. Capital and small letters do not matter:

```powershell
(Get-FileHash .\dbtablesketch-1.0.0-x86_64-pc-windows-msvc.zip).Hash
```

To check that this project built the file on GitHub, use the
[GitHub CLI](https://cli.github.com/):

```sh
gh attestation verify dbtablesketch-1.0.0-x86_64-unknown-linux-musl.tar.gz --repo dbtablesketch/dbtablesketch
```

## Start it

On Linux, and on macOS with the name of your file:

```sh
tar -xzf dbtablesketch-1.0.0-x86_64-unknown-linux-musl.tar.gz
./dbtablesketch
```

On Windows:

```powershell
tar -xf dbtablesketch-1.0.0-x86_64-pc-windows-msvc.zip
.\dbtablesketch.exe
```

Open `http://localhost:8080` and
[create the admin account](./docker.md#create-the-admin-account).

- **Only this computer can open it at first.** To let others in, put a
  [proxy](./https-and-proxy.md) in front of it, or start it with `--host 0.0.0.0`.
- **Its data is in a folder named `data`**, made where you start it. Start it from
  the same folder each time, or name one with `--data-dir`.
- **It runs until you stop it** with Ctrl+C. It finishes what it is doing first. To
  have it start with the machine, use your system's service manager.

`./dbtablesketch --help` lists every setting, and `./dbtablesketch --version` says
which version you have. [Configuration](./configuration.md) explains the settings.

### If macOS does not open it

The file is not signed with an Apple certificate, so macOS stops one that you
downloaded with a browser. It says **"dbtablesketch" Not Opened**. If you
[checked the download](#check-the-download), you can allow it:

1. Click **Done**, not **Move to Trash**.
2. Open **System Settings > Privacy & Security** and scroll down to **Security**.
3. Click **Open Anyway**, and enter your password. The button is there for about an
   hour after you tried to open the file.
4. Start the file again. macOS remembers your answer for this file.

A new version is a new file, so macOS asks again after an upgrade.

## Next steps

- [HTTPS and a proxy](./https-and-proxy.md), before people use it over a network.
- [Accounts and settings](./accounts-and-settings.md), to let others in.
- [Backup and upgrade](./backup-and-upgrade.md#sqlite-without-docker).
