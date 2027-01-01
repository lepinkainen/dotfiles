import { spawn } from "node:child_process"
import { createInterface } from "node:readline"

type UsageWindow = {
  windowDurationMins: number | null
  usedPercent: number
  resetsAt: number | null
}

export type Usage = { message: string; short?: UsageWindow; weekly?: UsageWindow }

export class CodexAuthError extends Error {
  constructor() {
    super("Codex sign-in required (401). Run `codex login`, then /codex-usage.")
  }
}

function resetCountdown(resetsAt: number | null, now: number) {
  if (resetsAt == null) return ""
  const minutes = (resetsAt * 1000 - now) / 60_000
  if (!(minutes > 0)) return ""
  return minutes >= 60 ? ` ↻ ${Math.floor(minutes / 60)}h` : ` ↻ ${Math.ceil(minutes)}m`
}

export function footerMeters(usage?: Usage | CodexAuthError, now = Date.now()) {
  if (usage instanceof CodexAuthError) {
    return [{ text: "Codex: run `codex login`", color: "#ffca73" }]
  }
  const meters = [{ label: "5h", window: usage?.short }]
  if (usage?.weekly && usage.weekly.usedPercent >= 75) {
    meters.push({ label: "7d", window: usage.weekly })
  }
  return meters.map(({ label, window }) => {
    if (!window) return { text: `${label} ░░░░░░░░ --%`, color: "#999ba2" }
    const left = 100 - window.usedPercent
    const countdown = left <= 50 ? resetCountdown(window.resetsAt, now) : ""
    const count = Math.round(Math.max(0, Math.min(100, left)) * 8 / 100)
    const bar = "█".repeat(count) + "░".repeat(8 - count)
    return {
      text: `${label} ${bar} ${left}%${countdown}`,
      color: left > 50 ? "#94d59d" : left >= 20 ? "#ffca73" : "#ff7777",
    }
  })
}

function formatWindow(window: UsageWindow, fallback: string) {
  const { windowDurationMins: mins, usedPercent, resetsAt } = window
  if (!Number.isFinite(usedPercent)) throw new Error("Invalid Codex usage percentage")
  const label = !mins ? fallback : mins % 60 ? `${mins}m` : `${mins / 60}h`
  const reset = resetsAt == null ? "reset time unknown" : "resets " +
    new Date(resetsAt * 1000).toLocaleString(undefined, {
      weekday: "short", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    })
  return `${label}: ${100 - usedPercent}% left, ${reset}`
}

export async function readUsage(signal: AbortSignal): Promise<Usage> {
  signal.throwIfAborted()
  const child = spawn("codex", ["app-server", "--stdio"], {
    stdio: ["pipe", "pipe", "ignore"],
  })
  const lines = createInterface({ input: child.stdout })
  let timer: ReturnType<typeof setTimeout> | undefined
  let cancel: (() => void) | undefined
  try {
    return await new Promise<Usage>((resolve, reject) => {
      child.once("error", (error) => reject(new Error(`Cannot start Codex: ${error.message}`)))
      child.stdin.once("error", reject)
      lines.once("error", reject)
      lines.once("close", () => reject(new Error("Codex closed without returning limits")))
      cancel = () => reject(signal.reason)
      signal.addEventListener("abort", cancel, { once: true })
      timer = setTimeout(() => reject(new Error("Codex did not respond within 15s")), 15000)

      const send = (request: object) => child.stdin.write(JSON.stringify(request) + "\n")
      lines.on("line", (line) => {
        try {
          const response = JSON.parse(line)
          if (response.id !== 1 && response.id !== 2) return
          if (response.error) {
            const { code, message, data } = response.error
            if (Number(code) === 401 || Number(data?.status) === 401 ||
                data?.code === "token_expired" || /\b(?:401|token_expired)\b/i.test(message ?? "")) {
              throw new CodexAuthError()
            }
            throw new Error(message || "Codex request failed")
          }
          if (response.id === 1) {
            send({ method: "initialized" })
            send({ id: 2, method: "account/rateLimits/read" })
            return
          }
          const limits = response.result?.rateLimits
          const rows = []
          if (limits?.primary) rows.push(formatWindow(limits.primary, "Primary"))
          if (limits?.secondary) rows.push(formatWindow(limits.secondary, "Secondary"))
          if (!rows.length) throw new Error("No subscription limits returned. Check `codex login status`.")
          const windows: UsageWindow[] = [limits.primary, limits.secondary].filter(Boolean)
          resolve({
            message: rows.join("\n"),
            short: windows.find(w => w.windowDurationMins === 300),
            weekly: windows.find(w => w.windowDurationMins === 10080),
          })
        } catch (error) {
          reject(error)
        }
      })
      send({ id: 1, method: "initialize", params: { clientInfo: { name: "usage", version: "1" } } })
    })
  } finally {
    clearTimeout(timer)
    if (cancel) signal.removeEventListener("abort", cancel)
    lines.close()
    child.stdin.end()
    child.kill()
  }
}
