# Skills

Skills in this folder, grouped by when you reach for them.

- **Starts** says who loads the skill. `auto` means the agent can load it from its description or you can type `/name`. `/name` means only you can start it.
- **Requires** lists the skills the installer adds with it.

## Understand code and context

| Skill                         | Use it when                                                                                                                         | Starts  | Requires         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------- |
| [how](how/SKILL.md)           | You need to know how code works now: its architecture, its runtime flow, or which package should own new code.                      | `auto`  |                  |
| [why](why/SKILL.md)           | You need to know why code has its shape: a design choice, where a number came from, or a regression.                                | `auto`  |                  |
| [teach](teach/SKILL.md)       | You want to understand and remember a change, a subsystem, or a topic, or to study for an exam or interview. Not for quick lookups. | `auto`  | how, why, unslop |
| [recall](recall/SKILL.md)     | You start or resume work. It builds a brief from your chat history, the repository state, user reports, past fixes, and incidents.  | `auto`  |                  |
| [catch-up](catch-up/SKILL.md) | You come back to a chat. It lists what changed since your last message and every item that waits on you.                            | `/name` |                  |
| [bro](bro/SKILL.md)           | The last reply had too much jargon. It restates the reply in plain words.                                                           | `/name` |                  |

## Shape the task

| Skill                                           | Use it when                                                                                                                                       | Starts  | Requires  |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | --------- |
| [in-your-own-words](in-your-own-words/SKILL.md) | You want the agent to restate your goal and your problem before it starts. Other skills also call it.                                             | `auto`  |           |
| [sharpen](sharpen/SKILL.md)                     | A task needs more depth, not more scope. It rewrites the prompt.                                                                                  | `/name` |           |
| [reframe](reframe/SKILL.md)                     | You lack the expert words for what you build. It teaches them, borrows words from neighboring fields, and rewrites your description.              | `/name` |           |
| [figure-it-out](figure-it-out/SKILL.md)         | No narrower skill fits a large migration, a multi-part change, or work a human reviews later. It writes an auditable playbook and logs decisions. | `auto`  | architect |

## Design and build

| Skill                               | Use it when                                                                                                                                                                             | Starts | Requires |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- |
| [architect](architect/SKILL.md)     | Non-trivial work where jumping to code would lock in the wrong shape. It traces the systems involved, sketches two shapes, and picks the simpler one, or runs arena for a large design. | `auto` | arena    |
| [stupid-code](stupid-code/SKILL.md) | You write, debug, refactor, or review application code in any language. It applies type-safe functional programming and the frontend, backend, `@lib`, and `@ui` conventions.           | `auto` |          |
| [ui](ui/SKILL.md)                   | You build or review motion, gestures, UI components, a landing page, Expo, or Swift code, or you pick a UI library.                                                                     | `auto` |          |
| [film](film/SKILL.md)               | You want a finished video: a launch film, an ad, a lyric video, or edits to your own footage. Also a catalog of video styles, or a 3D animatic with prompts for a video model.          | `auto` |          |
| [arena](arena/SKILL.md)             | One attempt at a non-trivial artifact or design would lock in the wrong shape. N candidates run in parallel, and the best parts merge into one base.                                    | `auto` |          |
| [swarm](swarm/SKILL.md)             | You want parallel coverage, races, gauntlets, or exploration. N workers run in parallel and return one report.                                                                          | `auto` |          |

## Check a change

| Skill                                 | Use it when                                                                                                                                                | Starts  | Requires          |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------- |
| [verify](verify/SKILL.md)             | You need proof that a change meets its requirements. It runs real-interface checks and the affected regression suites.                                     | `auto`  |                   |
| [blast-radius](blast-radius/SKILL.md) | You do not trust a small diff. It finds what the change could break outside the diff and proves the safety claim by running real code.                     | `auto`  | unslop, arena     |
| [interrogate](interrogate/SKILL.md)   | You want an adversarial review of a change, a plan, or a design, or you are about to open a PR. Only findings that a run proves survive.                   | `auto`  | in-your-own-words |
| [no-comments](no-comments/SKILL.md)   | Code goes to review soon. A fresh reviewer deletes comments, fixes the accepted findings, and offers types, tests, or lints for what the comments claimed. | `/name` | architect, why    |

## Ship a change

| Skill                           | Use it when                                                                                                                                                                                                    | Starts  | Requires                                                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------- |
| [create-pr](create-pr/SKILL.md) | You commit, write a commit message, PR title, or PR description, or want a PR opened from local changes. Titles use the imperative mood, with no `feat:` or `fix:` prefix and no Co-Authored-By or AI trailer. | `auto`  | verify, interrogate, technical-writing                              |
| [babysit](babysit/SKILL.md)     | A PR is open. It resolves review comments, fixes CI and conflicts, and stops when the PR is merge-ready or needs outside action. It never merges.                                                              | `auto`  | verify, create-pr, blast-radius                                     |
| [deliver](deliver/SKILL.md)     | You want a PR ready for manual merge. Use `--auto-merge` to merge after checks and reviews pass, or `--draft` to stop at publication.                                                                          | `/name` | create-pr, babysit, verify, architect, stupid-code, ui, no-comments |

## Write prose

| Skill                                           | Use it when                                                                                                                                              | Starts  | Requires |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------- |
| [unslop](unslop/SKILL.md)                       | You write or edit any prose, including your own drafts. It cuts AI tells and keeps the facts.                                                            | `auto`  |          |
| [technical-writing](technical-writing/SKILL.md) | You write or review docs, RFCs, READMEs, PR descriptions, commit messages, or a SPEC.md.                                                                 | `auto`  | unslop   |
| [no-prose](no-prose/SKILL.md)                   | You audit agent-facing prose, such as skills, AGENTS.md, or CLAUDE.md. It moves checkable rules into code, types, lints, or tests and shortens the rest. | `/name` |          |

## Fetch content

| Skill                                       | Use it when                                                                                                               | Starts  | Requires |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------- | -------- |
| [youtube-content](youtube-content/SKILL.md) | You want a YouTube video summarized, transcribed, or reformatted, or a list of videos saved as a local transcript corpus. | `auto`  |          |
| [x-tweet-fetcher](x-tweet-fetcher/SKILL.md) | You want tweets, replies, timelines, searches, Lists, or Articles from X without a login or an API key.                   | `/name` |          |
