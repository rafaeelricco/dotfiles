# Compress — extract

Move rules a script can decide out of the text and into scripts. The behavior stays;
its home changes. A model runs prose rules unevenly; a script runs them the same way
every time and can be tested.

Work list: the audit's "program in prose" findings. Running alone, sort the target with
`./flow-audit.md` "Test each line" first.

## Draft

For each group of rules that share an input:

1. **Script.** One job, named for what it decides. Its docstring states input, output,
   and the error shape. Extend a script the target already has before adding one.
2. **Tests.** One per rule moved, named for the rule. A fact only code can hold (an API
   quirk, a constant, an edge case) gets its own test: once the sentence is gone, the
   test is the only record of it.
3. **Text.** The step keeps one line: run the script, and what to do with its answer.

Judgment stays in the text. When a rule mixes both, the model reads the source and
reports a plain fact; the script decides from the fact.

Scripts and their tests live in the target's `scripts/`. A change outside the dir, such
as replacing a repo test that pins a sentence, is proposed, never written.

## Even-behavior

Every rule in the removed text is held by a passing test, or listed as dropped with its
reason. Then cut's check on the copy.

## Report

1. Each script: what it decides, the rules moved, the tests.
2. Each sentence removed → the test that now holds it.
3. Left in the text on purpose (judgment).
