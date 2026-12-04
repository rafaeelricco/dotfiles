---
name: plan-format
description: >
  Write visual code-change plans with focused diffs. Use when planning a code
  change, writing a plan file, or presenting a plan for approval.
---

# Plan Format

## Mode

When a caller owns mode and authorization handling, follow its mode step.
Otherwise respect the current harness mode: enter plan/approval mode only when
an available tool and the harness instructions permit it. A planning-only
request stays read-only; user approval alone does not override harness Plan mode.

Present the plan and reuse authorization already given for the same scope and
actions. If it is missing, wait for approval of the concrete plan. Ask again only
for unresolved decisions or actions outside that grant. Your own message, a
timeout, or an environment setting is not approval.

## Shape

Sections, in order — nothing else:

1. **Context** — open with the visual preview below. Give the reason in one or two sentences if the request leaves it open. If the user asks to omit the preview, include Context only when the reason needs explanation.
2. **Diffs** — show the changes in apply order, using the rules below.
3. **Verify** — the end state, the command or check that proves it, and what must not change.

Open questions go inline at the decision they block, never in a section of their own. A skill that loads this one and names its own sections overrides this list.

## Visual preview

Lead every plan with a compact visual of what changes, including small edits and
plans saved to a file. Use a before-and-after table for a single behavior change,
a tree for structure, or Mermaid for interactions and state transitions. Use the
same names in the visual and the diffs. If a caller dictates the sections, put the
visual in its opening section. Honor a user request to omit the visual or use a
specific format. For more options, consult [`show-me`'s format-selection guide](../show-me/references/format-selection.md)
when available.

## Rules

- Existing files: ```diff blocks with real `-`/`+` lines, anchored to repo-relative `path:line`.
- New files/tests: bold `path` (new) caption above the fence; whole file if under ~40 lines, else exported signatures + non-trivial logic, eliding boilerplate with `// ...`.
- Test-pinned bodies: show the signature and the test that pins the behavior as literal code. Replace implementation that the test fully determines with a comment in the file's own syntax, `body: must pass <test path>`. Add `, same as <path:line>` when it follows an existing pattern. Keep the body literal when tests cannot pin the behavior or the change involves schema migrations, data deletion, auth, payments, or production-data writes.
- Moved files: `rename from` / `rename to`, plus diffs for reference updates.
- Repeated edits: show the pattern once, then `Same pattern: path:line`.
- Show required cleanup as deletion diffs, including removed imports, dead functions, and obsolete tests.
- Keep conditions, contracts, ordering, and recovery behavior visible in literal hunks. Trim lines that carry no decision. For mechanical hunks that follow directly from a shown change, name the edit and list each affected `path:line`. Show exceptions in literal hunks.
- If a literal diff is infeasible for a generated, binary, or very large file, show a representative excerpt of the transformation.

## Examples

Read [worked plans for fictional projects](references/examples.md) for examples of how to choose a visual, focus the hunks, and verify the behavior under review. Use fictional code and paths for shareable examples.
