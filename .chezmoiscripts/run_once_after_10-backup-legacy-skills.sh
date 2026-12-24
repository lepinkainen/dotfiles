#!/bin/sh
set -eu

backup="$HOME/.local/state/chezmoi/legacy-skills"
for path in .claude/skills/beui-loaders .claude/skills/check-code-health \
    .claude/skills/commit .claude/skills/deps-update .claude/skills/fix-bug \
    .claude/skills/fix-build .claude/skills/initialise .claude/skills/plan-github-issue \
    .claude/skills/pr-vs-code-comments .claude/skills/release .claude/skills/uv-pep723-script \
    .claude/skills/warmachine .claude/skills/whereami .claude/skills/write-tests \
    .codex/skills/frontend-design .codex/skills/self-contained-python-scripts \
    .pi/agent/skills/commit
do
    src="$HOME/$path"
    [ -d "$src" ] && [ ! -L "$src" ] && [ -f "$src/SKILL.md" ] || continue
    mkdir -p "$backup/${path%/*}"
    if [ -e "$backup/$path" ]; then
        echo "Skill backup already exists: $backup/$path" >&2
        exit 1
    fi
    mv "$src" "$backup/$path"
done
