# Compress — cut

Shorten the target in place. Preserve its triggers, behavioral constraints, and outputs.

Cut what the agent already knows: general domain knowledge, restated defaults,
and sentences the skill still works without. A rule keeps the reason beside it;
a rule without its reason gets applied where it does not fit.
One home per fact. No new sections, even on request: adding one is an edit,
not a cut. No hypotheticals.

## Cut

When the audit ran, its high- and medium-confidence `remove`, `rewrite`, and `move`
findings are the first cuts, each justified by its finding. A `move` to a script waits
for extract: a rule leaves the text only after a test holds it. `add` and `flag` findings
stay in the report: adding text is an edit, not a cut. Then sweep for what the audit
does not target:

Delete: no-ops, buzzwords, hedges, duplicates, explanations of the obvious,
repeated examples of the same pattern, and bans on an output style that carry
no reason and encode no product constraint — state the wanted behavior once,
positively. Text that `./flow-audit.md` "Test each line" sorts as owned elsewhere becomes
one pointer to its owner (read that table when running alone).

Keep: triggers, every behavioral constraint and scope restriction — including
fragile-operation gates such as destructive commands, approvals, and auth —
output shape, the reason beside each rule, and the one owner of each fact.

Word count is a measurement, not a target: report before/after, and justify
every cut by what it removes, never by length.

## Even-behavior (copies only)

Skip if the skill is pure reference (API/tables only); say so.

Else copy the dir aside, apply proposed cuts only in that copy. Never touch
the original. Trigger the target on original vs copy, loaded separately
(subagents); spawn unavailable → compare the two trees. Compare semantic
behavior, not wording: same triggers, every behavioral constraint and scope
restriction (including any removed from the candidate copy), same output
headings/fields, and the reason beside each surviving rule. A negative rule may
become positive only when its constraint and reason survive. Divergence → revert
that cut, list it.

## Report

1. Before/after word count per file.
2. Each cut: quote → gone because (behavior unchanged).
3. Untouched on purpose (would change behavior).
4. Even-behavior: skipped (why) | ran (identical or which cuts reverted).
