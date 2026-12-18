# Taste

The `record` job: save a site's look to the catalog, list it, or apply it.

A taste is one recorded site in `<skill>/catalog/<name>/` (`<skill>` is the `ui` skill's folder). It is inspiration, never a copy:
a build takes its structure, rhythm, tokens and motion, never its text, logos, pictures or code.
`catalog/` is git-ignored, so recorded sites stay on this machine. Each record also writes
`design-system.txt`, a single-file reference for building in its look (`taste/design-system.md`).

| Ask                              | Do                                          |
| -------------------------------- | ------------------------------------------- |
| a URL (`as <name>` optional)     | `taste/record.md`                           |
| list, or find a section / motion | read `catalog/catalog.json`, answer from it |
| apply a taste to a project       | `taste/apply.md`                            |

The site, design, section, motion and catalog JSON files follow their schemas in `schemas/`, checked with the validator in
`taste/record.md` step 5. A field the schema lacks is not written. A measured value the
schema lets be `null` (a colour, a size, a font source, a crop) is `null` when nothing shows it,
with a `why` beside it.
