---
name: taste
description: "Site recorder and taste catalog for the ui skill. Called by ui's record and page jobs; not user-invoked."
user-invocable: false
---

# Taste

A taste is one recorded site in `<skill>/catalog/<name>/`. It is inspiration, never a copy:
a build takes its structure, rhythm, tokens and motion, never its text, logos, pictures or code.
`catalog/` is git-ignored, so recorded sites stay on this machine. Each record also writes
`design-system.txt`, a single-file reference for building in its look (`references/design-system.md`).

| Ask                              | Do                                          |
| -------------------------------- | ------------------------------------------- |
| a URL (`as <name>` optional)     | `references/record.md`                      |
| list, or find a section / motion | read `catalog/catalog.json`, answer from it |
| apply a taste to a project       | `references/apply.md`                       |

Every file written follows its schema in `schemas/`, checked with the validator in
`references/record.md` step 5. A field the schema lacks is not written. A measured value the
schema lets be `null` (a colour, a size, a font source, a crop) is `null` when nothing shows it,
with a `why` beside it.
