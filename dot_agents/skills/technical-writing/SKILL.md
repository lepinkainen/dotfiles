---
name: technical-writing
description: Write, rewrite or audit project documentation. Use for READMEs, tutorials, setup guides, API and configuration references, runbooks, troubleshooting, architecture notes and agent-only ai-docs/. Also use for requests to simplify technical prose, check docs against code or split human and agent documentation.
---

# Technical writing

Identify who will use the document, what they already know and what they need to do or decide. Infer this from the request, nearby docs and repository instructions. Ask only when different answers would materially change the result.

## Choose the destination first

- **Humans:** read [Human documentation](references/human.md). A developer or maintainer is still a human. Keep every human task possible without access to `ai-docs/`. Never link or direct people there, including in handoffs.
- **Agents:** read [Agent documentation](references/agents.md). Everything under `ai-docs/` targets agents exclusively, even a README or runbook. Optimise for accurate retrieval and safe changes in a fresh session.
- **Both:** separate the outputs. Put user-visible effects and required actions in the appropriate human docs. Put implementation constraints and evidence in agent notes. Agent notes may point to human docs. If the requested scope leaves a human documentation gap, flag it explicitly.

Follow local placement rules. A concise README can link to a human guide. Keep durable knowledge in versioned files; review threads and commit messages are poor places to store instructions people will need later.

## Choose the operation

**Write:** Inspect the relevant implementation, configuration, tests and task definitions. Select the smallest useful document or section. Start with the answer, action or constraint. Include only details that change a decision, explain behaviour or prevent an error.

**Rewrite:** First identify facts that must survive: names, units, defaults, limits, prerequisites, negations, ordering, exceptions and guarantees. Compare the result against that list. Preserve working anchors, links and examples. Surface conflicts with the implementation; a style-only edit should never silently change a contract.

**Audit:** Leave files untouched unless asked to fix them. Report findings in order of impact with `path:line`, the affected task, evidence and a concrete correction. Prioritise unsafe instructions, incorrect claims, missing steps and audience leaks over style. If there are no findings, state what you checked and any limits.

## Check the result

1. Trace one representative task from entry point to outcome. For human docs, mentally remove `ai-docs/` first. For agent notes, try locating the relevant code and validation target using only the note and repository.
2. Check names, relative links, flags and sample output against current sources. Run safe examples where feasible and permitted. Never perform a destructive operation to verify prose. Distinguish inspection from execution.
3. Remove repeated summaries and unsupported claims. Preserve uncertainty when evidence is incomplete. Report unresolved gaps and checks skipped.
4. For consequential procedures, seek feedback from intended readers where possible. Use failed attempts and recurring questions to improve the instructions. A self-review cannot establish reader success or ISO conformity.
