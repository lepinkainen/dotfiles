# Human documentation

Apply the four [ISO 24495-1](https://www.iso.org/standard/78907.html) principles to the reader's task. Use [Diátaxis](https://diataxis.fr/) to choose the purpose of each section. The following practices adapt the [Google developer style guide](https://developers.google.com/style) and [Microsoft Writing Style Guide](https://learn.microsoft.com/en-us/style-guide/) to project docs.

## Relevant: choose the reader's question

| Reader asks | Include |
| --- | --- |
| Is this project for me? | README: purpose, constraints, quickest working path, links to human guides. |
| Can I try it? | Tutorial: one guided example, checkpoints and cleanup. |
| How do I do this? | How-to or runbook: prerequisites, ordered actions, expected result and recovery where relevant. |
| What does this accept? | Reference: exact names, types, units, defaults, allowed values, precedence, errors and examples as applicable. Distinguish omitted, empty and zero values. |
| Why does this work this way? | Explanation or architecture guide: relationships, decisions, trade-offs and limits. |
| What went wrong? | Troubleshooting: observable symptom, diagnostic check, likely cause, fix and confirmation. |

## Findable: organise for scanning

Use the terms readers search for. Prefer “Restore a backup” to “Management considerations”. Put common cases before exceptions, with each exception near the step it changes. Separate optional background from the main procedure. Use numbered steps for sequences and tables for comparisons.

## Understandable: preserve precision

Name the actor and action. Use imperative verbs for instructions and the same term for the same concept. Keep familiar technical terms. Explain unfamiliar ones at first use. Preserve distinctions such as “must”, “can” and “might”. Split sentences when conditions or actors become hard to track.

Replace vague assurances with observable facts. Delete generic openings, praise, repeated conclusions and claims of ease. Avoid arbitrary sentence limits that separate a condition from its consequence.

> Before: The client seamlessly leverages automatic retry functionality for improved resilience.
>
> After, if verified: The client retries a timed-out `GET` twice. It never retries `POST`.

## Usable: check the whole procedure

Give the working directory, permissions and required inputs before the first command that needs them. Mark placeholders and explain substitutions. Place risks and safeguards before irreversible actions. Separate input from expected output. Show how to recognise success and what to check if it fails.

Walk through the instructions from the stated starting point. Check that a reader can complete the task without private context, agent notes or guessing a missing value.
