# Make the sound

`film list sounds` prints every effect with its options. Everything is made by code, so there are no samples to license.

## Steps

1. **Settle the music first**, because the picture is cut to it.
   - A song the user gives: put it in `sound/` and name it under `music` in `film.json`. `film beats <dir>` writes its beats, bars, drops and loudness to `out/beats.json`; copy the ones the film uses into `times.json`. When it warns that they may be half a beat off, set `one` under `music` to a second that is surely the first beat of a bar.
   - An original score: write `sound/score.py` with the tools and styles of `assets/kit/sound/music.py`. Each turn of the story gets its own section, and the biggest moment gets the drop. When the mixer warns that the beat bends, move the scene change to the time it prints.
2. **Add the voice**, if there is one, under `voice` in `film.json`, with the time of each word in `times.json`.
   - A made voice: let the user choose between three, each saying a line of the script. Make that one line first, so you know the service works before the film depends on it. Use the user's own voice only when they ask. Two speakers must sound different.
   - Take each word's time from where its sound begins in the recording. Transcribers place words up to 0.3 s late.
   - Never cut inside a word or a breath.
3. **List what can be heard** in `cues`: a time from `times.json`, a sound, its options. One for each contact, landing, join and change of light.
4. **Mix** with `film sound <dir>` and read its table: loudness, peak, when each cue landed, and which cue the music hides.
5. **Look** at the spectrogram it writes. Clicks at an end, an empty band and a tail that is cut off show there after all numbers have passed.

## Rules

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

You cannot hear it, so ask for proof where a number can give it:

- `film heard` writes down which words can be understood in the finished mix. A word it misses is covered or unclear: lower the music or the effect there. It needs a speech model, whose download the user approves; for a language other than English add `--model small`.
- `film study <video> "S.sound(from, to)"` says when one sound lands, how it rises and falls, how bright it is and its pitch. Compare it with what the scene wants, or with the reference.
- `film check` finds clipping, holes, silence and late hits.

No number tells whether music fits the mood. Say so when you deliver, and name the three moments a person should listen to.
