# Learn from a video

For analysis alone go straight to "Inspect" and return the requested measurements. For a style guide start at "Learn a look". For catalog work use "Keep a style". Only a film borrowing specific moves needs the scene mapping below.

## Decide what to take

For a film, establish its context before opening the link. Start `borrowed.json` in the project with `for` and `take`. Add moves as you measure them.

```
{ "for": "launch film for a notes app, for people who sit in meetings",
  "take": ["text"],
  "moves": [{ "name": "headline comes in", "kind": "text", "close": "exact", "scene": "3",
              "was": { "unit": "word", "order": "at once", "each takes s": 0.4 }, "mine": "S.reveal(62, 110)" }] }
```

`kind` is a word from `take`, and `mine` measures the same move in our finished film. Transitions and effects also have `"layers": [{ "theirs": "a pink edge runs ahead", "ours": "the same edge in our green" }]`.

- **for** is the context from step 1 of the flow: this film, not the reference.
- **take** holds the parts the user named: text, transitions, effects, camera, pace, sound. "In that style" with nothing named means all six. Background, colours, typeface and layout come over only when the user names them; product, words, logo and music never.
- **close** is `exact` for "this animation", "the same", "replicate", and `similar` for "similar", "like this", "in that style". One request can hold both. When the words leave it open, a move they point at is exact and a whole film is similar; say which you took.

**Exact** is the same movement with other content: words, things and colours are ours, the rest is not touched. **Similar** keeps what one recognises it by, which is its kind, its order and the side it comes from; time, distance and strength may change to suit our line, beat or product. Tell the user what you changed and why.

## Inspect

Measure only the features requested, using `take` when there is a project.

1. For a link, open the video muted without downloading it. Where page scripting is available, run `scripts/study.js` in the page and call `await S.open()`. If the player prevents measurement, ask for an authorized local file or label any estimates. For a local file use `film study <file> "S.sum(await S.camera(10, 30))"`. The CLI runs the browser for you.
2. **Overview**: sheets at two pictures a second. Name the shots and select relevant moves. For pace, run `S.style()` and save the finished `S.state().style` as `style.json`.
3. **Text**: `S.reveal` for each line, on its way in and on its way out, with a `box` that holds nothing but the line. Then look at what the numbers miss: a word that lights up, a line that makes room, what the text pushes.
4. **Transitions**: `S.join`, then every frame of it at full size. Write down each layer in `layers`, because the numbers do not see them: what leaves and how, what covers the change, what arrives and how, what happens to the picture on the way (blur, light, bending, split colours), what both sides share, and the sound.
5. **Effects**: one frame with it beside one without. Which part it touches, how strong it is, what sets it off, how it dies.
6. **Camera and things**: `S.camera` or `S.follow`. Use `S.sum(await S.camera(10, 30))` or wrap `S.follow` the same way for both `was` and `mine`. Save the result in `was` and the call in `mine`. Raw paths have no comparable fields. Split a move that reverses into its separate legs. Use `S.fit` for the curve. Note which part starts first, and by how many frames.
7. **Sounds**: `S.listen` finds the sharp ones, `S.sound` describes one. Note what in the picture causes it.

For many shots divide the work into ranges with a second of overlap. Use separate readers when available.

## Bring it into this film

1. **Name the counterpart** of everything that moves: their headline is our line, their accent colour is our accent colour, the shape that wipes is a shape of our product. When an exact transition needs a thing that both sides share, arrange our scenes so that they have one.
2. **Fit the text.** Distances count in line heights, and each letter keeps its time and its gap. If our line then takes half as long again as theirs, shorten the gap, mark the move similar and say so.
3. **Build it** from the nearest part of `film list`, chosen by what you measured and not by its name. When nothing is near, write it in `src/moves.js`. A film may add its own: `TRANSITIONS.name = 'vec3 tr(vec2 v){…}'` from `kit/transitions.js`, `FX.name = 'vec4 fx(vec2 v){…}'` from `kit/fx.js`, in the form of the entries there.
4. **Make these moves first**, with our content, before the other scenes. For an exact move give the film the frame rate of the reference, because the first frame one sees depends on it. For measured moves put the measuring call in `mine` and run `film like borrowed.json <video>`. Correct differences and recheck. Both sides need a shared numeric measurement with a limit for the chosen comparison. Record purely visual effects for manual review separately. It holds the limits for exact and similar, and leaves out what belongs to our film.
5. **Look** at both sheets side by side at the same frames. `film like` prints the layers to look for. The numbers do not see them, nor depth, blur, light or tilt.
6. **Ask two questions.** Would someone who knows the reference recognise the movement? Would they find any source content or styling outside what was requested? The answers have to be yes and no.
7. When pace was taken, `film study <video> --near style.json` names where the finished film leaves it.

Sounds under loud music, and moves of several layers at once, are measured badly. Say which parts you matched by eye.

## Learn a look

For "make it look like these", with light, colours, framing and lenses: what `take` leaves out unless the user names it. It serves a film that is to look real, by `animatic.md`, as well as one that is drawn.

1. Use supplied files, ideally three that share a look across different subjects. For a link use the browser setup in “Inspect”, then `S.sheet` and `S.style()` in the browser, save `S.state().style` as `style.json` when ready, and write `style.md` by hand. Skip file extraction for links.
2. For one file use `film study a.mp4 --shots --out <dir>/style`. For several, `film study a.mp4 b.mp4 c.mp4 --out <dir>/style` finds the shots of each and writes `look.json` with all numbers, `sheets/` with three pictures of every shot, or up to 24 samples for a long shot, `stills/` with four clean pictures, and `style.md` with tables of pace, length, camera, light, shadows, highlights and colours, and of what the videos share.
3. Check the cuts against the sheets. A slow fade between shots is not found, and a very fast move can be taken for a cut. Motion graphics often change everything without a cut: there the turns say the pace, the camera is left out, and what moves is learned by "Inspect".
4. Fill in every `?` of `style.md` from the sheets: lens, camera height, framing, where the light comes from, the patterns. These are estimates, so keep the `~`. Lens from how much the far things shrink, height from where the horizon cuts people.
5. Write its first section last: five to eight sentences a new scene can follow. "The camera moves in on faces, 6 to 9% a second, never sideways", not "slow and intimate". With multiple references describe only shared features here. For a single source flag the uncertainty.
6. Show it to the user. What they correct goes in.

`film study <video> --near style/look.json` names where a finished film or a take leaves what the videos share.

## Keep a style

When the user wants it again, put it into their catalog. It lies in `~/film-styles`, outside every project and this skill, because its pictures come from other people's films.

Start with `film keep <name> <dir>/style --is "one line" --tags a,b`. Add paths to `borrowed.json` or `src/moves.js` only if they exist outside that folder. Add `--from "links"` for URLs. Supply a finished `style.md` without open placeholders and at least one of the following.

- A file study with `look.json`.
- A browser study with `style.json` containing numeric `S.style` measurements.
- A move study with moves in `borrowed.json`.

The catalog can hold these files together.

- `card.json`: what it looks like in one line, tags, links. Write the line so that someone who has not seen the videos can picture it. Use the tags the catalog already has, two to five, for the kind of film, the picture and the pace.
- `style.md`: the look first, then when each move is used and when not. Keep the opening rules to features shared across the references. For a style learned from a link, write it by hand in the form `film study` gives.
- `look.json`, `sheets/` and `stills/` from `film study`.
- `borrowed.json` without `for`, `scene`, `mine` and `ours`, which `keep` takes out, and `style.json`, the numbers of `S.style`.
- `moves.js`: the moves you rebuilt, free of any product.

When saving one video alone, explain that incidental choices may look like a pattern. Update the catalog with reusable corrections when the user asks to save them.

**Choose.** `film styles` lists them, `film styles <words>` searches names, lines and tags, and `film styles --page` writes `index.html`, where the user sees stills and colours side by side. `film styles --like <video>` compares only entries with `look.json` and puts the nearest first, by light, colours, pace and camera. It does not see type, layout or how things move, so look at the stills before you name one.

**Use style X.** Copy its folder to `style/` in the new project and follow the first section of `style.md`. With a `borrowed.json`, copy that too, fill it in for the new film, and start at "Bring it into this film".
