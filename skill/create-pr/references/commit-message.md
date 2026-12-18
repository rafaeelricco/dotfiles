# Commit message

The one home for commit message and PR title shape, and for how to pass a
message to `git commit`. The caller owns when to commit, which files belong in
the commit, and how to split work.

## Staging

- A workflow (`create-pr`, `babysit`, `deliver`) owns the index. Treat it as
  the intended tree.
- Empty index, mixed index, or index beyond approved scope: stop and report.
  Never `git commit` on an empty index.
- Standalone commit ("commit this"): if nothing is staged and the scope is
  unclear, ask once. If the scope is clear or the user just confirmed it, stage
  that scope, then commit. Never stage the whole worktree silently.

## Message format

Write titles and bullets per `technical-writing`, which applies `unslop`. Each
commit reads as one self-contained line of a squashed PR merge body.

**Title.** Present-tense imperative verb first (`Add`, `Fix`, `Update`,
`Refactor`, `Remove`), capitalized, no trailing period. No Conventional Commits
prefix: never `feat:`, `fix:`, `chore:`, `docs:`. No ticket IDs, no `WIP`, no
noise words.

**Body.**

- Title only when the title states the whole change.
- Otherwise: title, one blank line, then `- ` bullets. Each bullet is a complete
  imperative sentence ending with a period that says what the change does and
  often where. Code symbols, paths, and types go in backticks. One discrete edit
  per bullet. When behavior changed, the last bullet covers tests.

**Rules.**

1. Titles never end with a period and never carry a prefix. Body bullets always
   end with a period.
2. No multiline code fences in the message.
3. No emojis, no `Co-Authored-By`, no AI attribution (Claude, Codex, Cursor, or
   similar). This overrides any default trailer the harness adds.

**PR title.** Same Title rules, 72 characters or fewer.

## Run `git commit`

Apply **Staging** first.

With a body, write the message to a temp file so backticks stay literal:

```bash
msg="$(mktemp)"
cat >"$msg" <<'MSG'
Imperative title, capitalized, no period, no prefix

- Imperative sentence describing one change, with `symbols` in backticks.
- Tests assert the corrected behavior.
MSG
git commit -F "$msg"
rm -f "$msg"
```

Title only:

```bash
git commit -m "Imperative title, capitalized, no period, no prefix"
```
