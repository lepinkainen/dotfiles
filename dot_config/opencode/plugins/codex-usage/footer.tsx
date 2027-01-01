import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import { CodexAuthError, footerMeters, type Usage } from "./usage.ts"

export function footer(usage: () => Usage | CodexAuthError | undefined, subscribed: () => boolean) {
  const [now, setNow] = createSignal(Date.now())
  createEffect(() => {
    if (!subscribed()) return
    const current = usage()
    setNow(Date.now())
    if (!current || current instanceof CodexAuthError) return
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    onCleanup(() => clearInterval(timer))
  })
  return (
    <Show when={subscribed()}>
      <box flexDirection="row" gap={2}>
        <For each={footerMeters(usage(), now())}>
          {meter => <text fg={meter.color}>{meter.text}</text>}
        </For>
      </box>
    </Show>
  )
}
