# Tailwind

Assumes: Tailwind v4 configured in CSS, with no Tailwind config file, and the UI kit imported as `@ui/<module>`, part
of it copied from shadcn.

- The token stylesheet's `@theme` block defines the tokens and makes each one a utility. An `@theme inline` block only
  maps the names the shadcn modules use onto those tokens ([alias table](design-system/foundations.md#tokens)); every other
  component uses the token names.
- Style with the semantic utilities the theme defines (`bg-surface`, `text-text-3`, `border-border`), never a primitive
  ramp (`bg-neutral-900`) or raw hex. Look a utility up in the stylesheet instead of guessing: one with no token
  behind it is a bug.
- Merge classes with `cn()` from `@ui/utils`, so the later of two conflicting utilities wins. List every custom name
  outside the color and font-family scales (`text-micro`, `rounded-field`) in its merge extension: an unlisted name is
  misread, so it drops an unrelated class or fails to override its own kind.
- The stylesheet holds only the design system: `@theme` tokens, custom variants, `@property`, `@keyframes`,
  `@layer base` resets, token overrides scoped by a data attribute (`[data-theme]`) and `@utility` primitives
  (`press`, `focus-ring`). Components are styled inline with utilities, so never add a class selector there, and never
  set a component property such as `box-shadow` from an attribute selector.

What each token is for: [design system](design-system/index.md).
