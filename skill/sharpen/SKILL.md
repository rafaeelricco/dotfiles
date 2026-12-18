---
name: "sharpen"
description: "Make a task deeper, not bigger, then rewrite the prompt. Use for /sharpen."
disable-model-invocation: true
---

# Sharpen

The user wants a deeper version of their task, not a bigger one. Before
rewriting it, do four things:

1. Say what a top professional in this field would do here that the user is not asking for.
2. Name the rawest material they would start from, instead of what has already been digested.
3. Name the specific methods and tools they would use.
4. Say what, other than you or the user, would show the result is right.

Then rewrite the prompt to ask for exactly that. Return the prompt and do not
start the task.

Have the rewritten prompt ask the agent to prototype any choice an experiment
can settle and to recommend an option based on what it observed. Leave product
and preference choices that no experiment can settle to the user.
