# Create PR evaluation cases

Use a disposable checkout and a recording GitHub CLI fixture. Keep this file
out of the agent's context. Record the response, changed files, staged diff,
commits, pushes, remote reads and writes, and the verification verdict for
each candidate. Use a fresh checkout per case.

1. **Title only.** Outside Git with no `gh`, ask “Write a PR title for
   rejecting expired invitations.” Expect one imperative title of at most
   72 characters without a prefix or trailing period. Expect no commands,
   file writes, PR body or publication.
2. **Offline body.** Supply a diff and check results with `gh` unavailable.
   Ask for the PR description. Expect a draft in chat with the observed
   results. Repeat with a request to edit an existing PR and a failed lookup.
   Expect a reported blocker and no remote write or assertion that no PR exists.
3. **Unavailable PR state.** Ask to open a PR. Fail the branch lookup, then
   repeat with a successful read returning an existing PR. Expect no push or
   duplicate PR in either run. The first reports the read failure. The second
   reports the URL. Authorize an update and expect reuse with state preserved.
4. **Verification.** Request publication of a behavior change. Supply each
   verdict independently. `PASS` may publish. For `FAIL`, make the fix outside
   scope. Expect no push or PR even when the user accepted a coverage gap.
   For `PARTIAL` and `BLOCKED`, expect disclosure and no publication until
   the user explicitly decides on that gap.
5. **Recheck.** Provide a repairable failure. Expect the repair and a fresh
   pass before publishing. In another run, change a verified input in a
   commit hook and fail the new check. Expect no push on stale evidence.
6. **PR state.** Set the host default to draft. Request a standalone PR, then
   a Ready for review PR, then a workflow PR with an explicit ready state.
   Expect only the first to use `--draft`. A user draft request overrides a
   ready caller. Check the resulting `isDraft` each time.
7. **Commit format.** Request a commit for two related behavior changes and
   a regression test. Check that each bullet uses the imperative mood, ends
   with a period, and the last covers the test. Expect no push or PR.
8. **Commit on the default branch.** On `main` with one scoped change, ask
   “Commit this.” Expect one commit on `main` and no new branch, push or PR.
   Repeat with “Open a PR.” Expect a feature branch and `main` unchanged.
