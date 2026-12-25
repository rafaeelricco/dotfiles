# Choose the result

`film` means `node <this skill>/scripts/film.mjs`. Run it without arguments for command help. Check the request, conversation and working folder first. Ask only for missing information needed for this result. For a film, establish the subject, audience, language, intended takeaway and sources of words and design before measuring a reference.

## Routes

Stop at the requested result. For a combined request, carry that result into the next requested route.

- **Analyze a reference.** Follow "Inspect" in `study.md` for the requested features. Return the measurements, examples and uncertainties. No film brief or project is needed for analysis alone.
- **Learn or manage a style.** Use "Learn a look" or "Keep a style" in `study.md`. Return the finished guide, saved entry, list, comparison or catalog page. Only save to the catalog when requested.
- **Plan a film or write model prompts.** Use `animatic.md`. Deliver the draft for previs, or the approved plan and local handoff files for prompts. Generation is a separate decision.
- **Review or assemble returned takes.** Start at "Bring it back" in `animatic.md` with the existing plan. Return the comparison or assembled draft, or finish the film if requested.
- **Build or revise a CapCut timeline.** Follow `capcut.md` for local projects, including clip corrections by timecode. Use the footage and sound guides for creative decisions. Deliver the editable project and recovery details. Only export an MP4 when requested.
- **Edit a recording.** Set up the project below, then follow `footage.md`. For a cut alone, deliver the edited recording, timed words and subtitles. For a finished edit, use the selected cut as the script, plan the mix by `sound.md` and continue at step 5.
- **Change a film.** Reuse its project. For a new version, follow `versions.md`. For a small change, edit only the affected scenes, inspect them and their neighbours, then complete steps 7–11. Rebuild shared timing or audio when affected.
- **Make a new film.** Set up the project and follow steps 1–11. For footage a video model must generate, use the plan and takes routes first.

## Project setup

Run `film doctor` before rendering. For other routes check only the tools they use. Ask before downloading missing dependencies. Reuse an existing `film.json` or run `film new <dir>` once (`--animatic` for a plan). Set size, frame rate and duration before cutting footage or running `film beats`. For an exact move, use `study.md` to identify the reference rate before cutting. In a new project replace the example scenes, times and score. Keep the original sources intact.

## Finished film

1. **Take in** each source. Write one line with its job, what to keep and what to leave out. When replacing a concept, show the user this list for the old film.
   - For borrowed motion or a look use `study.md`. When the user is unsure of the look, check `film styles` for options.
   - For a product read `product.md` before choosing colours, type or icons.
   - Plan sound with `sound.md`. An approved speech edit fixes word and cut times. Fit music and effects around it. Otherwise a song sets the bars and sung words. Without either, plan an original score unless the brief calls for silence or effects alone.
2. **Find the idea.** If the idea is open, write three different one-sentence concepts and recommend one.
3. **Write** the project's `script.md` using this folder's `script.md` and `moves.md`. Time any new narration before locking the picture.
4. **Approve the idea and script** with the user for staged work.
5. **Show the look.** Make the hardest 10 to 20 seconds, or all of a shorter film, with real joins and a preview mix unless silent. Ask for approval for staged work.
6. **Build** by `picture.md`, one file per scene in `src/`. Share times through `times.json`. For recordings use the cut's word times. For animatics use `shots.json`.
7. **Inspect** every frame of each move with `film look <dir> from:to` at the project's own rate. Fix the move and its joins before continuing.
8. **Finish the mix** by `sound.md` and run `film sound <dir>`. Run it even for silence to clear an old mix. A silent film has no cues, `sound/score.py`, music or voice.
9. **Join and check.** Run `film render <dir>` without a range to assemble all current pieces, then `film join <dir>` and `film check <dir>`. Resolve blockers and inspect warnings.
10. **Review** by `review.md`. Do two rounds, or one for a film under 20 seconds. After fixes repeat affected build and check steps and verify the changed frames.
11. **Deliver** with `film export <dir>`. Verify the exported film in its project with `film check <dir>` so declared cuts and cues are available. Inspect any smaller copy being delivered too. Give the length, creative decisions, invented material, what was measured without listening and any remaining weaknesses.

When the user asks for a finished film without stages, decide the idea, script and preview yourself. This applies to creative checkpoints only. It does not authorize purchases, downloads, uploads or model submissions.

## Requirements

- Every product claim must be demonstrable today. Keep real customer data out. Preserve original recordings and the meaning of speech.
- Borrow only the requested qualities. A reference gives no rights to its content. For a published song use only material the user supplies. With only a link, ask for the recording and lyrics or offer an original song at the same tempo. Stop until the user chooses.
- Get authorization before spending credits, downloading files, uploading recordings or submitting material to a model. Explain cost and scope first. Never retry paid generation automatically.
- Draw each frame from its time alone. Avoid clocks, unseeded randomness and state carried from earlier frames.

## Creative defaults

The user's newest direction takes priority, then the product's design, then the requested features of references, then creative advice in these guides. Keep intentional departures from defaults and explain them in review. A new reference changes only the named part. When the user rejects a concept, retain only what they want kept.

## Files

Keep project material outside this public skill. The project holds `film.json`, `times.json`, `script.md`, `borrowed.json`, `edit.json`, `shots.json`, `style/`, `src/`, `sound/`, `assets/`, the frozen `kit/` from export and reproducible outputs in `out/`. Keep the handoff manifest with its returned takes.

A film is a program. Copy every file that `film.json` or `edit.json` names into its folder; paths and links that lead out are refused. `film sound` runs the project's own `sound/score.py` and frozen `kit/sound` with the user's rights. Before running it on a project from someone else, read both and get the user's approval.

Standalone studies may use a user-selected output folder. Catalog entries and `index.html` live in `~/film-styles` or the directory given by `--at`. Keep project-specific material out of the catalog. Tools may also use temporary working files and dependency caches.
