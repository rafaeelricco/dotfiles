---
name: blast-radius
description: >
  Find what a change could break outside its diff before it ships, and prove
  the one fact it is safe because of by running real code. Owns the proof
  ladder other skills use to rate a safety or bug claim. Use for "blast radius
  of X", "what could this break", or a small diff you do not trust.
requires: unslop arena
---

# Blast radius

Find what a change breaks somewhere else, before it ships. `how` says what the
code does and `why` says why it is shaped that way. This skill says what it
breaks elsewhere.

Listing callers is not the job; grep does that in a second. The job is the
breakage grep will not show.

## Proof ladder

A writeup that sounds right is worthless: it reads as convincing whether or not
it is true. For each fact a claim depends on, get it as far down this ladder as
is cheap, and say where it stopped.

1. You said so. Worthless on its own.
2. You pointed at the line: a real `path:line`, or the library's own source.
3. You showed the bad case cannot happen: you walked the failure step by step and it does not reach.
4. You ran it: a script or test that calls the real code and fails loudly if you are wrong.
5. You reproduced it in the running app.

Step 4 is usually one small script that imports the same library the app ships
and calls the exact function in question.

## Steps

1. **Read the change.** The diff, the symbols it adds, changes, and deletes, and
   what it now does differently, including what the diff does not spell out.
   Read the PR and its commits.
2. **Find the one fact it is safe because of.** Most changes that look risky are
   safe because of a single fact, such as "this call only drops cache entries
   that are already dead". If that fact holds, most risky cases clear at once.
   Spend your time here, not on a long list of maybes.
3. **Look where grep stops.** Read the source of the library you call, at its
   pinned version and any local patch. Work out when things run: microtasks,
   teardown, render order. Follow what a symbol search misses: JSON an API
   returns, a database column, a wire format, another language reading the
   same bytes, a feature flag, code three hops downstream.
4. **Rate each risk honestly.** Give it a real chance of happening and a real
   cost if it does. Keep confirmed risks and list the ones you cleared
   separately. Cite a real `path:line`. A search that finds nothing is still an
   answer. Never make up a caller or an API.
5. **Prove the one fact.** Write a script or test that runs the real code, run
   it, and paste what happened.
6. For a big or wide change, run the `arena` skill on the question. Different
   models catch different real bugs.

## Output

- **What it does**, including the part that is not obvious.
- **The one fact it is safe because of**, the ladder step it reached, and the
  proof. If you could not prove it, write "unproven".
- **Risks**: how each breaks, `path:line`, how likely and how bad, and how to
  check. Paste the proof for the ones that matter.
- **Cleared**: what you checked and why it is fine.
- **Before you merge**: the cheapest test or repro that catches the real bug,
  including the script you wrote.

Write it through the `unslop` skill and strip anything private before it goes
anywhere public.
