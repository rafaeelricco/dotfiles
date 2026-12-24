# gh recipes for babysit

`OWNER/REPO` is always the **base** repo. On a fork PR the head repo is the
contributor's fork and holds no Actions runs.

## Resolve the PR

```bash
gh pr view --json number,url,state,isDraft,mergedAt,closedAt,headRefName,headRefOid,baseRefName,mergeable,mergeStateStatus,reviewDecision
```

No positional argument resolves the PR from the current branch.

## Review snapshot

Run the installed skill's read-only helper with Python 3.9+ and authenticated
`gh`. Resolve `BABYSIT` to the directory containing babysit's `SKILL.md`.

```bash
python3 "$BABYSIT/scripts/review_state.py" OWNER/REPO NUMBER
```

Use only a successful read matching the checked `head`. An error, missing
data or changed head means **unknown**. Retry or use an equivalent complete
read before acting. Never substitute an empty list.

- `threads` contains published inline comments, including resolved threads
  for review deltas. `unresolved` lists all open thread IDs, for
  validation and the merge gate. `active` leaves out the outdated ones.
- `reviews` and `comments` contain published review submissions and PR issue
  comments. Use source `id`, `url`, `author.login`, `authorAssociation` and
  `route` for validation and routing.

## Checks

```bash
gh pr checks N --json name,state,bucket,link,workflow
```

`gh pr checks` can exit non-zero for pending or failing checks. Read its
returned JSON and diagnostics before deciding whether the status read failed.

Use **Watch** in `./flow-babysit.md` for pending work and continuation.

## Failed job logs

```bash
# 1. runs for the head SHA
gh api "repos/OWNER/REPO/actions/runs?head_sha=SHA&per_page=100" --paginate \
  --jq '.workflow_runs[] | {id,name,status,conclusion,run_attempt,html_url}'

# 2. failed jobs in a run — including runs still in_progress
gh api "repos/OWNER/REPO/actions/runs/RUN_ID/jobs?per_page=100" --paginate \
  --jq '.jobs[] | select(.conclusion=="failure" or .conclusion=="timed_out" or .conclusion=="startup_failure") | {id,name,conclusion,html_url}'

# 3. that job's log, as plain text
gh api repos/OWNER/REPO/actions/jobs/JOB_ID/logs > /tmp/babysit-job-JOB_ID.log
```

`--paginate` matters: a matrix build exceeds one page of 100 jobs.

## Rerun budget

```bash
python3 "$BABYSIT/scripts/review_state.py" OWNER/REPO NUMBER --reruns
```

Require a successful read on the current `head`, the finished failed run in
`attempts`, and positive `remaining`. Rerun one workflow at a time with
`gh run rerun RUN_ID --failed --repo OWNER/REPO`. Wait for its attempt to
advance before spending another slot, since the first request may still be
propagating.

## Reply and resolve

```bash
gh api repos/OWNER/REPO/pulls/N/comments/COMMENT_ID/replies -f body='...'
gh pr comment N --body '...'
gh api graphql -f query='mutation($id:ID!){resolveReviewThread(input:{threadId:$id}){thread{isResolved}}}' -F id=THREAD_ID
```

`THREAD_ID` is the thread node `id` from the GraphQL query, not a comment id.
`COMMENT_ID` is the `databaseId` of the thread's first comment: the replies
endpoint accepts a top-level review comment, not a reply.

## Re-request a reviewer

```bash
gh pr comment N --body-file /tmp/babysit-rerequest-N-LOGIN.md  # known bot — filled review-prompt.md, one file per bot; LOGIN without `[bot]`, which zsh globs
gh pr edit N --add-reviewer LOGIN                              # human — confirmed only
```

One comment per bot in the re-request set (distinct logins).

Claude's `<mention-line>` comes from the repo. Find the workflow that runs
`anthropics/claude-code-action` with a review prompt:

```bash
grep -l 'anthropics/claude-code-action' .github/workflows/*.y*ml
```

- Its `on:` includes `pull_request: synchronize` → the push already re-requests; post nothing.
- Its `if:` matches a comment phrase (`startsWith(github.event.comment.body, '/pr-review')`) → that phrase is the
  mention-line, and it opens the comment.
- Neither → report only. A bare `@claude` usually wakes a Q&A workflow, not a review.
