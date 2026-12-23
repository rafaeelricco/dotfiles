# Edit a recording

The recording stays as it is. The edit is a list of what to keep, so any cut can be changed later.

## Cut

1. **Write down the words with their times.** Use a transcriber on this computer, for example `uvx --from openai-whisper whisper <file> --word_timestamps True --output_format json`. Its first run downloads a model, so ask first. Check names, numbers and every "not" by hand, and correct the times by step 2 of `sound.md`.
2. **Choose the takes.** Group the attempts at each sentence and keep the clearest complete one, not simply the last. Never join halves so that the speaker says something they did not say.
3. **Choose the pauses.** Look first at those over 0.45 s. Keep breaths, and pauses that carry feeling or come before the main point. Leave 0.06 to 0.12 s around the speech.
4. **Write `edit.json`**: `{ "file": "assets/raw.mp4", "keep": [[in, out], ...], "words": [{ "word", "start", "end" }, ...] }`, in seconds of the recording.
5. **Cut** with `film cut <dir>`. It moves each cut to a whole frame, refuses one that goes through a word, and writes `out/cut.mp4`, `out/words.json` with the new times, and `out/cut.srt`.
6. **Show the user** the text that is left and the text that is gone, with the length before and after. This is the script they approve.
7. In `film.json`, name `out/cut.mp4` under `clips` and as the `file` of `voice`, and `out/words.json` under `data`. From here the voice does not move.

## Picture

- Give each sentence one of three pictures: **face** full frame for a claim, a feeling and the ask at the end; **face small** in a circle or strip while a graphic explains; **picture alone** when it proves the words. In a one-minute explainer, come back to the full face every 5 to 20 seconds.
- Hide a seam only when it distracts: a closer crop of 8 to 15%, a graphic, or a cutaway. The change falls on the first frame of a word.
- The small face keeps one place and size for as long as a graphic stays.
- A graphic arrives on the noun it shows, within two frames, and stays until the thought ends.

## Captions

- Take the times from `out/words.json`. Show one to five words at a time, broken where the speaker breathes, in one fixed place that no face, graphic or app button covers. `sing` in `type.js` lights the word being spoken. Change lines on a whole frame and name those times, and each seam, in the film's `cuts`; without that both lines show on one frame.
- Captions are the quietest text in the frame. Animate the two or three words that matter in the whole film, not every line.

## Check

`film heard` compares the words of the finished film with the approved text. Read every name, number and "not" yourself. Then look at the six frames around each seam and measure the sound there for clicks.
