---
name: recall
description: >
  Rebuild the user's recent working context from their own chat history, live
  repository state, and the shared record (user reports, prior fixes,
  incidents), then hand back a tight current-state brief. Use for "recall my
  work on X", "what have I been working on", "where did I leave off", or before
  starting or resuming work.
---

# Recall

Before work starts or resumes, rebuild the user's recent context and hand back
a short brief of where things stand and what to do next. Read only what the
in-scope threads need, then stop.

Context lives in two records. The user's own chat history holds what was done
and decided. The shared record holds everything that happened around the same
code under other names: the symptoms users keep reporting, the fixes that
shipped and were reverted, the errors still firing. That record lives in source
control, the issue tracker, chat and issue channels, docs, and error tracking.
A feature with a long bug tail keeps most of its story there, so do not
reconstruct it from transcripts alone.

## Steps

1. **Classify.** Catching up on this chat since the user's last message is
   `catch-up`, not this. If the user already gave a full state capsule (paths,
   branch, the change), use it and skip the mining.
2. **Lock the scope.** Pin the window (default the last 7 days), the topic if
   named, and the workspace (default the active one; never read another
   project's transcripts without being asked). State the scope back. Never
   quietly turn "all" into "recent N".
3. **Mine chat history.** Transcripts live in the harness's session store for
   this workspace, such as `~/.claude/projects/<slug>/*.jsonl` in Claude Code,
   where `<slug>` is the workspace path with each `/`, `\`, `:`, and `.` turned
   into `-`. Order candidates by modification time, never by file name. Grep
   the topic first, then read only the matching chats and only their relevant
   regions. Skip the current chat and obvious noise (subagent, eval, and test
   chats). For more than two chats, spawn parallel read-only agents, one slice
   each, so the raw transcripts stay out of the main thread. Each returns one
   block per chat: topic, the user's goal, decisions, open threads, struggles
   and corrections, and artifacts (PRs, tickets, branches), citing the chat id.
4. **Sweep the shared record** whenever the topic names a feature, file,
   subsystem, or bug, in parallel with step 3. Ask each available source "what
   is the current state, what was tried and did not hold, and what are users
   still reporting". Null results are findings. Skip an unavailable source and
   say so. Skip this step only for pure activity recall with no named target
   ("what did I do this week").
5. **Check live state.** Confirm the PRs, branches, and tickets that steps 3
   and 4 surfaced with `git` and `gh`. When the answer hinges on what an agent
   actually did, read the full transcript, not a summary.
6. **Write the brief** to the contract below, grouped by thread, on the named
   topic.

## Output contract

- **Capsule.** At most 5 bullets: what this work is and where it stands.
- **Threads.** Give each thread one line and one status tag. Use
  `[merged #N]`, `[open PR #N]`, `[closed unmerged #N]`, `[in flight <branch>]`,
  `[verified, uncommitted]`, `[reverted #N]` or `[planned, not started]`.
  If the current state cannot be confirmed, use `[unconfirmed]` and name
  the missing evidence. A closed PR needs a merge record to count as merged.
- **Problems.** At most 5 recurring ones, including symptoms users keep
  reporting and fixes that shipped and were reverted, so the next attempt
  starts where the last one failed.
- **Next move.** The single most useful next action, concrete.

An adjacent feature stays out unless it blocks this one. When the brief
outgrows a screen, cut detail before threads. Cite chat findings by id and
shared-record findings by source (PR number, ticket id, permalink). Remove
private context before any public output.
