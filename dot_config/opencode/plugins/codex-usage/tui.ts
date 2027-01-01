import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createMemo, createSignal, onCleanup } from "solid-js"
import { footer } from "./footer.tsx"
import { CodexAuthError, readUsage, type Usage } from "./usage.ts"

const activeInterval = 5 * 60_000
const maxIdleInterval = 60 * 60_000

export default Plugin.define({
  id: "codex-usage",
  setup(context) {
    const lifetime = new AbortController()
    const [usage, setUsage] = createSignal<Usage | CodexAuthError>()
    let pending: Promise<Usage> | undefined
    let busy = false

    function refresh() {
      if (pending) return pending
      pending = readUsage(lifetime.signal)
        .then(result => {
          setUsage(result)
          return result
        })
        .catch(error => {
          if (!lifetime.signal.aborted && !(usage() instanceof CodexAuthError)) {
            if (error instanceof CodexAuthError) {
              setUsage(error)
              if (!busy) context.ui.toast.show({ variant: "error", message: error.message })
            } else {
              setUsage(undefined)
            }
          }
          throw error
        })
        .finally(() => { pending = undefined })
      return pending
    }

    function updateFooter() {
      void refresh().catch(() => {})
    }

    const subscribed = createMemo(() => {
      if (context.ui.model.current()?.providerID !== "openai") return false
      const location = context.location ?? context.data.location.default()
      const openai = context.data.location.integration.list(location)?.find(i => i.id === "openai")
      if (!openai?.connections.length || openai.experimental?.status) return false
      return openai.connections.every(c => c.type === "credential" && c.method === "oauth" && !c.status)
    })

    const removeFooter = context.ui.slot({
      append: "prompt.footer.status",
      render: () => footer(usage, subscribed),
    })
    createEffect(() => {
      if (!subscribed()) return
      let timer: ReturnType<typeof setTimeout>
      let interval = activeInterval

      function currentSession() {
        const route = context.ui.router.current()
        return route.type === "session" ? route.sessionID : undefined
      }

      function running() {
        const id = currentSession()
        return id !== undefined && context.data.session.status(id) === "running"
      }

      function schedule(delay: number) {
        clearTimeout(timer)
        interval = delay
        timer = setTimeout(() => {
          updateFooter()
          schedule(running() ? activeInterval : Math.min(delay * 2, maxIdleInterval))
        }, delay)
      }

      function finished(event: { data: { sessionID: string } }) {
        if (event.data.sessionID !== currentSession()) return
        updateFooter()
        schedule(activeInterval)
      }

      updateFooter()
      schedule(activeInterval)
      createEffect(() => {
        if (running() && interval > activeInterval) schedule(activeInterval)
      })
      const unsubscribe = [
        context.data.on("session.execution.succeeded", finished),
        context.data.on("session.execution.failed", finished),
        context.data.on("session.execution.interrupted", finished),
      ]
      onCleanup(() => {
        clearTimeout(timer)
        for (const stop of unsubscribe) stop()
      })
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
      lifetime.abort()
      removeFooter()
    }
  },
})
