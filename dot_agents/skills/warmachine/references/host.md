# How warmachine is built

Read this when changing the host itself (packages, proxy, DNS), rebuilding it,
or debugging something below the app level.

## Machine

- Debian 13 (trixie) amd64 VM on the user's Proxmox host. 4 vCPU, 4 GB RAM, 40 GB
  disk (`/dev/sda1` grown to fill the disk; 1 GB `/swapfile` instead of a swap
  partition). Hostname `warmachine`, IP 192.168.1.134.
- Installed from the Debian DVD. The `cdrom:` apt source is commented out; the
  apt mirrors are `ftp.fi.debian.org` and `security.debian.org`.
- The user takes Proxmox snapshots. Before risky host-level changes (repartitioning,
  major upgrades), suggest one. There's no Proxmox API access for agents (a
  snapshot-only API token was discussed, not created).

## Access

- `ssh warmachine` resolves through `~/.ssh/config` on the laptop: user `deploy`,
  key `~/.ssh/id_ed25519_agents` (agent-only, no passphrase), `IdentityAgent none`.
  This block must stay above the `Host *` block that points at the 1Password agent.
- On the server, the agent key is limited to `from="192.168.1.0/24"`. The user's
  own "1P SSH key" (RSA, served by 1Password) is also authorized, without a
  source limit.
- SSH is key-only (`/etc/ssh/sshd_config.d/10-keys-only.conf`), and root login is off.
- `deploy` is in the `sudo` and `docker` groups (`/etc/sudoers.d/deploy`: NOPASSWD).
- 1Password (Private vault): "Warmachine - deploy" and "Warmachine - root" hold
  console passwords, for the Proxmox console only. Routine work never needs them.

## Software

| What | How it got there |
|---|---|
| Docker CE, buildx and the compose plugin | Docker's apt repo (`/etc/apt/sources.list.d/docker.sources`). `/etc/docker/daemon.json` caps json-file logs at 10m × 3. |
| mise | mise's apt repo (`/etc/apt/sources.list.d/mise.list`) |
| sqlite-tools 3.54.1 (`sqlite3`, `sqlite3_rsync`, `sqldiff`) | mise `http:` backend, in `~deploy/.config/mise/config.toml` |
| sudo, rsync, curl, jq, unzip, gnupg | Debian apt |

mise shims (`~/.local/share/mise/shims`) are put on PATH at the **top** of
`~deploy/.bashrc`, above Debian's interactive-only guard. Then non-interactive
commands like `ssh warmachine sqlite3_rsync …` find them. sqlite3_rsync starts
its remote half exactly that way.

New tools go into `~/.config/mise/config.toml` (then `mise install`). If mise's
registry lacks a tool, use the `http:` backend with upstream release archives and
a pinned `sha256:` checksum. The user prefers this over backports or hand-placed
binaries.

## Caddy

- Source: `~/projects/lan-deploy/server/caddy/` (`compose.yaml`, `Caddyfile`,
  `sites/_host.caddy`). It's deployed to `/srv/caddy` by copying files, never with
  `rsync --delete` (the apps' route files live there too).
- `caddy:2` image, container `caddy`, ports 80/443. Docker network `caddy`
  (containers that Caddy proxies to join it as an external network).
  `host.docker.internal` maps to the host gateway, for native services.
- `LAN_DOMAIN` comes from `/srv/caddy/.env` (server only, mode 600), which
  `compose.yaml` passes into the container. Caddy expands `{$LAN_DOMAIN}` in site
  files when it loads the config. The repo never contains the value.
- Mounts: `/srv/caddy` → `/etc/caddy` (read-only, as a directory, so replacing a
  file shows up inside the container), and `/srv/sites` → `/srv/sites` (read-only,
  static sites).
- The Caddyfile has `auto_https off` and imports `sites/*.caddy`.
  `_host.caddy` serves the bare host names plus a `:80` catch-all that returns
  404 "no app is deployed at {host}". Without the catch-all, Caddy answers
  unknown hosts with an empty 200, which hides typos.
- Apply changes: validate, then reload (the command is in SKILL.md). No container
  restart is needed for route changes. A change to `compose.yaml` needs
  `docker compose up -d` in `/srv/caddy`.

## DNS

`LAN_DOMAIN` (private; its value is in `~/.config/warmachine/env`) is a
subdomain in the user's Route53 zone. Two records point at the VM:
- `$LAN_DOMAIN` A 192.168.1.134
- `*.$LAN_DOMAIN` A 192.168.1.134

The parent zone has its own wildcard pointing at the public IP. That's why both
records are needed: once the `$LAN_DOMAIN` name exists, the parent wildcard no
longer covers names under it.

The laptop has no AWS credentials (`aws login` would be needed). The home
router caches DNS answers. A name that was looked up before a record changed can
keep returning the old answer for a while. When testing, use
`curl --resolve <host>:80:192.168.1.134` to bypass DNS.

## HTTPS (not set up)

The plan if wanted: build Caddy with the `caddy-dns/route53` plugin. Get a DNS-01
wildcard certificate for `*.$LAN_DOMAIN`, using an IAM user that
can only change TXT records in that zone, with its keys in 1Password. Then drop
`auto_https off` and the `http://` prefixes. Before adding any auth in Caddy,
bind native services to the Docker bridge address instead of `:<port>`, because
right now they're reachable directly on the LAN, bypassing Caddy.

## Not set up yet

- NAS mount (Unraid NFS) for backups and bulk data. Backups currently go to
  `/srv/backups/<app>` on the VM disk.
- Portainer: the user has a Portainer instance elsewhere, and warmachine could be
  added to it as an environment (containers only; native services won't show).
