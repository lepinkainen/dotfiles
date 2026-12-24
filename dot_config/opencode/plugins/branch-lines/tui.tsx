import { Plugin } from "@opencode/plugin/tui"
import { createResource, onCleanup, Show } from "solid-js"

export default Plugin.define({
  id: "branch-lines",
  setup(context) {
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
            return { branch, added, removed }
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
              <box flexDirection="row" gap={1}>
                <text fg={context.theme.text.base} flexShrink={1} wrapMode="none" truncate>
                  {lines().branch}
                </text>
                <text fg="#4ade80" flexShrink={0}>+{lines().added}</text>
                <text fg="#f87171" flexShrink={0}>-{lines().removed}</text>
              </box>
            )}
          </Show>
        )
      },
    })
  },
})
