---
name: plan-format
description: >
  Write visual code-change plans with file trees, types, function signatures,
  behavior diagrams and focused diffs when useful. Use when planning a code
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

Use these sections in order for chat and saved plans.

1. **Context** — Open with a compact visual of the proposed change, even for small edits. Explain why in one or two sentences when needed.
2. **Changes** — Group changes by responsibility and present them in dependency order. Show who owns what, how the parts interact and what behavior changes.
3. **Verify** — Give the command or check, the expected result and what must stay unchanged. Describe test cases as inputs and outcomes.

Put open questions beside the decisions they block. If a caller specifies sections,
use those and put the visual in the opening section. Honor requests for a particular
format or no visual. When skipping the visual, omit Context if the reason is clear.

## Choose the visual

Use the smallest view that explains the decision. Add another only when it answers
a different question. Keep names consistent and avoid restating the visual.

| Decision                            | Useful view                                                        |
| ----------------------------------- | ------------------------------------------------------------------ |
| File structure and ownership        | Annotated file tree, expandable for large refactors when available |
| Moves, merges, renames and removals | Current path or symbol → destination or reason for deletion        |
| Functions and data models           | Typed signatures and relevant type definitions                     |
| State and dependencies              | Mermaid state diagram or dependency graph                          |
| Execution order and effects         | Call tree or sequence diagram                                      |
| UI composition                      | Component tree                                                     |
| Business rules and recovery         | Decision table or short pseudocode                                 |
| Small behavior change               | Before/after table or focused diff                                 |

For more options, consult [show-me’s format-selection guide](../show-me/references/format-selection.md) when available.

## How much code to show

- **Omit function bodies by default**, even for new files, short functions and tests. Show the relevant names, parameters, return types and dependencies. Include complete type definitions when their shape drives the decision.
- Use repo-relative paths and relevant `path:line` anchors for existing code. Identify additions, moves, merges, removals and cleanup explicitly. Show repeated changes once and name the affected locations and exceptions.
- Make conditions, side effects, ordering, failure and recovery visible. For authorization, payments, migrations, data deletion and production writes, spell out the exact conditions and safeguards.
- When exact syntax matters, show the smallest useful excerpt or a focused `diff` with real removed and proposed lines. If the user requests full code or a full diff, show it for the requested scope.

## Examples

See [six worked plans](references/examples.md) for examples of choosing the level of detail. Use fictional paths, code and commands in shareable examples.
