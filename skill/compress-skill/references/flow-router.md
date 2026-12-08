# Compress — router

Target is an existing skill. Grain ("scout-grain"): a short `SKILL.md` that
loads one flow; that flow names every other `./references/*` file.

## Draft (do not write yet)

Already a router (`Read ./references/flow-*.md now` and little else) →
reshape its flow as in step 2; do not invent a second router.

Else:

1. **`SKILL.md`** — keep `name`, `description`, and existing optional frontmatter.
   Body is identity (one line), path resolve the skill already had, `Skill-local files:
./references/* only.` (`./references/* and ./scripts/* only.` when the skill has
   or extract adds `scripts/`), `Read ./references/flow-{stem}.md now.`,
   `Load each additional reference only when that flow names it.`
   `{stem}` = existing `flow-*.md` if there is one; else the skill name.
   No STOP tree here.

2. **`references/flow-{stem}.md`** — the whole procedure on one page, so a
   person who never saw the skill can say what it does after one minute.
   Create the file when missing. In order:
   - **Needs** — what must exist before it runs, and what happens when it does not.
   - **Steps** — one line each: a bold verb, then the outcome. Say what, never
     how. A step that runs a script names it. A step that needs more than its
     line names one other `./references/*` file, read when that step starts.
   - **Rules** — the few constraints that hold across steps, each with its
     reason, then output shape and write-set.

   Do not copy a Fact table, verifier check list, or worker brief that already
   lives in a contract/worker file.

3. **Contracts / workers** — unchanged role. Do not dump the old STOP
   tree into them.

## Strip

Remove scripted STOP wording and redundant bans only when their behavioral
constraints survive. Preserve retry limits, stopping conditions, authorization
gates, and scope restrictions in the flow. The agent reports a missing input
and stops; the skill need not script the sentence.

Stay as **what the work is**, not a ban list: write-set, which URL is
source, what the verifier may see, “content not geometry”.
Mechanical facts the model cannot invent (env flags, slugify, spawn
brief) stay: under the step that uses them, or in the reference that step names.

## Wording

Short sentences, common words, one idea per line. Write the rule, not the list
of cases behind it. A coined code or label stays only when a script or another
file reads it (search the repo first); otherwise say the reason in plain words.

## Even-behavior (copies only)

Copy the dir aside; apply the draft only there.
Check: same frontmatter/triggers; same behavioral constraints, including retry
limits, stopping conditions, and authorization gates; same output headings/fields
and write-set; `SKILL.md` loads the flow; every reference a step names exists;
contracts not restated in the flow.
STOP wording may leave `SKILL.md`; its constraints must survive.
Divergence on those checks → revert that cut, list it.

## Report

1. Before/after word count per file (include the new flow).
2. Each move: quote → flow | gone because (recipe, not a STOP).
3. Untouched on purpose.
4. Even-behavior: skipped (why) | ran (identical or reverted).
