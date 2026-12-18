# No prose — enforce

Replace agent-facing rules that a check can enforce with the check, and delete
prose that restates the code.

## Inventory and classify

List every unstructured agent-facing file in scope: `AGENTS.md`, `CLAUDE.md`,
`.cursor/rules/**`, skill directories, and architecture or spec docs. Record
each file's byte size and the total before and after edits. Classify each
claim, not just each file, as one of:

- **Restates** code, types, package scripts, or a rule a linter or compiler already enforces.
- **Enforceable** by a type, typed API, lint, or test.
- **Judgment**: an irreducible call no check can make.

## Steps

1. **Delete** every claim that restates code or an existing check.
2. **Encode** each enforceable claim in scope as a type, a typed API, a lint
   whose error message names the replacement, or a test. Prove each new check
   fails on a real violation, then delete the replaced prose completely. Never
   leave duplicate prose beside the check.
3. **Keep guardrails** until real enforcing code exists and passes. Never
   delete an operational, runtime, or security rule based on a sketch for code
   you did not inspect or edit.
4. **Shrink root files.** Reduce always-loaded files such as `AGENTS.md` and
   `CLAUDE.md` to concise survivors no check can catch. Keep task-specific
   judgment calls in on-demand skills or path-scoped rules, not in always-loaded
   files.

If no prose survives, or a single short file keeps only concise guardrails no
check can encode, stop and reply briefly with no ablation section. When the
caller asked only for an audit across several docs, close with a one-line
pointer to `ablate` for the surviving prose.
