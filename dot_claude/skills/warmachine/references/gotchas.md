# Gotchas met while building this

Each of these cost a debugging round once.

## Shell and ssh

- **`pkill -f "<pattern>"` over ssh kills its own shell.** The remote bash command
  line contains the pattern too. Use a bracket trick, such as
  `pkill -f "[h]ttp.server 8199"`, or kill by PID.
- **zsh doesn't word-split variables.** `SQ="sqlite3 -batch"; $SQ db` runs a
  program literally named `sqlite3 -batch`. Put multi-word commands in a bash
  script, a function or an array.
- **Quoting SQL through `ssh "…'…'"` gets out of hand fast.** Pipe the SQL over
  stdin instead (`ssh warmachine 'sqlite3 … db' < q.sql`).
- **`~/.sqliterc` on the laptop** turns on boxed output and timers. Always pass
  `-init /dev/null -batch` when output will be parsed.
- **sudo tools aren't on `deploy`'s PATH** for some binaries in `/sbin`, e.g.
  `swapon`. Use the full path, or read `/proc` (`/proc/swaps`).
- **Interactive commands** (`journalctl -f`, `docker logs -f`) don't work through
  the agent's Bash tool. Suggest the user runs them with `! …`, or use a
  bounded `-n 50`.

## Task (Taskfile)

- **Retry loops lie about their result.** In `for i in …; do curl … && break; sleep 1; done`,
  the loop's exit status is `sleep`'s, so it passes even when every curl failed.
  Exit explicitly: `curl … && { echo up; exit 0; }` inside, `exit 1` after the loop.
- **Pipelines hide failures** unless `set -o pipefail` is on. An `op run … | grep | ssh`
  pipeline that fails at `op` still runs the ssh side, which happily writes an
  empty secrets file. Capture into a variable first, check it, then send it.
- **Task interprets `{{ }}`.** Docker and Go template strings need escaping:
  `{{"{{"}}.State.Running{{"}}"}}`.
- **`sed -i ''`** is the macOS form. The server's GNU sed takes `sed -i`.

## rsync and archives

- **rsync doesn't create missing parent directories on the receiver.** Create them
  first (`mkdir -p`), e.g. right after unpacking a `git archive` that doesn't
  contain the new directory yet.
- **`rsync --delete` into a shared directory** deletes other things that live
  there (`/srv/caddy/sites/`). Copy individual files instead.

## Docker and compose

- **Compose merges lists** (`ports`, `volumes`) from override files by
  appending. To replace them, use `ports: !override [...]`.
- **Relative paths in `-f deploy/warmachine/compose.lan.yaml`** resolve against
  the project directory (that of the first `-f` file), so `.env` means
  `/srv/apps/<app>/.env`. Compose also reads that `.env` for `${VAR}`
  interpolation in the base file. That's useful, since base files often have
  `KEY=${KEY:-}`.
- **Container images built on the server** avoid the arm64 (laptop) vs amd64
  (server) mismatch entirely. Don't build images on the laptop for warmachine.
- **Slim images lack `ps`.** Inspect processes with
  `for p in /proc/[0-9]*; do cat $p/comm; done`.

## 1Password

- **`op run` needs the user to approve the prompt** in the 1Password app. An
  unattended call fails after a while with `authorization timeout`. `op item list`
  and `op read` may work without a prompt in the same session. Don't count on it.
- **Never print secret values,** not even while debugging. Print lengths
  (`${#VAR}`) or names.

## Caddy and DNS

- **Caddy answers unknown hosts with an empty 200.** A 200 means nothing until
  you see the app's actual page. `_host.caddy`'s `:80` catch-all now returns 404.
- **The router caches DNS answers.** After DNS changes, test with
  `curl --resolve host:80:192.168.1.134`.

## Builds

- **moviecatalog's `web-build` deletes `internal/webui/export/.gitkeep`** (Vite
  empties its output directory). Restore it with `git checkout --` before
  committing.
- **sqlite.org publishes SHA3-256 hashes, not SHA-256.** A `shasum -a 256` check
  against them fails even for genuine files.
