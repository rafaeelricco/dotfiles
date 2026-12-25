# Build the picture

`film list` prints everything the kit offers, with the numbers each part takes. Look there before you write a shader or a curve. `assets/kit/stage.js` explains the drawing calls at its top, `main.js` the fields of `film.json`.

| For                                                     | Use                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| how a word comes, leaves and reacts                     | `type.js`                                                                    |
| a whole line, and the next line growing out of it       | `phrases.js`                                                                 |
| what letters are made of: metal, glass, ink, neon       | `face.js`                                                                    |
| grounds, skies, clouds of dots                          | `paint.js`                                                                   |
| lamps that switch on, fail, flicker, burn out           | `light.js`                                                                   |
| the lens over the whole frame                           | `fx.js`                                                                      |
| a change of scene                                       | `transitions.js`                                                             |
| the camera: flights, speed through a cut, into a window | `camera.js`                                                                  |
| phones, windows, controls, charts, numbers that change  | `ui.js`, imported as `* as U`: `phrases.js` has a `glide` and a `follow` too |
| solid things in a room, letters in 3D                   | `world.js`, with `most: 128` returned by the film                            |
| the user's own footage                                  | `clips` in `film.json`, then `footage.js`                                    |
| a whole film planned with boxes                         | `shots.json`, drawn by `animatic.js`: see `animatic.md`                      |

Build a scene in this order: the large shapes and the camera, the timing, the light, the words, the small things. If it does not work as grey boxes, light will not save it.

## Movement

Use these creative defaults where the brief, product and chosen reference leave room. Check legibility, continuity and timing in every case.

- A thing arrives at full speed and takes long to rest (`settle`). It leaves slowly at first (`leave`). Cut where both are fastest, along one axis, and a hard cut reads as one gesture.
- Where speech leaves room, aim to end a move on the beat. Start it about 70% of a beat earlier; the rest of the beat is stillness, which is what lets the eye read it.
- For a lively hold, push the camera 1 to 3% a second (`live`), move light or animate a small detail. Keep a deliberate pause or locked shot still.
- One thing leads and the others follow 2 to 6 frames apart.
- Change size, distance and zoom by ratio: `ex(a, b, t)`. A long zoom slows down at each place worth seeing, rushes between them, and keeps its target in the exact middle.
- Blur comes from real speed, so a thing that has to stay sharp must be slow or change place on a cut.

## From one scene to the next

- Something of this scene becomes something of the next: a letter, a button, a drop, a horizon. At the change both have the same place, size, corner and colour, read from one shared constant, and both keep moving.
- A thing is drawn once. Never fade between two versions of it, such as a capture and its rebuilt copy: for a few frames both show, as doubled words. Swap them on one frame where they match, or wipe.
- `g.transition` is for a turn in the story or in the music. Vary the joins unless repetition is a motif or part of the requested reference.
- Name every hard cut in the film's `cuts`, or the open shutter mixes both sides on one frame.
- Dark after bright reads as a new place without any effect.
- A plain fade says that time passes, or that the film ends.

## Light and colour

- One strong colour idea for each scene, and one accent. Colours that are not in the brand's palette need the user's yes.
- Only what gives light glows: `hdr` above 1, then `bloom` between 0.15 and 0.5.
- Give a flat ground a faint gradient and a little `grain`, or compression draws rings in it. Mix bright colours with `blend`; a plain mix goes grey half way.
- Build a big moment from several small physical facts on one frame: a flash that decays, a squash, sparks, something bent by the blow, the sound.

## Words

- Prefer solid moving type. Use a fade when the brief or reference calls for one. Main lines are 6 to 15% of the frame's height, and the smallest text that must be read is at least 2.6%.
- For captions and lyrics, show each word within two frames of its onset. Narration alone does not require on-screen text.
- Start with one typeface and two weights. Follow the product’s typography wherever it specifies more.
- Prevent accidental collisions and clipping, including on exits. A choreographed touch such as “Shove” in `moves.md` can show weight if both words remain legible.

## Depth

- Three distances that move by different amounts make a flat scene deep. Blur the nearest and the farthest.

Look at the time `film look` and `film render` print for a frame. A scene that takes over half a second a frame has something too costly in it.
