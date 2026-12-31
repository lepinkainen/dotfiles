# Writing shared skills

These skills run in Claude Code, Codex, OpenCode, and Pi. Keep them independent of the model and the agent that runs them.

- Never name a specific model, version, or provider when assigning work. Describe the capability needed: lightweight for routine work, strong reasoning for ambiguous decisions, or state of the art (SOTA) for demanding analysis. Use the current model when selection is unavailable.
- Describe the task and expected result in plain language. If a workflow uses delegation or an optional tool, include a way to complete it directly when possible.
- Create `<skill-name>/SKILL.md` here. Use lowercase kebab-case, a matching `name`, and a `description` that says when to use the skill. Keep supporting files in that directory and reference them with relative paths.
- Edit the shared source in `dot_agents/skills/` in the chezmoi repository. A full `chezmoi apply` installs each skill under `~/.agents/skills/`, links it into `~/.claude/skills/` and generates a matching OpenCode slash command under `~/.config/opencode/commands/`. Existing custom commands take precedence. Removing a skill from the source removes its unmodified generated command on the next full apply.
