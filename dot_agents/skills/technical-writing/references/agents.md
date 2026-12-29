# Agent-only documentation

Assume a fresh agent has repository access, limited context and no conversation history. It should be able to retrieve one section and act on it safely.

- Use stable headings with searchable subsystem names, symbols, routes or error strings. Keep each constraint next to its scope and exceptions. Avoid references like “as above”.
- Point to repository-relative paths and exact symbols. Prefer a symbol over a line number that drifts. Identify the source of truth when generated files, caches or multiple stores exist.
- Describe the trigger, state transition and observable result. State ownership, ordering, failure behaviour and forbidden changes where consequential. Explain why a tempting alternative fails when evidence exists.
- Name the relevant test or validation command and what it proves. Identify prerequisites and side effects. Keep current behaviour, proposed changes and unresolved questions distinct.
- Omit conversational framing, introductions to standard tools, session diaries, copied source listings and unverified rationale. Keep identifiers intact; avoid invented shorthand to save tokens.
- Update the canonical note when behaviour changes. Link related notes by topic. Keep always-loaded instruction files short and route agents to details on demand.

## Example: one change, two audiences

Illustrative repository: a worker now reads a timeout only at startup.

**Operator guide**

> Set `WORKER_TIMEOUT_MS` in the worker environment, then restart the worker. Check the `timeout_ms` value in the startup log. Reloading the configuration leaves the previous timeout in effect.

**`ai-docs/worker.md`**

> ### `WORKER_TIMEOUT_MS` — startup only
>
> - `worker/start.go` → `Start` reads `WORKER_TIMEOUT_MS` once and logs `timeout_ms`.
> - `worker/config.go` → `Reload` updates routes only. Existing workers retain their timeout.
> - Regression: `worker/config_test.go` → `TestReloadPreservesTimeout`. Run `task test-worker` after changing either path.

If a human guide currently delegates a step to an agent note, recover the required facts from verified sources and put them in the human guide. Removing the link alone leaves the task incomplete.
