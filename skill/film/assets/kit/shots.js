/* Reads shots.json, the plan of a film that is drawn with boxes first and made real later. The picture (animatic.js) and the text for a video model (film handoff) both ask here where things and the camera are, so they cannot differ.
   Lengths are metres, times are seconds of the film, angles are degrees. x points right, y up, z towards a camera that stands in front. A thing stands on `at` and faces z at turn 0, x at turn 90.
   {
     story, look, sound, movement: "...",       never: ["..."],
     place: { is, size, light, sheets },
     things: { name: { is, shape, size: [w, h, d], colour, at, turn, on, copies, count, scenery, sheets } },
     shots: [{ from, to, lens, hand, with, camera, move, on, hide, frame, does: [[time, "..."]], says: [{ who, line, from, to, how }], ends, light, sound, take: { clip, from } }]
   }
   shape: person, box, ball, pill, tower, or one that src/film.js gives to animatic(). on: the thing that carries it; at is then a place on the carrier. copies: more of the same, each [x, y, z] from the first, or [x, y, z, w, h, d].
   camera: { at, look, lens, roll }, or [[time, { ... }], ...]. look is a point, a thing, or "thing 0.9" for nine tenths of its height. with: a thing the camera travels with; at, and a look that is a point, then count from it. hand: 1 for a camera held in the hand.
   move: { name: [[time, { at, turn, lean, roll, size, pose }], ...] }. What a key leaves out stays as it was; a thing no shot moves stays where the shot before left it. Two equal keys are a rest. pose is a word of POSES. */
import { chain } from "./camera.js";
import { clamp, lerp } from "./math.js";

const RAD = Math.PI / 180,
  add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  long = a => Math.hypot(...a),
  unit = a => a.map(v => v / (long(a) || 1));

/* The angle of view up and down, in degrees, of a lens in mm on a full-frame camera. The longer side of the picture is the 36 mm one. */
export const fovOf = (lens, W, H) => (2 * Math.atan(((18 / lens) * H) / Math.max(W, H))) / RAD;
/* The shot that is on screen at a second. */
export const shotAt = (plan, t) =>
  plan.shots[
    Math.max(
      0,
      plan.shots.findLastIndex(s => t >= s.from - 1e-6),
    )
  ];

/* Angles of a body: hip, knee, shoulder and elbow bend forward, lean tips the back. flat lies on the back. */
export const POSES = {
  stand: { hip: 0, knee: 0, shoulder: 0, elbow: 8, lean: 0 },
  sit: { hip: 88, knee: 88, shoulder: 25, elbow: 40, lean: -4 },
  crouch: { hip: 105, knee: 135, shoulder: 45, elbow: 50, lean: 30 },
  kneel: { hip: 0, knee: 92, shoulder: 10, elbow: 25, lean: 4 },
  reach: { hip: 0, knee: 0, shoulder: 80, elbow: 8, lean: 8 },
  up: { hip: 0, knee: 0, shoulder: 170, elbow: 5, lean: 0 },
  four: { hip: 60, knee: 68, shoulder: 78, elbow: 0, lean: 72 },
  lie: { hip: 0, knee: 0, shoulder: 0, elbow: 5, lean: 0, flat: 1 },
};
/* Where the joints of a body of height h are, from the ground under its middle: { hips, chest, head, legs: [[hip, knee, foot], ...], arms: [[shoulder, elbow, hand], ...], r }. stride swings the limbs, -1 to 1. Its lowest foot is on the ground. */
export function body(h, pose, stride = 0) {
  const { hip, knee, shoulder, elbow, lean, flat = 0 } = pose,
    way = d => [0, -Math.cos(d * RAD), Math.sin(d * RAD)],
    from = (p, d, l) =>
      add(
        p,
        way(d).map(v => v * l * h),
      ),
    r = 0.045 * h,
    legs = [-1, 1].map(side => {
      const a = [side * 0.055 * h, 0, 0],
        swing = hip + side * stride * 28,
        k = from(a, swing, 0.235);
      return [a, k, from(k, swing - knee - Math.max(0, -side * stride) * 25, 0.235)];
    }),
    back = [0, Math.cos(lean * RAD), Math.sin(lean * RAD)],
    chest = back.map(v => v * 0.3 * h),
    head = add(
      chest,
      back.map(v => v * 0.135 * h),
    ),
    arms = [-1, 1].map(side => {
      const a = add(chest, [side * 0.115 * h, 0, 0]),
        swing = shoulder - side * stride * 24,
        k = from(a, swing, 0.17);
      return [a, k, from(k, swing + elbow, 0.17)];
    }),
    low = Math.min(...legs.flat().map(p => p[1])),
    lift = p => {
      const [x, y, z] = add(p, [0, r * 0.7 - low, 0]);
      /* On the back: the middle of the body stays over the ground point. */
      const a = flat * 90 * RAD,
        v = y - flat * 0.5 * h;
      return [x, v * Math.cos(a) + z * Math.sin(a) + flat * r * 1.6, z * Math.cos(a) - v * Math.sin(a)];
    };
  return {
    r,
    hips: lift([0, 0, 0]),
    chest: lift(chest),
    head: lift(head),
    legs: legs.map(l => l.map(lift)),
    arms: arms.map(l => l.map(lift)),
  };
}

/* How a thing is turned: first it leans forward or rolls to its side about the ground point, then it turns. */
export function spin([x, y, z], { turn = 0, lean = 0, roll = 0 }) {
  const [l, r, t] = [lean, roll, turn].map(v => v * RAD),
    [y1, z1] = [y * Math.cos(l) - z * Math.sin(l), y * Math.sin(l) + z * Math.cos(l)],
    [x2, y2] = [x * Math.cos(r) + y1 * Math.sin(r), y1 * Math.cos(r) - x * Math.sin(r)];
  return [x2 * Math.cos(t) + z1 * Math.sin(t), y2, z1 * Math.cos(t) - x2 * Math.sin(t)];
}
const BASE = { at: [0, 0, 0], lean: 0, roll: 0, size: 1, pose: "stand" };
/* The last shot before this one that moves a thing. */
const before = (plan, shot, name) =>
  plan.shots.slice(0, plan.shots.indexOf(shot)).findLast(s => s.move?.[name]?.length);
/* The keys of a thing in a shot, each complete. Without any, the state in which the shots before left it. */
function keysOf(plan, shot, name) {
  const o = plan.things[name],
    was = before(plan, shot, name);
  let now = was ? { ...keysOf(plan, was, name).at(-1)[1] } : { ...BASE, turn: o.turn, at: o.at ?? BASE.at };
  return (shot.move?.[name] ?? [[shot.from, {}]]).map(([t, k]) => [t, (now = { ...now, ...k })]);
}
/* Where a thing is at a second: { at, turn, lean, roll, size, pose (angles), stride, shown }. */
export function thingAt(plan, t, name, shot = shotAt(plan, t)) {
  const o = plan.things[name];
  if (!o) throw new Error(`shots.json has no thing "${name}"; it has: ${Object.keys(plan.things).join(", ")}`);
  const K = keysOf(plan, shot, name),
    run = (u, f) =>
      chain(
        u,
        K.map(([at, k]) => [at, f(k)]),
        { rest: false },
      ),
    place = u => [0, 1, 2].map(i => run(u, k => k.at[i])),
    at = place(t),
    first = K[0][1].at,
    last = K.at(-1)[1].at;
  /* A thing without a turn looks where it goes. */
  let turn = K.every(([, k]) => Number.isFinite(k.turn)) ? run(t, k => k.turn) : undefined;
  if (turn === undefined) {
    const v = sub(place(t + 0.02), place(t - 0.02)),
      far = sub(last, first),
      go = Math.hypot(v[0], v[2]) > 1e-4 ? v : far;
    const was = before(plan, shot, name);
    turn =
      Math.hypot(go[0], go[2]) > 1e-4 ?
        Math.atan2(go[0], go[2]) / RAD
      : (K[0][1].turn ?? (was ? thingAt(plan, was.to, name, was).turn : 0));
  }
  const i = clamp(
      K.findLastIndex(([u]) => t >= u),
      0,
      K.length - 1,
    ),
    next = K[Math.min(K.length - 1, i + 1)],
    u = next[0] > K[i][0] ? clamp((t - K[i][0]) / (next[0] - K[i][0])) : 0,
    pose = q => POSES[q] ?? POSES.stand,
    [a, b] = [pose(K[i][1].pose), pose(next[1].pose)],
    s = u * u * (3 - 2 * u),
    tall = (o.size?.[1] ?? 1) * run(t, k => k.size);
  let gone = 0,
    p = place(shot.from);
  for (let j = 1; j <= 32; j++) {
    const q = place(lerp(shot.from, t, j / 32));
    gone += Math.hypot(q[0] - p[0], q[2] - p[2]);
    p = q;
  }
  const v = sub(place(t + 0.05), place(t - 0.05)),
    pace = Math.hypot(v[0], v[2]) / 0.1 / tall,
    self = {
      at,
      turn,
      lean: run(t, k => k.lean),
      roll: run(t, k => k.roll),
      size: run(t, k => k.size),
      pose: Object.fromEntries(
        ["hip", "knee", "shoulder", "elbow", "lean", "flat"].map(k => [k, lerp(a[k] ?? 0, b[k] ?? 0, s)]),
      ),
      stride: Math.sin((gone / (0.8 * tall)) * Math.PI * 2) * clamp(pace * 1.6),
      shown: !shot.hide?.includes(name),
    },
    carrier = shot.on && name in shot.on ? shot.on[name] : o.on;
  if (!carrier) return self;
  const c = thingAt(plan, t, carrier, shot);
  return {
    ...self,
    at: add(
      c.at,
      spin(
        at.map(q => q * c.size),
        c,
      ),
    ),
    turn: c.turn + (Number.isFinite(K[0][1].turn) ? self.turn : 0),
    lean: c.lean + self.lean,
    roll: c.roll + self.roll,
    stride: 0,
    shown: self.shown && c.shown,
  };
}
/* The outermost points of a thing and of each of its copies, in the room. */
export function pointsOf(plan, t, name, shot) {
  const o = plan.things[name],
    s = thingAt(plan, t, name, shot),
    [w, h, d] = o.size ?? [1, 1, 1],
    corners = (w, h, d) =>
      [-1, 1].flatMap(x => [0, 1].flatMap(y => [-1, 1].map(z => [(x * w) / 2, y * h, (z * d) / 2])));
  let own = corners(w, h, d);
  if ((o.shape ?? "box") === "person") {
    const b = body(h, s.pose, s.stride),
      ball = (p, r) => [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => add(p, [x * r, y * r, z * r]))));
    own = [...ball(b.head, h * 0.065), ...[...b.legs, ...b.arms].flat().flatMap(p => ball(p, b.r * 0.7))];
  }
  return [[0, 0, 0], ...(o.copies ?? [])].map(([x, y, z, ...own2]) =>
    (own2.length === 3 ? corners(...own2) : own).map(p =>
      add(
        s.at,
        spin(
          add(
            [x, y, z],
            p.map(v => v * s.size),
          ),
          s,
        ),
      ),
    ),
  );
}
const spot = (plan, t, look, shot, base) => {
  if (Array.isArray(look)) return add(look, base);
  const [, name, part = 0.5] = /^(.*?)(?:\s+([\d.]+))?$/.exec(look),
    P = pointsOf(plan, t, name, shot)[0],
    of = i => P.map(p => p[i]);
  return [0, 1, 2].map(i =>
    i === 1 ?
      lerp(Math.min(...of(1)), Math.max(...of(1)), Number(part))
    : (Math.min(...of(i)) + Math.max(...of(i))) / 2,
  );
};
/* The camera at a second, without the tremble of a hand: { at, look, lens, roll }. */
export function cameraAt(plan, t, shot = shotAt(plan, t)) {
  const K = Array.isArray(shot.camera) ? shot.camera : [[shot.from, shot.camera]],
    base = shot.with ? thingAt(plan, t, shot.with, shot).at : [0, 0, 0];
  let now = { lens: shot.lens ?? 35, roll: 0 };
  const L = K.map(([u, k]) => {
      now = { ...now, ...k };
      return [u, { ...now, at: add(now.at, base), look: spot(plan, t, now.look, shot, base) }];
    }),
    run = f =>
      chain(
        t,
        L.map(([u, k]) => [u, f(k)]),
        { rest: false },
      );
  return {
    at: [0, 1, 2].map(i => run(k => k.at[i])),
    look: [0, 1, 2].map(i => run(k => k.look[i])),
    lens: Math.exp(run(k => Math.log(k.lens))),
    roll: run(k => k.roll),
  };
}
const sway = (t, k) =>
  0.6 * Math.sin(1.9 * t + k * 2.3) + 0.28 * Math.sin(4.6 * t + k * 3.8) + 0.12 * Math.sin(11.9 * t + k * 5.2);
/* The camera with the tremble of a hand. k is how much, 1 is a calm operator; it is an angle, so a long lens shows more of it. */
export const held = (t, c, k = 0) => {
  if (!k) return c;
  const far = long(sub(c.look, c.at));
  return {
    ...c,
    at: c.at.map((v, i) => v + 0.012 * k * sway(t, i + 1)),
    look: c.look.map((v, i) => v + 0.006 * k * far * sway(t * 0.9, i + 5)),
    roll: c.roll + 0.35 * k * sway(t * 0.8, 9),
  };
};
const axes = c => {
  const f = unit(sub(c.look, c.at)),
    r = Math.hypot(f[0], f[2]) < 1e-4 ? [1, 0, 0] : unit(cross(f, [0, 1, 0]));
  return { f, r, u: cross(r, f) };
};
/* What a thing takes up of the frame at a second: { x, y (its middle, 0 to 1 from the top left), tall, wide (shares of the frame), cut: the edges that cut it, far: metres }, or null when it is not in it. What stands in front of it is not known here. */
export function seenAt(plan, t, name, W, H, shot = shotAt(plan, t)) {
  if (!thingAt(plan, t, name, shot).shown) return null;
  const c = cameraAt(plan, t, shot),
    { f, r, u } = axes(c),
    kx = (Math.max(W, H) / W) * (c.lens / 18),
    ky = (Math.max(W, H) / H) * (c.lens / 18),
    P = pointsOf(plan, t, name, shot)
      .flat()
      .map(p => sub(p, c.at))
      .map(p => [dot(p, r), dot(p, u), dot(p, f)])
      .filter(p => p[2] > 0.02)
      .map(([x, y, z]) => [0.5 + (x / z) * kx * 0.5, 0.5 - (y / z) * ky * 0.5]);
  if (!P.length) return null;
  const [x0, x1, y0, y1] = [0, 0, 1, 1].map((i, j) => Math[j % 2 ? "max" : "min"](...P.map(p => p[i]))),
    [a, b, m, n] = [x0, x1, y0, y1].map(v => clamp(v));
  if (b - a < 1e-3 || n - m < 1e-3) return null;
  return {
    x: (a + b) / 2,
    y: (m + n) / 2,
    wide: b - a,
    tall: n - m,
    cut: [x0 < -0.01 && "left", x1 > 1.01 && "right", y0 < -0.01 && "top", y1 > 1.01 && "bottom"].filter(Boolean),
    far: long(sub(thingAt(plan, t, name, shot).at, c.at)),
  };
}

const round = (v, n = 1) => +v.toFixed(n),
  m = v => `${round(v, Math.abs(v) < 2 ? 1 : 0)} m`;
/* A thing inside a sentence: "the box", but a name with a capital stands alone. */
export const called = name => (/^\p{Lu}/u.test(name) ? name : `the ${name}`);
/* Motion between two instants in the same shot. */
function travel(plan, shot, start, end) {
  const a = cameraAt(plan, start, shot),
    b = cameraAt(plan, end, shot),
    K = Array.isArray(shot.camera) ? shot.camera.map(k => k[1]) : [shot.camera],
    ride =
      shot.with ? sub(thingAt(plan, end, shot.with, shot).at, thingAt(plan, start, shot.with, shot).at) : [0, 0, 0],
    go = sub(sub(b.at, a.at), ride),
    { f, r } = axes(a),
    flat = unit([f[0], 0, f[2]]),
    ahead = Math.abs(f[1]) > 0.98 ? 0 : dot(go, flat),
    side = dot(go, r),
    yaw = q => Math.atan2(q[0], q[2]) / RAD,
    fb = axes(b).f,
    pan = ((((yaw(f) - yaw(fb)) % 360) + 540) % 360) - 180,
    tilt = (Math.asin(clamp(fb[1], -1, 1)) - Math.asin(clamp(f[1], -1, 1))) / RAD,
    [ra, rb] = [a, b].map(c => long(sub(c.at, c.look))),
    subject = K.map(k => k.look).findLast(l => typeof l === "string"),
    round_ = subject && Math.abs(pan) > 15 && Math.abs(side) > 0.3 * ra && Math.abs(rb / ra - 1) < 0.25,
    out = [];
  if (shot.with && long(ride) > 0.2)
    out.push(`travels with ${called(shot.with)} at ${round(long(ride) / (end - start))} m a second`);
  if (round_)
    out.push(
      `circles ${called(subject.replace(/\s+[\d.]+$/, ""))} by ${Math.round(Math.abs(pan))} degrees, to its own ${side > 0 ? "right" : "left"}`,
    );
  else {
    const slight = 0.03 * Math.max(1, Math.min(ra, 30));
    if (Math.abs(ahead) > slight) out.push(`moves ${ahead > 0 ? "forward" : "back"} ${m(Math.abs(ahead))}`);
    if (Math.abs(side) > slight) out.push(`moves ${side > 0 ? "right" : "left"} ${m(Math.abs(side))}`);
    if (Math.abs(pan) > 4) out.push(`pans ${pan > 0 ? "right" : "left"} ${Math.round(Math.abs(pan))} degrees`);
  }
  if (Math.abs(go[1]) > 0.03 * Math.max(1, Math.min(ra, 30)))
    out.push(`${go[1] > 0 ? "rises" : "sinks"} from ${m(a.at[1])} to ${m(b.at[1])}`);
  if (Math.abs(tilt) > 4) out.push(`tilts ${tilt > 0 ? "up" : "down"} ${Math.round(Math.abs(tilt))} degrees`);
  if (Math.abs(b.lens / a.lens - 1) > 0.03) out.push(`zooms from ${Math.round(a.lens)} to ${Math.round(b.lens)} mm`);
  if (Math.abs(b.roll - a.roll) > 1) out.push(`rolls from ${round(a.roll)} to ${round(b.roll)} degrees`);
  return out.join(", ");
}
/* A camera can visit several places and return to the first, including when it rides with a subject. */
export function cameraWords(plan, shot) {
  const a = cameraAt(plan, shot.from, shot),
    down = Math.asin(clamp(-axes(a).f[1], -1, 1)) / RAD;
  let motion = travel(plan, shot, shot.from, shot.to);
  if (!motion) {
    const keys = [Array.isArray(shot.camera) ? shot.camera : [], ...Object.values(shot.move ?? {})],
      times = [...new Set([shot.from, ...keys.flat().map(([t]) => t), shot.to])].sort((x, y) => x - y);
    motion = times
      .slice(1)
      .map((end, i) => travel(plan, shot, times[i], end))
      .filter(Boolean)
      .join(", then ");
  }
  return [
    `${Math.round(a.lens)} mm lens`,
    `${m(a.at[1])} above the ground`,
    down > 75 ? "looking straight down"
    : down > 12 ? "looking down"
    : down < -12 ? "looking up"
    : "level",
    shot.hand ? "held in the hand" : "on a steady support",
    motion || "it does not move",
  ].join(", ");
}
/* Where a thing stands, including a crossing between two empty ends. */
export function placeWords(plan, shot, name, W, H, fps = 60) {
  const [a, b] = [shot.from, shot.to - 1e-3].map(t => seenAt(plan, t, name, W, H, shot)),
    side = q =>
      q.x < 0.37 ? "LEFT"
      : q.x > 0.63 ? "RIGHT"
      : "CENTRE",
    size = q => `${Math.max(1, Math.round(q.tall * 100))}%`,
    cut = q => (q.cut.length ? `, cut by the ${q.cut.join(" and ")} edge` : "");
  if (!a && !b) {
    if (shot.hide?.includes(name)) return null;
    let first, last, best;
    for (let i = Math.ceil(shot.from * fps); i < shot.to * fps; i++) {
      const q = seenAt(plan, i / fps, name, W, H, shot);
      if (!q) continue;
      first ??= q;
      last = q;
      if (!best || q.tall * q.wide > best.tall * best.wide) best = q;
    }
    if (!best) return null;
    const path = side(first) === side(last) ? side(best) : `from ${side(first)} to ${side(last)}`;
    return `${called(name)} appears ${path}, ${size(best)} of the frame height, then leaves the frame`;
  }
  if (!a) return `${called(name)} comes into the frame and ends ${side(b)}, ${size(b)} of its height${cut(b)}`;
  if (!b) return `${called(name)} starts ${side(a)}, ${size(a)} of the frame height${cut(a)}, and leaves the frame`;
  const same = side(a) === side(b),
    grows = b.tall / a.tall;
  return `${called(name)} ${same ? `stays ${side(a)}` : `goes from ${side(a)} to ${side(b)}`}, ${grows > 1.1 || grows < 0.9 ? `${grows > 1 ? "growing" : "shrinking"} from ${size(a)} to ${size(b)}` : size(b)} of the frame height${cut(b)}`;
}

const isPoint = p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
/* What is wrong with a plan, as sentences. duration: the length of the film. shapes: names of shapes the film adds. */
export function faults(plan, { duration, shapes = [] } = {}) {
  const out = [],
    things = plan?.things ?? {},
    known = ["person", "box", "ball", "pill", "tower", ...shapes],
    is = (name, where) => {
      if (!(name in things)) out.push(`${where}: there is no thing "${name}"`);
    };
  if (!plan?.shots?.length) return ["shots.json has no shots"];
  for (const [name, o] of Object.entries(things)) {
    if (!known.includes(o.shape ?? "box"))
      out.push(`${name}: no shape is called "${o.shape}"; there are: ${known.join(", ")}`);
    if (o.size !== undefined && !(isPoint(o.size) && o.size.every(v => v > 0)))
      out.push(`${name}: size is [width, height, depth] in metres`);
    if (o.on) is(o.on, name);
    for (let c = o.on, n = 0; c && !out.length; c = things[c]?.on)
      if (++n > 20) out.push(`${name}: things carry each other in a circle`);
  }
  let at = 0;
  plan.shots.forEach((s, i) => {
    const where = `shot ${i + 1}`;
    if (!(s.to > s.from)) return out.push(`${where}: "to" has to be later than "from"`);
    if (Math.abs(s.from - at) > 1e-6) out.push(`${where} starts at ${s.from}, but the one before ends at ${at}`);
    at = s.to;
    const K =
      Array.isArray(s.camera) ? s.camera
      : s.camera ? [[s.from, s.camera]]
      : [];
    if (!K.length) out.push(`${where}: no camera`);
    else if (!isPoint(K[0][1]?.at) || !K[0][1].look) out.push(`${where}: the camera needs at and look`);
    for (const [, k] of K) {
      if (k.at && !isPoint(k.at)) out.push(`${where}: the camera's at is [x, y, z] in metres`);
      if (typeof k.look === "string") is(k.look.replace(/\s+[\d.]+$/, ""), where);
      else if (k.look && !isPoint(k.look)) out.push(`${where}: look is a point or the name of a thing`);
    }
    if (s.lens !== undefined && !(s.lens >= 8 && s.lens <= 800))
      out.push(`${where}: lens is in mm, not ${JSON.stringify(s.lens)}`);
    if (s.with) is(s.with, where);
    for (const name of [...(s.hide ?? []), ...Object.keys(s.on ?? {}), ...Object.values(s.on ?? {}).filter(Boolean)])
      is(name, where);
    for (const [name, L] of Object.entries(s.move ?? {})) {
      is(name, where);
      for (const [, k] of L) {
        if (k.at && !isPoint(k.at)) out.push(`${where}, ${name}: at is [x, y, z] in metres`);
        if (k.pose && !POSES[k.pose])
          out.push(`${where}, ${name}: no pose is called "${k.pose}"; there are: ${Object.keys(POSES).join(", ")}`);
      }
    }
    for (const [what, L] of [["the camera", K], ...Object.entries(s.move ?? {})]) {
      if (L.some(([t], j) => !Number.isFinite(t) || (j && t <= L[j - 1][0])))
        out.push(`${where}, ${what}: the times of its keys have to rise`);
      if (L.some(([t]) => t < s.from - 1e-6 || t > s.to + 1e-6))
        out.push(`${where}, ${what}: a key lies outside the shot; times are seconds of the film`);
    }
  });
  if (duration && Math.abs(at - duration) > 1e-3)
    out.push(`the last shot ends at ${at}, but film.json has a duration of ${duration}`);
  return out;
}
