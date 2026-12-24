# High-signal thread reply

Same shape for any reviewer. Fill slots.

Post as a pull-request review-comment reply (`gh api .../replies`) when
the source is an inline thread. For a review-submission body or issue
comment, post the same template with `gh pr comment`. Resolve only when
a thread id exists. The reply is the filled template — a commit hash or
evidence plus one concrete sentence — and nothing else.

When the last comment in a known bot's thread is already babysit's own Fixed,
Disagree, Skip, or Already-fixed reply, resolve the thread without replying again.

Replace `<hash>` with the 7-char commit that fixed it. Omit the Fixed line only
when there is no commit (reply-only / already fixed on HEAD).

## Fixed

```text
Fixed in `<hash>`. <one concrete change that addresses this finding>.
```

Optional second sentence only if the fix is non-obvious (why this approach, or
what was _not_ changed). Never list files or test commands unless the finding
was about them.

## Disagree / wontfix

Resolve a known bot's thread after the reply, because the reply records the
reason and an open thread blocks readiness. Leave a thread with a human in it
open unless the user authorized resolving it.

```text
Not applying. <reason with evidence — code path, prior commit, or product intent>.
```

## Skip / not a bug

Not a reproduced functional bug (hypothesis, nit, hardening without a
firing path). Resolve after reply when a thread id exists.

```text
Skipping. <one line why it is not a reproduced bug>.
```

## Already fixed / outdated on HEAD

No new commit. Resolve after reply when the code on HEAD already addresses it.

```text
Already addressed on HEAD (`<hash>`). <one line pointing at the existing fix>.
```

If the fixing commit is unknown, drop the parenthetical hash and name the
symbol or behavior instead.
