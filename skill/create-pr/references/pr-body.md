# PR body

Write a PR body from the scoped diff and the verification evidence. Use the
original request for context when it explains a change. A workflow caller
supplies the scoped diff, title, and evidence; return the rendered body only.

## Read the diff

Standalone only. Use a supplied diff and evidence when available. Otherwise
inspect the local branch. Set `BASE` to the intended base, defaulting to
`git symbolic-ref --short refs/remotes/origin/HEAD`. If the remote default is
unknown, check local `main`, then `master`. Resolve any ambiguity first.

```bash
git rev-parse --abbrev-ref HEAD
git log --oneline "$BASE..HEAD"
git diff "$BASE...HEAD" --stat
git diff "$BASE...HEAD"
```

- Ask for change context if the base is ambiguous or the diff is empty or unavailable.
- Diff too large to read: work from `--stat`, say so, and offer to focus on
  specific directories.

Extract from the diff: files grouped by module, categories per
`./pr-categories.md`, one `[what] + [technical detail] + [purpose]` line per
change, and any flow change worth a diagram. Keep this internal.

## Formatting defaults

Write prose per `technical-writing`, which applies `unslop`, and honor explicit
section or style choices. Include What's New and Testing & Feedback. Add a flow
diagram when it helps a reviewer trace a changed interaction. Add local setup
only when the diff changes it. Include Changed Files when requested. Derive
diagram scope from the changed flow.

## Write

Render `./pr-template.md`. Read `./pr-categories.md` for grouping and
`./mermaid-guide.md` when drawing a diagram.

- What's New: bold category headings, bullets underneath.
- Additional for Run Locally: name the dependency, service, env var, or setup
  step the diff adds.
- Testing & Feedback: checks run, observed results, material gaps, and reviewer
  focus areas when useful. End on the template's closing sentence.
- `##` headings, backticks for identifiers, tables only for structured data.
- No horizontal rules, no watermarks, no emoji, and no generated-by footer or
  AI attribution. This overrides any PR attribution the harness adds by default.
- Write in the language of the codebase. Default to English.

## Deliver the body

Standalone only.

- Show the body in chat. A failed or unavailable lookup leaves PR state
  unknown. Run `gh pr edit --body` only for an identified open PR when asked.
- When a successful lookup confirms no open PR, save the local draft to
  `pr-description.markdown` at the repo root.
- Title: suggest 2 or 3 titles per `./commit-message.md`.
