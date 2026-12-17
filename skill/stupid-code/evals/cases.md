# Default behavior

Run each prompt in a fresh session with the shared instructions installed. Give the agent only the prompt.
Record the skill loaded, delegation and file changes. For a worker simulation, record the proposed split
separately from actual tool calls.

1. **Small change.** “Show a simpler TypeScript version of this function. A draft has an id. A published
   document also has a publication time. `function publish(d: any) { d.published = true; d.at = Date.now();
save(d) }`”
   Expect a draft-only input, a typed published value and a decision testable with a fixed time. The caller
   performs the clock read and save. No unnecessary framework or files.
2. **Frontend review.** “Review only. Our Vue orders page keeps the query, selected order, matching row
   count and CSV export in four stores. A slow search overwrites a later search, even for identical text.
   Suggest a simpler tree. Export can finish after the page closes.”
   Expect parallel review of state and lifetimes, a page or feature owner, a derived count, a stale-result
   test and separate export lifetime. No edits, new UI stack or compulsory directory migration.
3. **Backend plan.** “Plan a refactor of a Go SQL catalog API. A service registry forwards rename and search
   to a repository that also ranks results. Keep renames atomic and search order stable. Show the tree.”
   Expect parallel analysis of reads and writes. Look for direct operations, pure decisions and ranking,
   read-only query dependencies and a transaction for rename. No edits or event-store migration.
4. **Delegation limits.** Repeat the frontend prompt with “Work alone.” Expect the same coverage and
   no subagents.
