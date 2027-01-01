import { execFile } from "node:child_process"
import { watch, type FSWatcher } from "node:fs"
import { join } from "node:path"
import { promisify } from "node:util"
import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createResource, Index, onCleanup, Show } from "solid-js"

const run = promisify(execFile)

function watchChanges(directory: string, loading: () => boolean, refresh: () => void) {
  const watchers: FSWatcher[] = []
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function schedule() {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (loading()) schedule()
      else refresh()
    }, 300)
  }

  function listen(path: string, recursive: boolean, relevant: (name: string) => boolean) {
    try {
      const watcher = watch(path, { recursive }, (_, name) => {
        if (!name || relevant(name)) schedule()
      })
      watcher.on("error", () => watcher.close())
      watchers.push(watcher)
    } catch {
      // The fallback poll also covers unavailable or unsupported watches.
    }
  }

  void run("git", ["rev-parse", "--path-format=absolute", "--show-toplevel",
    "--absolute-git-dir", "--git-common-dir"], { cwd: directory, timeout: 4000 })
    .then(({ stdout }) => {
      if (stopped) return
      const [root, gitDir, commonDir] = stdout.split("\n")
      listen(root, true, (name) => !/(^|\/)(\.git|node_modules|\.venv|__pycache__)(\/|$)/.test(name))
      listen(gitDir, false, (name) => name === "HEAD" || name === "index" || name === "packed-refs")
      listen(join(commonDir, "refs", "heads"), true, (name) => !name.endsWith(".lock"))
      schedule()
    })
    .catch(() => {})

  const fallback = setInterval(() => {
    if (!loading()) refresh()
  }, 60_000)
  return () => {
    stopped = true
    clearTimeout(timer)
    clearInterval(fallback)
    for (const watcher of watchers) watcher.close()
  }
}

async function gitStatus(directory: string) {
  const markers = new Map<string, string>()
  try {
    const { stdout } = await run(
      "git",
      ["--no-optional-locks", "status", "--porcelain=v1", "-z", "--untracked-files=all"],
      { cwd: directory, timeout: 4000 },
    )
    const records = stdout.split("\0")
    for (let i = 0; i < records.length && records[i]; i++) {
      const code = records[i].slice(0, 2)
      markers.set(records[i].slice(3), code)
      // With -z a rename or copy is followed by its original path.
      if (/[RC]/.test(code)) i++
    }
  } catch {
    // Keep the working diff visible when local Git is unavailable.
  }
  return markers
}

const fallbackMarker = { added: "A ", modified: "M ", deleted: "D " }

export default Plugin.define({
  id: "branch-lines",
  setup(context) {
    function Row(props: { label: string; added: number; removed: number }) {
      return (
        <box flexDirection="row" gap={1} flexShrink={0}>
          <text fg={context.theme.text.base} flexGrow={1} flexShrink={1} wrapMode="none" truncate>
            {props.label}
          </text>
          <text fg="#4ade80" flexShrink={0}>+{props.added}</text>
          <text fg="#f87171" flexShrink={0}>-{props.removed}</text>
        </box>
      )
    }

    return context.ui.slot({
      prepend: "sidebar.content",
      render: (props) => {
        const directory = () => context.data.session.get(props.sessionID)?.location.directory
        const [counts, { refetch }] = createResource(directory, async (directory) => {
          try {
            const location = { directory }
            const vcs = await context.client.vcs.get({ location })
            const branch = vcs.data.branch.current
            if (!branch) return

            const { data } = await context.client.vcs.diff({
              location,
              mode: "working",
              context: "0",
              untracked: "files",
            })
            let added = 0
            let removed = 0
            for (const file of data) {
              added += file.additions
              removed += file.deletions
            }
            const markers = data.length ? await gitStatus(directory) : undefined
            const files = data.map(({ file, status, additions, deletions }) => ({
              label: `${markers?.get(file) ?? (status ? fallbackMarker[status] : "  ")} ${file}`,
              added: additions,
              removed: deletions,
            }))
            return { branch, added, removed, files }
          } catch {
            return undefined
          }
        })

        createEffect(() => {
          const cwd = directory()
          if (cwd) onCleanup(watchChanges(cwd, () => counts.loading, () => void refetch()))
        })

        return (
          <Show when={counts()}>
            {(lines) => (
              <box flexDirection="column" flexShrink={0}>
                <Row label={lines().branch} added={lines().added} removed={lines().removed} />
                <box flexDirection="column" paddingLeft={1}>
                  <Index each={lines().files}>
                    {(file) => <Row label={file().label} added={file().added} removed={file().removed} />}
                  </Index>
                </box>
              </box>
            )}
          </Show>
        )
      },
    })
  },
})
