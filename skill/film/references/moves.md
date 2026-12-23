# Moves that work

Measured on films that hold the eye. Take the movement and its numbers, and bring your own things to move. Times are seconds, H and W are the frame's height and width, curve names are those of `math.js`.

## One shape becomes the next

One film showed 24 pictures in 16 seconds without a hard cut: a thing holds the middle for 0.4 to 1.4, then a move of 0.1 to 0.6 turns it into the next.

- **Picture to button.** The middle travels on `inOutS` in 0.57 while the size shrinks much faster, so it is a button while still on its way: square at 40%, round at the end. A field grows out of it by moving only its far edge, 0.41.
- **Slices to ring.** The gaps close in 0.3; in 0.43 the disc thins from 93% to 8% of its radius while the borders move to the shares of the data.
- **Many to one.** Chips run to the middle on one curve in 0.28 and grow 2.7 times; a bar between them thickens in the last third.
- **Press and burst.** The button shrinks to 0.92 in 4 frames, waits 0.13, then fills the frame in 0.12 and keeps its shape.
- **Ring opens.** A circle of the next ground opens behind the thing in the middle in 0.12 to 0.21; the thing swells 7% as the edge passes.
- **Flood.** The surface is a level plus two waves that run against each other (4% and 2% of H). It crosses the frame in 0.43, and words float on it with its height and slope.
- **Stage to line.** The whole frame becomes a card whose height falls to 8 px in 0.39; its width follows 0.15 later. The line is the next scene's horizon.
- **Fly through.** Scale is exp(0.02 n²), n in frames, for 9 frames, with no braking. Aim at a flat part that has the colour of the next scene.
- **Slider.** A line with a handle crosses in 0.36. Both sides hold the same pose in swapped colours, and the new side moves before the line has arrived.
- **Cuts.** A cut crosses the frame in 2 frames and opens to 20 px, with the next world glowing in it. After three cuts the pieces slide off: 35 + 1.7 n² px.

## Weight

- **Fall.** Scale 2.65 to 1 and 28 degrees to 0 on `inC` in 0.19, without a bounce. On the frame it lands a ring runs outward for 0.4, its neighbours jump 3 px, and the sound hits.
- **Landing.** 1.15 wide and 0.8 high on contact, 1% above rest after 0.1, still after 0.35.
- **Swing.** A pendulum from a point above the frame: -80 to 33 degrees in 0.48 on `outC`, back in 0.78.
- **Shove.** The new word comes 250 px and pushes the old one to its new place; both swell 4% just after they touch.
- **Flywheel.** Ten equal steps, each 70% move and 30% rest; then the same time for six times the distance; then stillness for 0.36.

## Light

- **Ignition.** Full in one frame, then falls as (1 - t / 0.5) to the power 2.8. The core stays near white and the air around it goes from amber to deep red. Rays start from a point that slides behind the letters.
- **Power cut.** The core warms for 7 frames, the rays go black in 2, flat letters stay for 0.12, then the blow.
- **Blow of light.** All light doubled for one frame, gone with a time constant of 0.13. It also hides that a rough thing was swapped for a clean one.
- **Wave.** A front crosses at one W per second; behind it the share of lit windows goes from 12% to 40% in 3 frames.
- **Heartbeat.** Two pulses 0.25 apart, the second half as strong.
- **Cooling.** In 0.7 the surroundings go first and the letters last, through the colours of cooling metal.

## Zoom

- **Speed is the rhythm.** Up to 5 doublings a second between places, 0.1 to 0.6 at a place worth reading. Brake within one frame.
- **Change of world.** Put it where the zoom is faster than 2.3 doublings a second, and pass one colour, one shape and the middle point across.
- **Rewind.** Everything seen so far runs back at up to 16 times the speed, one world for each drum hit (0.27). A thing to be recognised gets 5 frames. Brake in one frame, take the sound away for 0.45, then the deepest hit on the first full picture.
- **Landing that never stops.** ln(size) = end + 1.24 exp(-t / 0.25) + 0.41 exp(-t / 4.8).
- **One sharp thing.** A small number in a corner stays crisp while everything else smears, and tells where we are.

## Characters

- Two eyes are enough: light capsules on a ball, 18 degrees left and right of where it looks. They look at what moves, 0.15 before it happens, and shut on impact.
- A blink is 3 frames shut and 4 to open. Joy turns the eyes to arcs in 4 frames. Fast moves and holds; never sway without a reason.

## Endings

- After the last blow small things carry the hold: a push of 3% in 5 seconds, a look, a number that rolls to rest, a light that beats.
- Let the last sound ring over the last picture, then leave half a second of silence.
