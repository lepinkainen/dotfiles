import { For, Show } from "solid-js"
import { footerMeters, type Usage } from "./usage.ts"

export function footer(usage: () => Usage | undefined, subscribed: () => boolean) {
  return (
    <Show when={subscribed()}>
      <box flexDirection="row" gap={2}>
        <For each={footerMeters(usage())}>
          {meter => <text fg={meter.color}>{meter.text}</text>}
        </For>
      </box>
    </Show>
  )
}
