# Stupid code

Goal: the types describe the domain, so a reviewer can trust the code in one read.

- Domain rules, states, and valid transitions live in the data types, so
  invalid states are hard to write.
- The types are the contract across data, functions, and boundaries, instead
  of runtime checks scattered through the code.

## Steps

1. **Model the types**: real states, transitions, and the narrowest input for
   each function. Read `./references/types.md`.
2. **Parse at the edge**: outside data is checked once, into the precise type.
   Read `./references/edge.md`.
3. **Name things** for what they are. Read `./references/names.md`.
4. **Write flat functions** that handle every state. Read `./references/functions.md`.
5. **Reread the diff** as the reviewer. Every branch, check, and fallback must
   handle a real situation. A check for a state that shouldn't exist → fix the
   type and the check goes. That type is outside the task → keep the check and
   name the type as the cause; that helps the next person more than a quiet `if`.

## Rules

- These are lenses, not rules. If one doesn't fit, say why and move on.
- Use what the project already has for unions, absence, and errors.
- Only what is asked: no parameters, options, layers, or error handling nobody
  needs yet. Each is code to review, test, and keep consistent.
- Several designs work → pick the one with the fewest moving parts and checks,
  even if another is more general or more defensive.
