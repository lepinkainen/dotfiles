status is-interactive; or return
test -n "$REX_BLOCK"; or test -n "$REX_SESSION"; or return

function __rex_project_name --on-variable PWD
    test "$REX_KEEP_SESSION_NAME" = 1; and return
    command -sq rex jq; or return

    set -l root (command git rev-parse --show-toplevel 2>/dev/null)
    if test -z "$root"
        test "$argv[1]" = agent; or return
        set root "$PWD"
    end
    contains -- "$root" "$HOME" /; and return
    set -l project (path basename -- "$root")

    set -l session (command rex session inspect --json 2>/dev/null | jq -r '.session_id, .label' 2>/dev/null)
    string match -qr '^session:[a-zA-Z0-9-]+$' -- "$session[1]"; or return

    # Claim the session once, even when the project itself looks like a Rex label.
    set -l cache "$XDG_CACHE_HOME"
    test -n "$cache"; or set cache "$HOME/.cache"
    set -l claims "$cache/rex/project-names"
    set -l claim "$claims/$session[1]"
    if not test -d "$claim"
        command mkdir -p "$claims" 2>/dev/null; or return
        command mkdir "$claim" 2>/dev/null; or return
        if test (count $session) -eq 2; and string match -qr '^[a-z]+-[a-z]+$' -- "$session[2]"; and test "$session[2]" != "$project"
            if not command rex session rename -- "$session[1]" "$project" >/dev/null 2>&1
                command rmdir "$claim" 2>/dev/null
                return
            end
        end
    end
    functions -e __rex_project_name __rex_agent_launch __rex_first_prompt
end

function __rex_agent_launch --on-event fish_preexec
    string match -qr '^\s*(?:command\s+)?(?:\S*/)?(?:opencode|claude|codex)(?:\s|$)' -- "$argv[1]"; or return
    __rex_project_name agent
end

# Wait for config.fish to finish setting up PATH before the initial check.
function __rex_first_prompt --on-event fish_prompt
    functions -e __rex_first_prompt
    __rex_project_name
end
