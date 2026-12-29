import { Plugin } from "@opencode/plugin/tui"
import { createSignal } from "solid-js"
import { footer } from "./footer.tsx"
import { readUsage, type Usage } from "./usage.ts"

export default Plugin.define({
  id: "codex-usage",
  setup(context) {
    const lifetime = new AbortController()
    const [usage, setUsage] = createSignal<Usage>()
    let pending: Promise<Usage> | undefined
    let lastRead = 0
    let busy = false

    function refresh() {
      if (pending) return pending
      lastRead = Date.now()
      pending = readUsage(lifetime.signal)
        .then(result => {
          setUsage(result)
          return result
        })
        .finally(() => { pending = undefined })
      return pending
    }

    function updateFooter() {
      void refresh().catch(() => setUsage(undefined))
    }

    const removeFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: () => footer(usage),
    })
    updateFooter()
    const timer = setInterval(updateFooter, 5 * 60_000)
    const unsubscribe = context.data.on("session.execution.succeeded", () => {
      if (Date.now() - lastRead >= 60_000) updateFooter()
    })

    async function showUsage() {
      if (busy) return
      busy = true
      try {
        const { message } = await refresh()
        if (!lifetime.signal.aborted) {
          await context.ui.dialog.alert({ title: "Codex subscription", message })
        }
      } catch (error) {
        if (!lifetime.signal.aborted) {
          context.ui.toast.show({
            variant: "error",
            message: error instanceof Error ? error.message : "Could not read Codex limits",
          })
        }
      } finally {
        busy = false
      }
    }

    context.keymap.layer(() => ({
      mode: "global",
      commands: [{
        id: "codex.usage",
        title: "Show Codex subscription limits",
        group: "Codex",
        palette: true,
        slash: { name: "codex-usage" },
        run: showUsage,
      }],
    }))
    return () => {
      clearInterval(timer)
      unsubscribe()
      lifetime.abort()
      removeFooter()
    }
  },
})
