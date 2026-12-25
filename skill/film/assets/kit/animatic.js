/* Draws the plan of shots.json with plain solids and hard cuts, to settle cameras, places and times before anything is made real. A shot whose footage has come back shows the footage instead.
   src/film.js: export { animatic as default } from "kit/animatic.js". For shapes of your own: export default A => animatic(A, { crane: (THREE, solid) => object }), one metre high, standing on y 0 and facing z; it is stretched to the size of the thing. solid(geometry, shade) makes a mesh in the colour of the thing, shade 1 or darker. Leave world.js out of such a film: it changes how three.js lights everything. */
import * as THREE from "three";
import { cover, clip, size as sizeOf } from "./footage.js";
import { body, cameraAt, faults, fovOf, held, shotAt, thingAt } from "./shots.js";

const GREY = "#9a9da3",
  SKY = "#c9d3df",
  GROUND = "#7d8187";
/* Lines on the ground every metre and every ten, which show speed and scale. Far away they melt into the ground. */
const lined = m => {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 onG;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nonG=(modelMatrix*vec4(position,1.)).xz;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 onG;float rule(float s,float w){vec2 q=onG/s,f=fwidth(q),d=abs(fract(q-.5)-.5),l=1.-smoothstep(vec2(w)-f*.5,vec2(w)+f*.5,d);return max(l.x*(1.-smoothstep(.15,.5,f.x)),l.y*(1.-smoothstep(.15,.5,f.y)));}",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb*=1.-.16*rule(1.,.012)-.3*rule(10.,.0025)-.3*rule(100.,.0004);",
      );
  };
  return m;
};
/* Puts a rod with round ends between two joints. */
const bone = ({ rod, ends }, a, b, r) => {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    long = A.distanceTo(B);
  ends.forEach((e, i) => e.position.copy(i ? B : A) && e.scale.setScalar(r));
  rod.position.copy(A).lerp(B, 0.5);
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  rod.scale.set(r, long, r);
};
const SHAPES = {
  box: (_, solid) => solid(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  ball: (_, solid) => solid(new THREE.SphereGeometry(0.5, 48, 32).translate(0, 0.5, 0)),
  pill: (_, solid) => solid(new THREE.CapsuleGeometry(0.25, 0.5, 12, 32).scale(2, 1, 2).translate(0, 0.5, 0)),
  /* A box with a band for every storey of three metres. */
  tower: (_, solid, o) => {
    const g = new THREE.Group(),
      h = o.size?.[1] ?? 1,
      n = Math.min(60, Math.max(1, Math.round(h / 3)));
    g.add(solid(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)));
    for (let i = 0; i < n; i++)
      g.add(solid(new THREE.BoxGeometry(1.01, 0.4 / n, 1.01).translate(0, (i + 0.6) / n, 0), 0.55));
    return g;
  },
};

/* The film of a plan: what src/film.js has to export. */
export function animatic(A, shapes = {}) {
  const plan = A.data?.shots,
    { width: W, height: H, stage } = A;
  if (!plan) throw new Error('film.json has to name the plan: "data": { "shots": "shots.json" }');
  const bad = faults(plan, { duration: A.duration, shapes: Object.keys(shapes) });
  if (bad.length) throw new Error(`shots.json: ${bad.join("; ")}`);
  const r = stage.renderer,
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 6000),
    into = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }),
    sun = new THREE.DirectionalLight("#fff4e2", 2.4),
    ground = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000).rotateX(-Math.PI / 2),
      lined(new THREE.MeshLambertMaterial({ color: GROUND })),
    );
  ground.receiveShadow = true;
  ground.position.y = -0.002;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(ground, sun, sun.target, new THREE.HemisphereLight("#dfe9f7", "#a5a29c", 1.7));

  const parts = Object.entries(plan.things ?? {}).map(([name, o]) => {
    const solid = (geometry, shade = 1) => {
        const c = new THREE.Color(o.colour ?? GREY).multiplyScalar(shade),
          mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: c }));
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
      },
      kind = o.shape ?? "box",
      [w, h, d] = o.size ?? [1, 1, 1],
      whole = new THREE.Group();
    whole.rotation.order = "YZX";
    const one = () => {
      if (kind !== "person") {
        const q = (shapes[kind] ?? SHAPES[kind])(THREE, solid, o);
        return { root: q };
      }
      const knob = () => solid(new THREE.SphereGeometry(1, 24, 16)),
        root = new THREE.Group(),
        rod = () => {
          const q = { rod: solid(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true)), ends: [knob(), knob()] };
          root.add(q.rod, ...q.ends);
          return q;
        },
        q = {
          root,
          head: knob(),
          nose: solid(new THREE.BoxGeometry(1, 1, 1), 0.45),
          trunk: rod(),
          neck: rod(),
          rods: Array.from({ length: 8 }, rod),
        };
      root.add(q.head, q.nose);
      return q;
    };
    const all = [[0, 0, 0], ...(o.copies ?? [])].map(([x, y, z, ...own]) => {
      const q = one();
      q.root.position.set(x, y, z);
      if (kind !== "person") q.root.scale.set(...(own.length === 3 ? own : [w, h, d]));
      whole.add(q.root);
      return q;
    });
    scene.add(whole);
    return { name, whole, all, h, person: kind === "person" };
  });
  const pose = ({ whole, all, h, name, person }, t, shot) => {
    const s = thingAt(plan, t, name, shot);
    whole.visible = s.shown;
    whole.position.set(...s.at);
    whole.rotation.set((s.lean * Math.PI) / 180, (s.turn * Math.PI) / 180, (-s.roll * Math.PI) / 180);
    whole.scale.setScalar(s.size);
    if (!person) return;
    const b = body(h, s.pose, s.stride),
      up = new THREE.Vector3(...b.head).sub(new THREE.Vector3(...b.chest)).normalize(),
      front = new THREE.Vector3(1, 0, 0).cross(up);
    for (const q of all) {
      q.head.position.set(...b.head);
      q.head.scale.setScalar(h * 0.065);
      q.nose.position.set(...b.head).addScaledVector(front, h * 0.06);
      q.nose.scale.setScalar(h * 0.03);
      q.nose.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
      bone(q.trunk, b.hips, b.chest, h * 0.08);
      bone(q.neck, b.chest, b.head, h * 0.03);
      [...b.legs, ...b.arms]
        .flatMap(([a, k, e], i) => [
          [a, k, i],
          [k, e, i],
        ])
        .forEach(([a, k, i], j) => bone(q.rods[j], a, k, b.r * (i < 2 ? 1 : 0.7)));
    }
  };
  const draw = (t, g) => {
    const shot = shotAt(plan, t);
    if (shot.take && !A.boxes) {
      const { clip: name, from = 0, at = [0.5, 0.5], zoom = 1 } = shot.take;
      return g.box({
        w: W,
        h: H,
        tex: clip(name, from + t - shot.from),
        crop: cover(...sizeOf(name), W, H, { at, zoom }),
      });
    }
    const c = cameraAt(plan, t, shot),
      far = Math.hypot(...c.at.map((v, i) => v - c.look[i])),
      hand = held(t, c, shot.hand),
      px = g.sub.px;
    g.flush();
    for (const p of parts) pose(p, t, shot);
    cam.fov = fovOf(c.lens, W, H);
    cam.near = Math.min(1, Math.max(0.02, far * 0.01));
    cam.position.set(...hand.at);
    /* Straight down there is no up to hold on to: then the top of the frame is away from z. */
    cam.up.set(0, 1, 0);
    if (Math.hypot(c.at[0] - c.look[0], c.at[2] - c.look[2]) < 1e-3 * far) cam.up.set(0, 0, -1);
    cam.lookAt(...hand.look);
    cam.rotateZ((-hand.roll * Math.PI) / 180);
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] += (px[0] * 2) / W;
    cam.projectionMatrix.elements[9] += (px[1] * 2) / H;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    /* The sun lights as much of the set as this shot can show. */
    const wide = Math.min(400, Math.max(3, far * 2)),
      s = sun.shadow.camera;
    sun.target.position.set(...c.look);
    sun.position.set(c.look[0] + wide * 0.9, c.look[1] + wide * 1.7, c.look[2] + wide * 1.1);
    s.left = s.bottom = -wide;
    s.right = s.top = wide;
    s.near = 0.1;
    s.far = wide * 5;
    s.updateProjectionMatrix();
    sun.shadow.normalBias = wide * 0.002;
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(into);
    r.setClearColor(new THREE.Color(plan.sky ?? SKY), 1);
    r.clear();
    r.render(scene, cam);
    g.lay(into.texture);
  };
  return {
    bg: SKY,
    most: 32,
    draw,
    grade: () => ({ vig: 0, grain: 0 }),
    cuts: plan.shots.slice(1).map(s => s.from),
  };
}
