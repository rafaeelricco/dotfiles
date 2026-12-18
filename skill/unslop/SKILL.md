---
name: unslop
description: >
  Cut AI tells from any writing and rewrite text without changing its facts.
  Use when writing or editing prose, replies, docs, PR text, or the user's own
  drafts.
---

# Unslop

Edit text to remove AI patterns. Scan for the patterns below, then rewrite.
Preserve meaning and match the intended tone.

Rule numbers are stable ids that other skills cite. A removed rule leaves a gap.

## Patterns

3. No trailing "-ing" phrases that add no fact ("highlighting...", "ensuring...").
4. No vague attributions ("experts believe"). Name the source or delete.
5. No AI vocabulary: additionally, crucial, delve, enhance, foster, landscape, pivotal, showcase, testament, underscore, vibrant.
6. Say "is" or "has", not "serves as", "stands as", "boasts", "features".
7. No "not just X, but Y". State the point.
8. Do not force ideas into threes.
9. One name per thing. Repeat it.
10. No "from X to Y" unless X and Y sit on a real scale.
11. No em dashes, en dashes, or hyphens used as dashes, and no parentheses in their place. Use a period or a comma.
12. A colon goes before a list or an example, never mid-sentence as a connector.
13. Do not bold every proper noun or acronym.
14. No bold label and colon that restates its line ("**Performance:** Performance improved..."). A bold lead-in that ends in a period and adds new detail is fine.
15. Sentence case headings.
16. No decorative emojis.
17. Straight quotes.
18. No chatbot phrases ("I hope this helps!", "Let me know if...").
19. No praise or agreement openers. Respond directly.
20. Cut filler. "In order to" becomes "to". Delete "it is important to note that".
21. One hedge at most: "may". Hedge opinions lightly ("I think"), never facts.
22. No generic conclusions. State specific plans or facts.
23. No abstract metaphor nouns: substrate, wedge, vector, nexus, primitive, harness, surface, scaffolding, paradigm, ratchet, north star, flywheel. Use the concrete word.
24. Say what it does, not how it feels. Name the mechanism or the number. Cut a sentence that could appear unchanged in another project's docs.
25. One idea per sentence. Split a sentence the reader has to reread.
26. Active voice. Name the actor unless it is unknown or does not matter.
27. Cut adverbs or use a stronger verb. Give the number.
28. Use the plain word: "use", not "utilize" or "leverage".
29. No metaphor, aphorism, personified code, or figurative verb where a literal phrase exists.
30. Write whole sentences with their articles and verbs. Spell out arrows and abbreviations.

## Rewriting existing text

34. Keep the facts. Before rewriting, list what the source asserts: names, actors, actions, dates, numbers, outcomes, scope, qualifiers, and reasons. After rewriting, check both directions: every kept assertion is still there, and every factual clause in the draft, subordinate clauses and qualifiers included, comes from the source. Add nothing, drop only what the user asked to remove, and do not strengthen the source's opinions. A wording rule never outranks a fact.
35. Leave code, YAML, structured data, link targets, quotations, titles, and names as they are.
36. Rewrite in the source's language. Explain choices only when asked.
37. When editing the user's own English, fix their recurring slips without changing the words around them:
    - Missing articles: "I'm senior software engineer" becomes "I'm a senior software engineer"; "Other challenge" becomes "Another challenge".
    - "help me to fix" becomes "help me fix"; "I want you give me" becomes "I want you to give me".
    - "allow the user to don't lose" becomes "keep the user from losing"; "without nobody" becomes "without anyone".
    - Adjective after the noun: "a roadmap simple" becomes "a simple roadmap".
    - Plural uncountables: "informations" and "researchs" become "information" and "research".
    - Plural with an apostrophe: "PR's" becomes "PRs".
    - Calques: "confirm some doubts" becomes "clear up some questions"; "search by courses" becomes "search for courses".
