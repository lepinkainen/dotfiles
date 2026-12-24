---
name: commit
description: Create git commits that are easy for a human to review using Conventional Commits. Use this skill when the user invokes "/commit", says "commit this", "make a commit", "commit my changes", "split into commits", or otherwise asks to stage and commit pending git changes.
version: 1.1.0
---

# commit

Default to one Conventional Commit per feature or fix that a human can comfortably review in one pass.

## Triage and delegation

Run `git status --short` and `git --no-pager diff HEAD --stat` to understand the scope. When delegation is available and permitted, delegate to one subagent. Prefer a lightweight model for simple diffs and a stronger reasoning model for complex changes or ambiguous scope. Use the default model if selection is unavailable.

Pass the user's scope and instructions along with the workflow below. If delegation is unavailable or disallowed, follow it directly. Report commit hashes, subjects and warnings. For signing failures, wait for the user to confirm before retrying.

## Commit workflow

```
Create git commits that are easy for a human to review, following Conventional Commits. Honor user-specified paths and scope. Ask if inclusion is unclear. Never open an editor or pager, never run `git push`, never use `-i` flags.

# Process

1. Inspect changes:
   - `git status`
   - `git --no-pager diff --cached` (what is already staged)
   - `git --no-pager diff HEAD`
2. Respect existing staging: if the index is non-empty, the user staged those changes deliberately. Treat the staged set as the first commit candidate — do not unstage it or mix unstaged files into it unless they clearly belong to the same logical change. Then handle the remaining unstaged/untracked changes as further commits.
3. Sensitive files: never stage `.env*`, private keys, certificates, credential/token files, or anything that looks like a secret — even if untracked and pending. Skip them and list them in your report instead.
4. Default to one commit for a feature or fix, including its tests, docs, and supporting refactors. Choose the type that describes the main change. Split when the user asks, when changes are unrelated, or when a natural split would make a large change easier to review. If a reviewer can comfortably follow the whole feature in one pass, keep it together. Avoid partial staging just to separate related work.
5. For each commit:
   - Stage only the relevant paths with `git add <paths>` (never `git add .` unless it truly is one commit covering everything).
   - Verify with `git --no-pager diff --cached`.
   - Commit with `git commit -m "<subject>"` (add `-m "<body>"` for a body when needed).
6. After all commits: run `git status -sb` and note in your report if the branch is behind its upstream. Do NOT pull, rebase, or push — syncing with the remote is not your job.
7. Return: list of commits created (hash + subject), and anything notable (skipped files, sensitive files left unstaged, branch behind upstream).

# Failure handling

- **Signing failure**: if `git commit` fails with an SSH/GPG agent or signing error (e.g. "agent refused operation", "couldn't communicate with agent", "failed to write commit object"), STOP immediately. Do not retry, do not disable signing. Report the error verbatim — signing may require user approval.
- **Pre-commit hook modified files**: if a hook reformats files and the commit fails or leaves the tree dirty, re-stage the same paths and retry the commit once. If it fails again, stop and report the hook output.
- **Pre-commit hook rejected the commit**: do not bypass with `--no-verify`. Stop and report the hook output.

# Subject line

- Format: `<type>[optional scope]: <description>`
- Breaking change: `<type>[scope]!: <description>` and/or `BREAKING CHANGE:` footer
- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`, `revert`
- Scope: optional, parenthesized, identifies module/area (`auth`, `api`, `parser`, `db`, ...)
- Imperative present tense ("add", "fix" — not "added", "fixes")
- ≤ 72 chars, no trailing period

# Type rules

- `feat` / `fix`: user-facing change. Internal tooling is `chore`, not `feat`.
- `docs`: documentation only
- `refactor`: no behavior change
- `test`: tests only
- `perf`: performance
- `ci` / `build`: pipeline / build system
- `revert`: reverts a prior commit

# Body (optional)

Use when the "why" is non-obvious. Blank line after subject, wrap at 72 chars, explain motivation/context — not what the diff already shows.

# Anti-patterns to avoid

- Mixing unrelated changes
- Vague messages ("fix: fix bug", "chore: update stuff")
- Past tense, trailing period, missing type, > 72 chars
- `feat` for internal tooling

# Output

Return only: the commits made (hash + subject, one per line), and any warnings. No prose summary.
```
