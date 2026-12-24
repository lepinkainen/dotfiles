---
name: warmachine
description: Deploy and run the user's ~/projects apps on warmachine, their LAN server (a Debian VM on Proxmox at 192.168.1.134, apps on subdomains of their private LAN domain). Development stays on the laptop and "production" runs on warmachine. Use this skill whenever the user wants to deploy, redeploy, host, ship or "put on the server" one of their projects; make something reachable on the LAN or on a warmachine subdomain; onboard a new project for hosting; check, restart or tail the logs of something running there; manage its API keys; or move SQLite data between laptop and server (pulling prod data down for development, seeding a new deployment, sqlite3_rsync). Also use it for questions like "is X running?", "why is shelfwatch down?" or "can you get runner2077 running somewhere I can open from my phone?", even if warmachine isn't named.
---

# warmachine: LAN hosting for ~/projects

warmachine is the user's always-on box for the web apps they build. The laptop is
**dev**, warmachine is **prod**. Each onboarded project carries its own deploy
files and a small set of Taskfile tasks. So most requests are "run the right
task, then check the result for real", and a few are "onboard a new project".

## The model to keep in mind

- **Code flows laptop → server** with `task lan:deploy`. A deploy never touches data.
- **Data lives on the server.** It flows server → laptop with `task db:pull` for
  development. `task db:push` only seeds a brand-new deployment, and it refuses
  once the server has data. After the first push, the server's database is the
  real one: the user captures things on their phone against it. Overwriting it
  loses their work. So never `FORCE=1` a push unless the user explicitly asks to
  replace production data, and only after they confirm.
- **The network is LAN-only and isolated from the internet.** The user chose
  plain HTTP and no authentication. Don't add auth layers or TLS unless asked.
  Do keep secrets out of output and repos anyway, because transcripts and git
  history travel further than the LAN.

## Quick facts

| | |
|---|---|
| Access | `ssh warmachine` (user `deploy`, agent-only key, passwordless sudo, in the `docker` group) |
| App URL | `http://<app>.$LAN_DOMAIN` (wildcard DNS → 192.168.1.134). `<app>.192-168-1-134.sslip.io` also works. The domain is private: read it from `~/.config/warmachine/env`. |
| Proxy | Caddy container at `/srv/caddy`. One route file per app in `/srv/caddy/sites/<app>.caddy`. |
| Layout | code `/srv/apps/<app>/`, data `/srv/data/<app>/`, backups `/srv/backups/<app>/`, static sites `/srv/sites/<app>/` |
| Ports | registry in `/srv/apps/ports.tsv` (read it before picking a port) |
| Tools | install with **mise** under `deploy`, never with apt backports (user preference). sqlite3_rsync 3.54.1 is on both ends. |
| Infra repo | `~/projects/lan-deploy` (Caddy config for the server) |

Details on how the host is set up are in `references/host.md`.

## Routine operations (project already onboarded)

A project is onboarded when it has `deploy/warmachine/` and `lan:*` tasks. Check
with `task --list | grep -E 'lan:|db:'` in the project directory. Every
onboarded project uses the same task names:

| Task | What it does |
|---|---|
| `task lan:deploy` | Build and install or update the app, then run `lan:check` |
| `task lan:check` | Fail unless the app answers through Caddy |
| `task lan:logs` | Follow the server log (interactive, so suggest the user runs it with `! task lan:logs`) |
| `task lan:secrets` | Copy API keys to the server and restart the app |
| `task db:pull` | Replace the laptop's data with the server's. The local dev server must be stopped. Keeps a `*.pre-pull.db`. |
| `task db:push` | Seed an empty server. Refuses if the server has data. |

After any deploy, look at the result yourself instead of trusting the task's exit
status alone. Check the service or container state and the last log lines, and
curl the URL. Logs: `ssh warmachine 'journalctl -u <app> -n 50 --no-pager'` for
native services, `ssh warmachine 'docker logs --tail 50 <app>'` for containers.

`lan:secrets` may read from 1Password (`op run`). The user has to approve the
1Password prompt, and an unattended call times out. If it does, ask the user to
run `! cd ~/projects/<app> && task lan:secrets` themselves.

## Onboarding a new project

Work through these in order. The templates in `assets/` are the starting point.
They encode fixes for problems already hit once, so adapt them rather than
writing from scratch.

1. **Read the project first.** Look at its AGENTS.md, CLAUDE.md, README, Taskfile and any
   Dockerfile or compose file. Find out the listen address and port setting, the
   data directory, the env vars it reads, any background or scheduled work, and
   which other apps it talks to. Don't guess these: a wrong data path silently
   creates an empty database on the server.

2. **Pick the deploy kind.** The rule is: Dockerfile → container, pure Go → native.
   Don't write a Dockerfile just for uniformity.

   | Kind | When | Templates |
   |---|---|---|
   | `service` | A long-running binary that cross-compiles cleanly (Go with `CGO_ENABLED=0`; modernc sqlite is fine) | `native.service`, `site-native.caddy`, `taskfile-native.yml` |
   | `compose` | The project already has a Dockerfile, or needs C libraries or a browser (Playwright, ONNX, cgo) | `compose.lan.yaml`, `site-container.caddy`, `taskfile-compose.yml` |
   | `job` | Scheduled one-shot work (`daily`, `backup`, `refresh`) | `job.service`, `job.timer` (added to a service or compose project, or standalone) |
   | `static` | A frontend build with no server (Vite or similar `dist/`) | `site-static.caddy`, `taskfile-static.yml` |

   Native binaries run as `deploy`, and containers run as uid 1000 (the same
   user). Then sqlite3_rsync over `ssh warmachine` can read and write the data
   with no permission juggling. Keep it that way.

3. **Name and port.** The subdomain is the project name; a short alias such as
   `movies` is fine. Native services and loopback-published containers take the
   next free port from `/srv/apps/ports.tsv`. Add the entry right away. Apps
   default to 8080, which would collide. Containers reached only through Caddy
   need no port at all.

4. **Write the files** into `<project>/deploy/warmachine/`, and add the tasks to
   its Taskfile (with `dotenv: ['.env']`, `LAN_HOST: warmachine` and
   `LAN_URL: <app>.{{.LAN_DOMAIN}}` in `vars`). Put `LAN_DOMAIN=…` from
   `~/.config/warmachine/env` into the project's `.env`, and check that `.env` is
   gitignored before writing it. If the project needs sqlite3_rsync, add the `http:sqlite-tools`
   block to its `mise.toml` (copy it from `references/data-sync.md`).

5. **Secrets.** Find where the project's keys live today: an `op.env` with
   `op://` references, `.envrc` or `.env`. Write a `lan:secrets` task that pipes
   them straight into a `chmod 600` file on the server and fails when a key comes
   back empty. Never echo the values. Show key names or lengths only. A failed
   1Password read must not write an empty env file. The pattern is in
   `assets/taskfile-native.yml`.

6. **Data.** If the project has local data the user cares about, seed it before or
   right after the first deploy. Seeding before is cleaner, because no app is
   writing yet. Use `db:push` for SQLite files and plain rsync for photo or
   archive directories. Read `references/data-sync.md` before writing the
   `db:push` and `db:pull` tasks.

7. **Connect it to the other apps** over direct host paths, not through Caddy:
   - containers reach native services at `host.docker.internal:<port>`
   - native services reach containers at a `127.0.0.1:<port>` publish

   Example: shelfwatch ↔ moviecatalog.

8. **Deploy, then verify:**
   - service or container state and the log
   - `lan:check`
   - the real page in a browser-like request
   - any cross-app link, e.g. "watcher is responding" in moviecatalog's log

   For apps with a scheduler, watch the first run, or at least its start.

9. **Record it.** Update the ports registry, and update memory if the session uses
   memory. Commit only when the user asks. When they do, commit only the deploy
   files. Projects often have unrelated work in progress in the working tree.

## Rules worth knowing the reasons for

- **Keep the LAN domain out of every repo,** including commit messages, docs and
  this skill (which is in the user's dotfiles repo on GitHub). The user doesn't
  want their private domain published. Repo files write it as a placeholder:
  - Caddy site files use `<app>.{$LAN_DOMAIN}`. The Caddy container gets
    `LAN_DOMAIN` from `/srv/caddy/.env` on the server and expands it at load time,
    so these files are copied as-is.
  - Taskfiles use `{{.LAN_DOMAIN}}`, loaded by `dotenv: ['.env']` from the
    project's gitignored `.env`.
  - The real value is machine-local only: `~/.config/warmachine/env` on the
    laptop, the projects' `.env` files, and `/srv/caddy/.env`.
  Before committing deploy work, search the diff for the domain. When showing
  URLs in output that might be pasted into a repo (PR text, docs), use the
  placeholder.
- **Deploy committed code for compose apps.** `lan:deploy` unpacks
  `git archive HEAD`, because the user's working tree often holds half-done work.
  The deploy files themselves are rsynced from the working tree, so they can
  change before being committed. Tell the user when uncommitted changes were
  skipped.
- **Native deploys build from the working tree.** That's the cross-compile on the
  laptop. If the tree is dirty, mention it. Frontend builds can also delete
  tracked placeholder files: moviecatalog's `internal/webui/export/.gitkeep`
  disappears on every build. Restore such files with `git checkout -- <file>`
  instead of committing the deletion.
- **Run each scheduler in one place only.** Once an app's scheduler runs on
  warmachine, a laptop copy running the same crawl doubles the load on the
  stores. Point this out when onboarding apps with schedulers.
- **Never `rsync --delete` the lan-deploy Caddy directory to `/srv/caddy`.** The
  apps' route files live in `/srv/caddy/sites/` too, and would be deleted. Copy
  individual files, then validate and reload:
  `docker exec caddy caddy validate --config /etc/caddy/Caddyfile && docker exec caddy caddy reload --config /etc/caddy/Caddyfile`.

`references/gotchas.md` lists smaller traps that cost time before. Skim it
before writing new shell in tasks.

## Reference files

- `references/host.md`: how warmachine is built (packages, mise, Caddy, DNS,
  1Password items, users), and how to rebuild or extend it
- `references/data-sync.md`: sqlite3_rsync rules, `db:push`/`db:pull` patterns,
  the mise block, comparing databases
- `references/gotchas.md`: shell, Task and SSH traps met while building this
- `assets/`: templates; `__APP__`, `__PORT__` and similar are placeholders
