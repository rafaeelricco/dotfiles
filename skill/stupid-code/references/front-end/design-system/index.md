# Design system

Assumes: Tailwind v4 configured in CSS, the shared UI kit imported as `@ui/<module>`, Phosphor icons, and primitives
copied from shadcn.

Code owns current values. This reference owns intent. When they disagree, identify the bug and keep the code’s value until resolved.

## Stop and ask

- Ask before adding a value absent from the token stylesheet, even if a prototype uses it. Add the theme token before its utility.
- Prototype new UI first. Port only the selected variant, since unselected variants carry no requirement.

## Parts

- Tokens, color, type, layout, elevation, motion, states, icons → [foundations](foundations.md)
- A kit component: sizes, buttons, rows, fields, menus, dialog, banner, badges, empty and toast →
  [components](components.md)
