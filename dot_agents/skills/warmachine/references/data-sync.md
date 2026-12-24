# Moving SQLite data between laptop and warmachine

Read this before writing or changing `db:push`, `db:pull`, or anything else that
copies a live database.

## Why sqlite3_rsync, not rsync or scp

Copying a live SQLite file with rsync or scp can produce a corrupt copy: pages
change mid-copy, and recent writes may still sit in `-wal`. `sqlite3_rsync
ORIGIN REPLICA` produces a consistent snapshot of the origin as of the moment it
started, and only sends changed pages. An unchanged 5 MB database costs about 4 KB.

Facts that shape the tasks:
- **Both databases may be live, but the replica is read-only during the sync.**
  For a push, stop the server app first, or its writes fail mid-sync. For a pull,
  the local dev server must not be writing.
- **The replica is created if it doesn't exist**, so seeding needs no prior file.
- **Exactly one side can be remote** (`warmachine:/path`). It uses ssh, so the
  `warmachine` alias and key apply.
- **Both ends need ≥ 3.50.0**, or it falls back to a slow protocol, or can even
  hang. Debian's 3.46 is too old, which is why both ends use the mise build
  (3.54.1).
- It syncs one database file only. Photos, archives and other files go with
  plain `rsync -a --delete`, in the same direction.

## mise block (laptop, per project)

sqlite.org publishes SHA3-256 hashes, while mise pins SHA-256. These SHA-256
values were computed after verifying sqlite.org's SHA3-256 hashes. When bumping
the version, verify the new zip with `openssl dgst -sha3-256` against the
download page first, then pin its `shasum -a 256`.

```toml
[tools."http:sqlite-tools"]
version = "3.54.1"

[tools."http:sqlite-tools".platforms]
macos-arm64 = { url = "https://www.sqlite.org/2026/sqlite-tools-osx-arm64-3540100.zip", checksum = "sha256:f5ba6f9c08bcb3b7220dea07238cd3de88b936cf5b956d7fe458bf2ff0782db6" }
linux-x64 = { url = "https://www.sqlite.org/2026/sqlite-tools-linux-x64-3540100.zip", checksum = "sha256:a21062b333c7d66d7d8c42054c0fab1c1899729185289ad14bd4f25f9f576d14" }
```

The same tool must be on the server (it already is, globally for `deploy`).
Keep both ends on the same version.

In tasks, call it as `mise exec -- sqlite3_rsync …` (the user's rule: tools from
mise are called through `mise exec` in task runners).

## The push guard

`db:push` exists for seeding. The dangerous mistake is pushing a stale laptop
copy over a production database the user has been adding to. Guard on content,
not on file existence. Apps create an empty schema at first start, so "the file
exists" says nothing. Count rows in the app's main table:

```sh
remote=$(ssh warmachine 'f=/srv/data/__APP__/__DB__; [ -f "$f" ] && sqlite3 -init /dev/null -batch -readonly "$f" "SELECT count(*) FROM __MAIN_TABLE__" 2>/dev/null || echo 0')
if [ "$remote" != 0 ] && [ "${FORCE:-}" != 1 ]; then
  echo "warmachine already has $remote rows: it is production now. Use db:pull, or FORCE=1 to overwrite it." >&2
  exit 1
fi
```

Then stop the app, sync, rsync the files, and restart it via `trap … EXIT`, so a
failed sync doesn't leave it stopped. Container apps: remember whether the
container was running and only restart it in that case (`docker inspect -f
'{{.State.Running}}'`; inside a Taskfile that needs escaping as
`{{"{{"}}.State.Running{{"}}"}}`).

## The pull

```sh
if [ -f data/__DB__ ]; then
  rm -f data/__DB_STEM__.pre-pull.db
  mise exec -- sqlite3 -init /dev/null data/__DB__ ".backup data/__DB_STEM__.pre-pull.db"
fi
mise exec -- sqlite3_rsync warmachine:/srv/data/__APP__/__DB__ data/__DB__
rsync -a --delete warmachine:/srv/data/__APP__/__FILES_DIR__/ data/__FILES_DIR__/
```

Keeping one rolling `.pre-pull.db` makes an accidental pull recoverable, and
costs one file.

## Checking two databases match

`-init /dev/null` matters: the user's `~/.sqliterc` turns on boxed output,
timers and query plans, which break any parsing. A comparison that works,
written as a bash script (zsh doesn't word-split `$VAR` commands):

```bash
q='PRAGMA integrity_check;'
for t in $(mise exec -- sqlite3 -init /dev/null -batch -noheader -readonly "$LOCAL" \
  "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"); do
  q+=" SELECT '$t', count(*) FROM \"$t\";"
done
diff <(echo "$q" | mise exec -- sqlite3 -init /dev/null -batch -noheader -readonly "$LOCAL") \
     <(echo "$q" | ssh warmachine "sqlite3 -init /dev/null -batch -noheader -readonly $REMOTE")
```

Pipe the SQL through stdin so it doesn't need quoting through ssh.

## Backups on the server

Prefer the app's own backup command when it has one (moviecatalog: `moviecatalog
backup -dir=… -keep=14`), run from a systemd timer (`assets/job.*`). Otherwise use
`sqlite3 db ".backup …"` or `VACUUM INTO`, never `cp`.
