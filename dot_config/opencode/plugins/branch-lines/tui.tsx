import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Plugin } from "@opencode/plugin/tui"
import { createResource, Index, onCleanup, Show } from "solid-js"

const run = promisify(execFile)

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
    // Keep the branch diff visible when local Git is unavailable.
  }
  return markers
}

const branchMarker = { added: "A ", modified: "M ", deleted: "D " }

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
              mode: "branch",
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
              label: `${markers?.get(file) ?? (status ? branchMarker[status] : "  ")} ${file}`,
              added: additions,
              removed: deletions,
            }))
            return { branch, added, removed, files }
          } catch {
            return undefined
          }
        })

        const timer = setInterval(() => {
          if (!counts.loading) void refetch()
        }, 5000)
        onCleanup(() => clearInterval(timer))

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
