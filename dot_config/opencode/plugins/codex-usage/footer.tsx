import { createEffect, createSignal, For, onCleanup, Show } from "solid-js"
import { footerMeters, type Usage } from "./usage.ts"

export function footer(usage: () => Usage | undefined, subscribed: () => boolean) {
  const [now, setNow] = createSignal(Date.now())
  createEffect(() => {
    if (!subscribed()) return
    const current = usage()
    setNow(Date.now())
    if (!current) return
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
