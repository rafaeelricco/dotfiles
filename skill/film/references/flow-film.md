# Make a film

`film` below means `node <this skill>/scripts/film.mjs`. Without arguments it lists every command.

## Needs

- `film doctor` passes. For anything missing it prints the one command that adds it.
- The context: what this film is about, for whom and in which language, what they should know or do at the end, and where its words and design can be read. Look in the request, the conversation and the working folder, and ask only for what none of them says.
- A song or voice the user has the right to use. Without one, write an original score and leave the voice out.

## Steps

1. **Take in** the context, then every other source, one line for each: its one job for this film, what to keep, what to leave out. When a film starts over, show the user this list for the old one.
   - A video to learn from, or a style kept from before: `study.md`.
   - A product: `product.md`, before any colour, typeface or icon is chosen.
   - A recording of someone speaking: `footage.md`. Its cut sets the times of everything else.
   - A song: `sound.md`, step 1. Its bars set the times.
2. **Find the idea.** Write three ideas of one sentence each that would give three different films. Recommend one.
3. **Write** `script.md` in the project, in the form `script.md` of this folder gives. Choose its moves and joins with `moves.md`.
4. **Ask** for approval of the idea and the script.
5. **Show the look**: `film new <dir>`, then make the hardest 10 to 20 seconds, or all of a shorter film, moving, with sound and real joins. Ask for approval. Stills hide bad joins.
6. **Build** scene after scene by `picture.md`: one file per scene in `src/`, all times in `times.json`, so picture and sound read the same numbers.
7. **Look** at every frame of every move with `film look <dir> from:to:60`, and fix it before the next scene.
8. **Add the sound** by `sound.md`. A silent film has no cues, no `sound/score.py`, and no music or voice in `film.json`.
9. **Join and check** with `film render`, `film join` and `film check`. Fix what it finds. It cannot judge a join.
10. **Review** by `review.md`: two rounds, or one for a film under 20 seconds.
11. **Deliver** with `film export`. Give the length, what was measured but not heard, what is invented, and what is still weak.

When the user asked for the finished film and not for stages, do the work of steps 4 and 5 without asking: decide, go on, and say in step 11 what you decided.

To change a delivered film, edit the scenes the user's words touch, then do steps 7 to 11 for those scenes and their neighbours. For another look, opening, length or frame shape, follow `versions.md`.

## Rules

- When sources disagree, the user's newest words win, then the product's own design, then the references, then this skill.
- A new reference changes the part the user names. When they turn the film down and give new ones, the old concept goes, except for what they want kept.
- Every claim is true today and can be shown.
- A reference serves the context and never replaces it. Take the parts the user named, as close as they asked; its pictures, words, logos and music are not yours.
- Never write out the lyrics of a published song or copy its recording. Use what the user supplies, or write a new song at the same tempo.
- Ask before anything that costs credits, downloads a file or uploads a recording. A paid generation is never repeated as a retry.
- A frame depends only on its time: no clock, no unseeded chance, nothing remembered from the frame before. Anything else shows as a jump where parts are joined.
- Films, footage, voices and pictures stay in the project, never in this skill's folder, which is public.

## Writes

The project folder only: `film.json`, `times.json`, `script.md`, `borrowed.json`, `edit.json`, `src/`, `sound/`, `assets/`, and `out/` for everything that can be made again.
