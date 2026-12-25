# Make the sound

`film list sounds` prints every effect with its options. Everything is made by code, so there are no samples to license.

## Plan timing before building scenes

1. **Choose the timing source.** Preserve the speech edit when there is one. Fit the score and cues around its words. Otherwise use the song’s bars or plan the original score before timing moves. Skip music for silence, voice alone or effects alone.
   - A song the user gives: put it in `sound/` and name it under `music` in `film.json`. `film beats <dir>` writes its beats, bars, drops and loudness to `out/beats.json`; copy the ones the film uses into `times.json`. When it warns that they may be half a beat off, set `one` under `music` to a second that is surely the first beat of a bar.
   - An original score: write `sound/score.py` with the tools and styles of `assets/kit/sound/music.py`. Each turn of the story gets its own section, and the biggest moment gets the drop. If the mixer warns that the beat bends, adjust the score or a flexible scene boundary. Keep speech fixed.
2. **Add the voice**, if there is one, under `voice` in `film.json`, using `out/words.json` from `film cut` or the word times in `times.json` for new narration.
   - For a requested synthetic voice, get authorization before any external call or charge. For staged work offer three readings of one line before making the full track. Use the user's own voice only when they ask. Two speakers must sound different.
   - Take each word's time from where its sound begins in the recording. Transcribers place words up to 0.3 s late.
   - Never cut inside a word or a breath.

## Preview and final mix

For the moving preview, use the planned voice, music and representative effects. Run `film sound <dir>`, `film render <dir>` and `film join <dir>` on the preview project. A `--draft` render alone has no audio. For the final film repeat the mix with all cues and the final timing.

1. **List audible events** in `cues` with a time from the shared timeline, a sound and its options. Choose the contacts, landings, joins and changes of light that need emphasis.
2. **Mix** with `film sound <dir>` and read its table: loudness, peak, when each cue landed, and which cue the music hides.
3. **Look** at the spectrogram it writes. Clicks at an end, an empty band and a tail that is cut off show there after all numbers have passed.

## Mixing defaults

- The time of a cue is when the sound lands: the blow of a hit, the loudest moment of a whoosh. A whoosh that starts on the cut is heard after it.
- The mixer sets every effect against the music at its moment and lowers the music around it. Use `gain` only to move one from there, by 3 to 6 dB. About one effect a second is enough.
- One event is one cue. Two sounds on one frame hide each other, unless they are the layers of one hit.
- A sound that comes back gets a new take by itself. Set `seed` only to choose another one.
- A loop ends before the next downbeat, or the two downbeats sound as a stumble.
- The product's name and the line with the payoff each get their own dip in the music.
- Empty the last beat before a drop and leave only a swell in it. The hit is the music coming back.
- Low notes off the key beat against the bass. Effects follow the key of `score.py` by themselves; for a song from the user, write its `key` under `music`.
- Under a voice the music sits 8 to 12 dB lower, and effects step back too.
- Choose few families for a film. Text wants keys, ticks and soft thuds. An app wants taps, pops and clicks. Weight wants thuds, metal and breath. A song carries itself, with a swell or a hit where its sections meet.

## Check

Use measurements to check the mix. Distinguish these from listening.

- `film heard <video> <words.json>` compares the mix to a list of `[word, start, end]` entries in seconds. Check missed words for transcription errors before changing the mix. It needs a speech model, whose download the user approves; for a language other than English add `--model small`.
- `film study <video> "S.sound(from, to)"` says when one sound lands, how it rises and falls, how bright it is and its pitch. Compare it with what the scene wants, or with the reference.
- `film check` finds clipping, holes, silence and late hits.

No number tells whether music fits the mood. Say so when you deliver, and name the three moments a person should listen to.
