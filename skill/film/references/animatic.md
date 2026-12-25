# Plan with boxes, make it real elsewhere

Use plain solids to settle the camera, positions and timing before making any footage. The CLI writes local files and never calls a model.

## Plan

Follow project setup in `flow-film.md` with `--animatic`. Reuse an existing plan without overwriting it.

1. **Take the look** from the user's reference videos, by "Learn a look" in `study.md`. Without any, write five sentences with numbers in `style/style.md`. Read `style.md` again before each new scene.
2. **Write the script** by `script.md`. Hard cuts are normal here, so "Becomes" may say "cut".
3. **Block the shots.** For a new plan replace the three examples in `shots.json` using the format at the top of `assets/kit/shots.js`. Make its end match `duration` in `film.json`.
   - One colour for each thing that matters, grey for the rest (`scenery`). Real sizes in metres, because the text gives them to the model.
   - Every shot has its lens in mm, the camera's height in metres, one clear path, what happens at which second, and its last picture. Take lens, lengths and movements from `style.md`.
   - Say it in numbers: not "slowly closer", but from 6.5 m to 5.6 m in 3 seconds.
   - A shape that boxes cannot tell, such as an animal or a crane, is a function in `src/film.js`.
4. **Look**: `film look <dir> start,middle,last` using seconds for the first, middle and last visible frames of each shot, then `film render <dir> --draft` for the whole as `out/draft.mp4`. Read the lens, not only the action: is the subject where the eye goes, does each cut change size or angle, is the screen direction kept.
5. **Show the draft.** For an animatic alone, deliver it here. Before preparing a handoff, get approval of the draft. Turn "a bit higher" into a number, change it, and say the number back.

## Hand off

1. Write in `shots.json` what boxes do not show: `is` for each thing and the place, `story`, `look`, `movement`, `sound`, `never`, and for each shot `frame`, `ends`, `light`, `sound`. `look` comes from `style.md`. Leave positions and sizes out of `frame`. The text estimates both from the plan, so check occlusion and framing against the draft.
2. For speech give `from` and `to` of each line and, in `how`, where the speaker breathes or waits.
3. Use the chosen model and its limits on seconds and pictures. Ask for missing choices and verify limits. Then `film handoff <dir> --seconds n --images n`. It names what is still empty, never ends a part inside a shot, and writes `out/handoff/`: `part-1.txt` and so on, `sheets.md`, and `handoff.json` with the pictures of each part in their order.
4. Compare subjects, screen positions, camera moves and timings with the approved draft, including crossings and reversals. For a prompt request deliver the local files here. List missing and omitted pictures. Stop before any model call.

## Generate only when requested

1. **Get approval first.** Identify the model, material to submit and price for the reference pictures. Wait for authorization before submitting or spending anything. Use only authorized subjects and sources.
2. **Make reference pictures** from `sheets.md` in the given order. Check consistency, plain backgrounds and a single subject where applicable. Save them under their assigned names. Rerun `film handoff` with the same limits to refresh the manifest. Show the pictures to the user.
3. **Quote the video cost and wait for approval** for one take of the hardest part. Send its text then its pictures in manifest order. Exclude the animatic and its stills. Treat a required motion reference as a separate, explicitly approved input.
4. Show the first take before quoting and getting approval for the remainder. Every retake needs fresh approval.

## Bring it back

1. Save each file in `assets/takes/` as `part-1 a.mp4` or `shot-3 b.mp4`.
2. `film takes <dir>` (add `--near <look.json>` when available) gives its length, each cut against the plan, the camera of each shot beside the one that was asked for, and what leaves the look. The sheet it makes has the plan on the left and the take on the right. The camera of a take is measured from the picture, so a crowd or a close subject can mislead it: the sheet decides.
3. Then watch every frame with `film sheet <video> from:to` for what no number sees: hands, faces that change, things that appear twice or vanish, letters, a grey studio ground.
   For a comparison alone, deliver the report and sheets here.
4. **Choose** for each shot the best take, and show the user. Name the files under `clips` in `film.json`, and in the shot write `"take": { "clip": "name", "from": 3.7 }`, the second of the clip where the shot begins. Shots without a take stay boxes, so the film can be watched from the first take on. `at` and `zoom` crop, as in `cover` of `footage.js`.
5. A shot whose take needs another length changes in `shots.json`, with all times after it, and `duration` in `film.json`.
6. For an assembled visual draft, run `film render <dir> --draft` and deliver it here. For a finished film, `film takes <dir> --sound` gathers what the chosen takes sound like in `assets/takes.wav`. If a file was made, name it in `film.json` under `voice` when somebody speaks in it, otherwise under `music`.
7. Continue at step 7 of `flow-film.md`, including the final mix in step 8.
