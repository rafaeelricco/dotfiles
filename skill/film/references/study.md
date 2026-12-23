# Learn from a video

The user saw something in another film and wants it in their own. Their film stays theirs: only what they named comes over, and it moves their words and their product.

## Decide what to take

Before you open the link, start `borrowed.json` in the project with `for` and `take`; the moves follow as you find them:

```
{ "for": "launch film for a notes app, for people who sit in meetings",
  "take": ["text"],
  "moves": [{ "name": "headline comes in", "kind": "text", "close": "exact", "scene": "3",
              "was": { what you measured in the reference }, "mine": "S.reveal(62, 110)" }] }
```

`kind` is a word from `take`, and `mine` measures the same move in our finished film. Transitions and effects also have `"layers": [{ "theirs": "a pink edge runs ahead", "ours": "the same edge in our green" }]`.

- **for** is the context from step 1 of the flow: this film, not the reference.
- **take** holds the parts the user named: text, transitions, effects, camera, pace, sound. "In that style" with nothing named means all six. Background, colours, typeface and layout come over only when the user names them; product, words, logo and music never.
- **close** is `exact` for "this animation", "the same", "replicate", and `similar` for "similar", "like this", "in that style". One request can hold both. When the words leave it open, a move they point at is exact and a whole film is similar; say which you took.

**Exact** is the same movement with other content: words, things and colours are ours, the rest is not touched. **Similar** keeps what one recognises it by, which is its kind, its order and the side it comes from; time, distance and strength may change to suit our line, beat or product. Tell the user what you changed and why.

## Inspect

Measure only what `take` names.

1. Open the video in the browser, muted, and do not download it: you need measurements, and most sites forbid copies. Run the text of `scripts/study.js` in the page. It adds `S`, and its first lines say what each function does. A file the user supplies needs no browser: `film study <file> "S.camera(10, 30)"`.
2. **Overview**: sheets at two pictures a second. Name the shots and choose the moves this film has a scene for. For pace, `S.style()`.
3. **Text**: `S.reveal` for each line, on its way in and on its way out, with a `box` that holds nothing but the line. Then look at what the numbers miss: a word that lights up, a line that makes room, what the text pushes.
4. **Transitions**: `S.join`, then every frame of it at full size. Write down each layer in `layers`, because the numbers do not see them: what leaves and how, what covers the change, what arrives and how, what happens to the picture on the way (blur, light, bending, split colours), what both sides share, and the sound.
5. **Effects**: one frame with it beside one without. Which part it touches, how strong it is, what sets it off, how it dies.
6. **Camera and things**: `S.camera` or `S.follow`. Give the path to `S.sum` for numbers to compare and to `S.fit` for the curve. Note which part starts first, and by how many frames.
7. **Sounds**: `S.listen` finds the sharp ones, `S.sound` describes one. Note what in the picture causes it.

For many shots, split the video among several readers by time, with a second of overlap.

## Bring it into this film

1. **Name the counterpart** of everything that moves: their headline is our line, their accent colour is our accent colour, the shape that wipes is a shape of our product. When an exact transition needs a thing that both sides share, arrange our scenes so that they have one.
2. **Fit the text.** Distances count in line heights, and each letter keeps its time and its gap. If our line then takes half as long again as theirs, shorten the gap, mark the move similar and say so.
3. **Build it** from the nearest part of `film list`, chosen by what you measured and not by its name. When nothing is near, write it in `src/moves.js`. A film may add its own: `TRANSITIONS.name = 'vec3 tr(vec2 v){…}'` from `kit/transitions.js`, `FX.name = 'vec4 fx(vec2 v){…}'` from `kit/fx.js`, in the form of the entries there.
4. **Make these moves first**, with our content, before the other scenes. For an exact move give the film the frame rate of the reference, because the first frame one sees depends on it. Put the measuring call in `mine` and run `film like borrowed.json <video>` until it says ok. It holds the limits for exact and similar, and leaves out what belongs to our film.
5. **Look** at both sheets side by side at the same frames. `film like` prints the layers to look for. The numbers do not see them, nor depth, blur, light or tilt.
6. **Ask two questions.** Would someone who knows the reference recognise the movement? Would they find a colour, word, thing or layout of it? The answers have to be yes and no.
7. When pace was taken, `film study <video> --near style.json` names where the finished film leaves it.

Sounds under loud music, and moves of several layers at once, are measured badly. Say which parts you matched by eye.

## Keep a style

When the user wants it again, keep it in `~/film-styles/<name>/`, outside every project and this skill:

- `style.md`: when each move is used and when not. With three to five references, only what most of them share.
- `borrowed.json` without `for`, `scene` and `mine`, and `style.json`, the numbers of `S.style`.
- `moves.js`: the moves you rebuilt, free of any product.

"Use style X" means: copy that `borrowed.json` into the new project, fill it in for the new film, and start at "Bring it into this film". A correction that would be true for the next film too goes into `style.md`.
