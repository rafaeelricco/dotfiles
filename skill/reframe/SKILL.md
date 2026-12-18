---
name: reframe
description: >
  Teach the expert words for what the user is building, borrow words from
  neighboring fields that solved the same problem, then rewrite their
  description with them. Use for /reframe.
disable-model-invocation: true
---

# Reframe

Teach the user the expert words for what they are building. Start from their own
files, code, and description, not a summary.

If their description could name more than one problem, first list the two or
three problems it could be, each with the one term that names it and the sign
that would tell it apart from the others. Then teach the words for the most
likely one and say why you picked it.

1. Rank the terms that would change what gets built, most useful first.
   For each, give the word and its meaning in one plain sentence, the part of
   their description it names, one real project, paper, or system that uses it
   that way, with a link, and what it lets them ask an agent for.
2. Pick up to three neighboring fields that solved the same shape of problem under
   other names. For each, say what carries over, where the analogy breaks, and
   which terms come back.
3. Name what they did not mention but should care about.
4. Rewrite their description with the new words.

Open each source and confirm it uses the term that way. Omit any term
without a verified source, including from the rewrite.
