---
name: "no-prose"
description: "Audit agent-facing prose (skills, AGENTS.md, CLAUDE.md, rules, specs): replace rules a check can enforce with code, types, lints, or tests, shorten what stays without changing behavior, turn a skill's SKILL.md into a short router, and keep surviving prose only if it wins a blinded ablation. Any step alone on request (audit | cut | extract | router | enforce | ablate)."
argument-hint: "<skill-dir or path>"
disable-model-invocation: true
---

# No prose

Target = argument after `/no-prose`, else the paths the user named, else the
repository root. Draft and report by default. An explicit request to apply,
including "just apply", authorizes writing the target. Trust or time pressure
alone does not.

## Verbs

One skill directory:

- **audit**: find instructions that no longer fit the target model, the repo, or each other. Edits nothing.
- **cut**: shorten in place. Same triggers, behavioral constraints, and outputs; every surviving rule keeps its reason.
- **extract**: rules a script can decide move into scripts, each pinned by a test. The text keeps one line naming the script.
- **router**: `SKILL.md` becomes a short load-path; the procedure moves under `references/` as one page of plain steps. STOP and Do-not trees become steps.

Several files or a whole repository:

- **enforce**: classify every claim, delete what restates code, and turn what a check can enforce into types, lints, or tests.
- **ablate**: run a blinded eval with and without the surviving prose, and delete what fails a preregistered rule.

For one skill the default is **audit, then cut, then extract, then router**: the
audit's findings are cut's first cuts and extract's work list, and cut catches
what the audit does not target. Cut, extract, and router run on one copy;
router drafts from that copy, not the original. The even-behavior check runs
once: the original against the final copy, using every run verb's checks.

For several files the default is **enforce**, then **ablate** on whatever prose
survives, then the one-skill verbs on each skill that changed.

Run one verb alone only when the user names it: **audit** ("just audit",
"what's stale"), **cut** ("just cut", "shorten only"), **extract** ("rules to
code", "move it to a script"), **router** (thin `SKILL.md`, route to
`references/`, plain steps, "no cuts"), **enforce**, or **ablate**.

For a skill, read `SKILL.md`, `references/`, and the files it links, and
`wc -w` each. Write one report that holds every run verb's sections, with word
or byte counts from original to final.

Read [principles](./references/principles.md) before the first verb. Read each
verb's flow when that verb starts: `./references/flow-{verb}.md`.
