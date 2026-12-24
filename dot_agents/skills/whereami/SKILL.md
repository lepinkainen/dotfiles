---
name: whereami
description: This skill should be used when the user invokes "/whereami" or asks "where am I", "what's the state of this repo", "what was I working on", "remind me what this project is", or wants a quick project-state recap. Summarizes purpose, git state, recent commits, and likely next step.
version: 1.0.0
---

# whereami

Summarize current project state for the user. When delegation is available and permitted, use one lightweight subagent to gather the report. Otherwise, gather it directly.

## What to check

- Project purpose and goal — read `README.md`, `AGENTS.md` and `CLAUDE.md` if present.
- Git repo status — current branch, last commit (hash + subject + relative date).
- Uncommitted changes — `git status -s` plus short diffstat.
- Recent history — `git log --oneline -5`.
- Active direction inferred from recent commits.
- If available, use project memory and recent conversation context to identify unfinished work and the user's latest intent.

## Output

Return a Markdown report under 250 words with sections: **Project**, **State**, **Recent**, **Memory**, **Next**. Omit **Memory** if unavailable. No preamble or trailing summary.
