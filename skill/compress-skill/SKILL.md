---
name: compress-skill
description: "Audit a skill for instructions that no longer fit, shorten it, move rules a script can decide into scripts, and turn its SKILL.md into a short router over one page of plain steps in references/, without changing its behavior. Any step alone on request (audit | cut | extract | router)."
argument-hint: "<skill-dir>"
disable-model-invocation: true
---

# Compress skill

Four verbs, run together by default. Dir = argument after `/compress-skill`, else the path the user named.

- **audit** — find instructions that no longer fit the target model, the repo, or each other. Edits nothing.
- **cut** — shorten in place. Same triggers, behavioral constraints, and outputs;
  every surviving rule keeps its reason.
- **extract** — rules a script can decide move into scripts, each pinned by a test. The text keeps one line naming the script.
- **router** — `SKILL.md` becomes a short load-path; the procedure moves under `references/` as one page of plain steps. STOP / Do not trees become steps.

Default is **audit, then cut, then extract, then router**: the audit's findings are cut's first cuts and
extract's work list, and cut catches what the audit does not target. Cutting and extracting first leave
router less to move, and it doesn't re-judge what they already kept. Cut, extract, and router run on one
copy. Router drafts from that copy, not the original.
Even-behavior runs once: the original against the final copy, using every run verb's checks. One report
that holds every run flow's sections, with word counts from original to final.

Run one verb alone only when the user names it: **audit** ("just audit", "what's stale"), **cut** ("just cut", "shorten only"),
**extract** ("rules to code", "move it to a script"), or
**router** (scout-grain, thin `SKILL.md`, route to `references/`, plain steps, drop STOP liturgy, "no cuts").

Need `SKILL.md`. Read `SKILL.md` + `references/` + files it links. `wc -w` each.

Draft and report by default. An explicit request to apply, including “just apply,”
authorizes writing the target. Trust or time pressure alone does not.

Read each verb's flow when that verb starts: `./references/flow-{verb}.md`.
