---
name: catch-up
description: >
  Catch the user up on what changed in this chat since their last message, in
  plain words and small visuals, and list every item waiting on them with what
  they need to decide it from the reply alone. Use for /catch-up.
disable-model-invocation: true
---

# Catch up

Catch the user up on what changed in this chat since the last message they
wrote before `/catch-up`, and help them understand each change, not only where
it stands. Then lay out every call waiting on them so they can make it from the
reply alone. Notifications and subagent results are not their messages. Assume
the user remembers their last message and nothing after it.

Use plain words and short sentences, like one person catching up another. Say
what changed for the user, not how you did it: "the tests pass", not "CI is
green". Leave out hashes, file paths, commands, build numbers, and test counts
unless the user needs one to act. Call each PR, branch, or agent by a name the
user would know. If a fact needs context to make sense, give the context or
leave the fact out.

## Gather what changed

Keep this turn read-only: do not change code, start an app or a job, or post
anything. Collect your own work since that message, reports from subagents,
and messages from anyone else in this chat. Check the current state of each PR,
CI run, or agent this chat touched. Check each number you will show against the
facts it comes from, and say so when you correct one.

An action item is a call or step only the user can take: a product choice, an
approval, an irreversible action, or access you lack. Include any still waiting
on the user, even one raised before their last message. Work you can still do
yourself is not an action item. Never make up a call to fill the reply.

One call can cover many items, such as each PR in a set awaiting merge. For
each item, collect its link, what it changes for users, the evidence behind
your pick, its risk, and your pick. Write "unknown" for a fact the call needs
that you do not know.

## Write the reply

1. Open with one short sentence that names what waits on the user, or says
   nothing does. If nothing happened and nothing waits, say so and stop.
2. Show what happened, pictures first: the screenshots and videos the work
   produced, then any diagram that explains a change. Then one short bullet per
   thing the user asked for: what came of it, and whether it is done, still
   running, failed, or not checked. Write each line the way you would say it
   aloud: "Search was slow from a missing index", not "Search review: done".
   Name any bug found and fixed on the way. Never mark something done that
   still waits on the user. Keep this part under 100 words, not counting
   pictures. Then name in one line any work left that you can do yourself.
3. List the action items. Ask the call the user owns (merge, approve, pick) and
   give your pick, including anything that must happen first and anything that
   cannot be undone. A call about one item is one bullet: the call, your pick,
   what it changes for users, the evidence, and its risk. When items share a
   call, write the call and pick once, then one bullet per item, riskiest
   first. Give each item's risk even when it is low. For a call between
   options, give each option's gain and cost instead of a risk line.

Spend words on the calls, not the story: about 30 words per item. Never cut
items or shrink them to save words. A link can add depth, but the reply alone
must be enough to decide.

## Visuals

A visual is a picture: a screenshot, a video, a Mermaid diagram, a chart, or a
generated image. A Markdown table is not a visual. Draw when a picture is easier
to grasp than sentences: how a system works, a PR stack with each PR's state, a
before and after, options side by side. Never draw a status list or boxes with
nothing connecting them. Keep each visual to at most six boxes of at most eight
words. Never invent a number or draw a screen you did not capture. If a visible
change has no screenshot, say "No screenshot yet" and describe what changed.
