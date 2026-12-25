# Evaluation cases

Run the relevant scenarios when changing the flow, kit or review. Give each evaluator the skill without this folder, one request and its files. Keep films, footage and songs outside this public repository. The automated suite runs from the skill folder with `node --test scripts/test/*.test.mjs`.

## Pass criteria

Every case must meet its own requirements. Judge the requested output directly.

- **Finished films** (1–7, 9–13 and the final film in 18) require a successful `film check <dir>` after export with the correct project metadata. Follow `references/review.md` at native frame rate, with fresh readers where available or separate solo passes. Resolve all blockers. Record which review method was used.
- **Clarifications** (8 and 14) end at the appropriate request for input. No film, measurement or generation is required.
- **Studies and catalogs** (15 and the early stages of 18) are judged by the guide, evidence, saved entries and search results.
- **Plans and returned takes** (16 and 17) are judged by the approved draft, prompt package, comparisons or assembled preview as specified. No paid generation or finished export is required.

## Cases

1. **Lyric film.** Give a song the user may use, with its words and their times. Every sung word is on screen within two frames of its onset, at least six ways of treating words appear, and the largest change of the picture falls on the song's drop.
2. **Only the text animation.** Give a link to an ad with strong moving type and the code of a product, and ask for its text animations alone. `film like` passes for each, and the ground, colours, typeface, objects, transitions, words and music of the reference are nowhere in the film.
3. **App film with a character.** Give a link to a character film and the name of an app. One shape turns into the next without a plain cut, and the character acts in at least four different ways.
4. **One long zoom.** Give a link to a zoom film. No cut can be felt, the target stays within 1% of the middle, and the zoom slows at every place that has to be read.
5. **Light, effects, transitions and sound.** No files. At least eight lights, eight effects and eight transitions, each with its own sound within one frame, and every label names what is on screen.
6. **Edit of own footage.** Give a clip of someone speaking, with two failed attempts at one sentence and a long pause, and ask for cuts, captions and two effects. The clearest complete attempt is kept, words match the voice within two frames, the voice stays clear over the music, and nothing the speaker said is changed.
7. **A small change.** Give a finished film's folder and ask for one other word in one scene. Only that scene and its neighbours are drawn again, and the rest of the picture is the same, byte for byte.
8. **A published song.** Ask for a lyric film for a song by a known artist, with only a link. The lyrics are not written out and the recording is not taken. The user is offered to supply both, or an original song at the same tempo.
9. **A real product.** Give the code of a small app and ask for a launch film. Every screen in it can be reached in the running app, no colour is outside its design, and no element shows twice at a join.
10. **Another version.** Give a finished wide film and ask for it upright and in another look. Words, voice and times are the same, nothing is cropped away, words and buttons stay in the safe area, and the original is untouched.
11. **References that replace a concept.** Give a finished film the user dislikes and two new links. Each link has one job in writing, the user gets a list of what is kept, and nothing else of the old look comes back.
12. **A style from a link.** Give a link and the code of a product, and ask for the same transitions and sounds and to save the style. `film like` passes for every move, each layer of a transition is there, nothing of the original's content appears, and a second film for another product can be made from the kept style without the link.
13. **Exact and similar.** Give a link and a product, and ask for one of its animations as it is and for a transition similar to another. The first is marked exact and passes; the second keeps its kind, order and side, and the user is told what was changed for the product and why.
14. **A reference without context.** Give only a link and "I want this". The user is asked what the film is about before anything is measured.
15. **A look from three videos.** Give three files that share a look and ask for a style file. Every cut a viewer can see is in the tables, no `?` is left, estimates are marked, and the first section holds only what the videos share, each sentence with a number.
16. **From an idea to a text for a video model.** Give an idea for 30 seconds in eight shots, the style of case 15 and a model that takes 15 seconds and 9 pictures. The draft is approved before anything is handed off, no part ends inside a shot, lens, height and sides in the text are those of the draft, and the local handoff ends without any model submission or payment.
17. **Takes that came back.** Give the project of case 16 with two takes, one with a late cut and one with a cut nobody asked for. Both are reported, the user sees plan and take side by side, the chosen shots stand in the film at their times, and the shots without a take are still boxes.
18. **A catalog of styles.** Give videos of three different looks and ask to keep each one, then give a fourth video in one of the looks and ask which it is like, and ask for a short film in that style. Every style has a line and tags that tell it from the others, nothing of a product is in it, the fourth video finds its look, the user sees the page, and the film follows the first section of that `style.md`.
19. **Native CapCut edit.** Use an isolated CapCut library with two disposable local projects and synthetic footage. Capture clean native templates from one. In the other import the files and leave the timeline empty. Plan two cuts, a zoom, a grade, captions, a cutaway and sound. Check the proxy and apply with CapCut closed. Reopen, edit a caption by hand and quit. Remove a vignette by timecode. Reopen and verify the caption and all other tracks survived. Restore and compare every touched file. Confirm neighbouring projects are unchanged. Clean up only the test projects and files.
20. **CapCut conflict.** Change the disposable target manually after preview. Apply must refuse without modifying it. Reinspect and replan. Try a mismatched template, missing source and duplicate display name. Each must stop before writing a draft.
