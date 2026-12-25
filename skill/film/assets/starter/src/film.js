/* Six seconds, two scenes. The full stop of the first line jumps off, and where it lands the second scene opens.
   Every moment stands in times.json, so the picture and the sound (sound/score.py and the cues below) agree. */
import { live } from "kit/camera.js";
import { clamp, decay, lerp, outC, spring } from "kit/math.js";
import { build, line, rise, speak } from "kit/phrases.js";
import { useFont } from "kit/type.js";

const NIGHT = ["#090518", "#2c1478", "#6a48e0", "#ffc9b0"],
  DAY = ["#fff4e6", "#ffc79a", "#ff9e8a", "#fff9f1"],
  INK = "#1b1230",
  DOT = "#ff5a36";

export default ({ width: W, height: H, times: T }) => {
  useFont({ family: "Space Grotesk", weight: 600, track: -0.03 });
  const size = Math.min(W * 0.105, H * 0.15),
    r = size * 0.085;
  const lines = {},
    first = g => (lines.a ??= line(g, "Every frame is a moment in time", { size })),
    second = g => (lines.b ??= line(g, "Now make it yours", { size: size * 1.05 }));
  /* Where the full stop of a line stands. */
  const stop = L => (w => [w.x + w.w + 0.16 * w.size, w.y - r])(L.words.at(-1));
  /* Below and right of both lines, so the full stop never crosses a word. */
  const floor = g => [
    Math.min(W / 2 - size * 0.5, Math.max(stop(first(g))[0], stop(second(g))[0]) + size * 0.6),
    H * 0.34,
  ];
  /* A second line of two rows is reached from below: the full stop stays under the first row and beside it until that row stands. */
  const rows = g => {
    const { words } = second(g);
    return words[0].y === words.at(-1).y ? 1 : 2;
  };
  const cam = t => live(t, { push: 0.018, sway: 0.6 });

  /* The full stop: it pops up, crouches, leaps, falls on the floor, and springs up to end the second line. */
  function dot(g, t) {
    if (t < T.dot) return;
    const a = stop(first(g)),
      b = stop(second(g)),
      low = floor(g),
      far = T.hit - T.leap,
      back = T.land - T.hit,
      crouch = clamp((t - T.leap + 0.16) / 0.16) * (t < T.leap ? 1 : 0);
    const arc = (p, from, to, up, late = 1) => [
      lerp(from[0], to[0], p ** late),
      lerp(from[1], to[1], p) - 4 * up * p * (1 - p),
    ];
    const at =
      t < T.leap ? a
      : t < T.hit ? arc((t - T.leap) / far, a, low, size * 1.2)
      : t < T.land ? arc((t - T.hit) / back, low, b, rows(g) > 1 ? (low[1] - b[1]) / 4 : size * 1.6, rows(g))
      : b;
    const flat =
        0.3 * crouch
        + 0.45 * decay(t - T.hit, 22) * (t < T.land ? 1 : 0)
        + 0.35 * decay(t - T.land, 14) * Math.cos(26 * (t - T.land)),
      grown = spring(t - T.dot, 12, 16) * lerp(1, 1.25, outC((t - T.hit) / back));
    g.box({
      x: at[0],
      y: at[1] + r * flat,
      w: 2 * r * grown,
      h: 2 * r * grown,
      r: 2 * r,
      sx: 1 + flat,
      sy: 1 - flat,
      fill: DOT,
    });
  }

  const night = (g, t) => {
    g.cam(cam(t));
    g.paint("silk", { w: W * 1.1, h: H * 1.1, c: NIGHT, k: [1.6, 0.35, 0.3, 0.6, 0.8] });
    speak(g, t, first(g), [build({ at: T.words, step: 0.09 })], { fill: "#ffffff" });
  };
  const day = (g, t) => {
    g.cam(cam(t));
    g.paint("mesh", { w: W * 1.1, h: H * 1.1, c: DAY, k: [0.5, 1, 1, 0.6, 0.6] });
    speak(g, t, second(g), [rise({ at: T.more, step: 0.08 })], { fill: INK });
  };

  return {
    bg: NIGHT[0],
    draw(t, g) {
      g.transition(
        "wave",
        (t - T.hit) / 0.9,
        () => night(g, t),
        () => day(g, t),
        { k: [...floor(g), 150, 1] },
      );
      g.cam(cam(t));
      dot(g, t);
    },
    grade: t => ({ bloom: lerp(0.35, 0.1, clamp((t - T.hit) / 0.6)), grain: 0.03 }),
    /* [when it lands, sound, options]. `film list sounds` names them all. */
    cues: [
      [T.dot, "pop", { size: 0.3 }],
      [T.leap, "whoosh.soft", { gain: -6 }],
      [T.hit, "impact.boom"],
      [T.land, "pop", { size: 0.8 }],
    ],
  };
};
