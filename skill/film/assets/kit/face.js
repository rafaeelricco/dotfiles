/* What letters are made of. face(g, name, draw, { k, c }) runs draw(), which puts words on the frame with say, put, label or anything else, and shows them as metal, glass, a block, a neon tube and so on.
   Every way in, out and to live works inside draw, because the material is made anew from what the letters are at that instant.
   A group around it may move, scale and turn it flat; a tilt or a g.clip belongs inside draw. */
import * as THREE from "three";
import { LIB } from "./glsl.js";
import { rgb } from "./math.js";
import { asRelief } from "./type.js";

/* A dark studio seen in polished things: a bright horizon, a lamp overhead, a cool one low behind, and two tall ones that travel round. r: the way one looks, y up. */
const STUDIO = `
vec3 studio(vec3 r,float t){float a=atan(r.x,r.z),y=r.y+.05*sin(a*3.+t*.7),b=mod(a-t*.55+3.14159,6.28318)-3.14159,e=mod(b+4.8,6.28318)-3.14159;
 vec3 s=y<0.?mix(vec3(.015,.016,.024),vec3(.20,.19,.21),smoothstep(-.02,-.5,y))*smoothstep(-1.15,-.5,y)+vec3(.35,.5,.8)*bell(y+.86,.07):mix(vec3(1.15,1.1,1.04),vec3(.05,.07,.12),smoothstep(0.,.5,y));
 s+=vec3(2.4)*smoothstep(.58,.74,y)*smoothstep(1.02,.86,y);
 return s+vec3(3.4,3.3,3.1)*(exp(-pow(abs(b)/.17,6.))+.55*exp(-pow(abs(e)/.09,6.)))*smoothstep(-.7,-.25,r.y)*smoothstep(.85,.4,r.y);}`;

export const FACE = {
  /* Polished metal, blown up from the outline. The letters' own colour is the metal's: white is chrome, #ffd27a gold. k: how fast the lamps travel .5, ripple 0, roundness 1. On a light ground keep bloom low or take a darker metal such as #9aa3b5. */
  metal: {
    relief: true,
    k: [0.5, 0, 1],
    glsl:
      STUDIO
      + `
vec4 face(vec2 w){vec4 x=I(w);if(x.a<.004)return vec4(x.rgb,0.);vec3 q=relief(w),n=normalize(vec3(q.xy*k[2],q.z+1e-4));
 if(k[1]>0.){vec3 s=stir(px(w)/90.,T*.8);n=normalize(n+vec3(s.yz*.25*k[1],0.));}
 vec3 r=reflect(vec3(0.,0.,-1.),vec3(n.x,-n.y,n.z)),tint=tone(x),s=mix(vec3(.22),studio(r,T*k[0]),smoothstep(.04,.34,n.z));float f=pow(1.-n.z,5.);
 return vec4(s*mix(pow(tint,vec3(1.+.7*exp(-3.*luma(s)))),vec3(1.),f),1.)*x.a+halo(x,tint);}`,
  },
  /* Clear glass, blown up from the outline: it bends what has been drawn before it. The letters' own colour tints it. k: how far it bends 60, colour split .25, frost 0, speed of the lamps .4 */
  glass: {
    relief: true,
    k: [60, 0.25, 0, 0.4],
    glsl:
      STUDIO
      + `
vec4 face(vec2 w){vec4 x=I(w);if(x.a<.004)return vec4(x.rgb,0.);vec3 q=relief(w),n=normalize(vec3(q.xy,q.z+1e-4)),tint=tone(x),b=vec3(0.),m=vec3(0.);vec2 o=-n.xy*k[0]*pose.z*(.35+.65*(1.-n.z));
 for(int i=0;i<7;i++){float f=(float(i)+J())/7.,h=float(i)*2.39996+J()*6.28;vec3 e=max(vec3(1.-2.*f,1.-abs(2.*f-1.),2.*f-1.),0.);b+=lit(texture2D(under,uv(px(w)+o*(1.+k[1]*(f-.5))+vec2(cos(h),sin(h))*sqrt(f)*k[2]))).rgb*e;m+=e;}b/=m;
 vec3 r=reflect(vec3(0.,0.,-1.),vec3(n.x,-n.y,n.z)),s=studio(r,T*k[3]);float f=.04+.96*pow(1.-n.z,3.5);
 float e=length(n.xy),low=smoothstep(.2,.95,n.y);b=b*pow(tint,vec3(.6+4.*q.z))*(1.12-.5*smoothstep(.6,1.,e))+b*tint*low*.9+tint*.05;
 b*=1.-smoothstep(.25,.9,luma(b))*(.08+.55*smoothstep(.2,.95,e));
 return vec4(mix(b,s*1.2,f*.8)+max(s-1.,0.)*.22+.05*smoothstep(.75,1.,e),1.)*x.a+halo(x,tint);}`,
  },
  /* A solid block behind the letters. c: its side in the light, its side in the shade. k: which way it goes .8 (turns with the angle), how deep 90 (about a third of the letters' size is good, so give small and large text a call each), light left at the far end .55, edge of light on the face .5 */
  block: {
    k: [0.8, 90, 0.55, 0.5],
    c: ["#7d7f92", "#1b1c28"],
    glsl: `
vec2 out_(vec2 w,float r){vec2 e=r/R;return vec2(A(w-vec2(e.x,0.))-A(w+vec2(e.x,0.)),A(w+vec2(0.,e.y))-A(w-vec2(0.,e.y)));}
vec4 face(vec2 w){vec4 x=I(w);const vec2 sun=vec2(-.42,-.907);float a=k[0]+pose.w,len=k[1]*pose.z;vec2 d=vec2(cos(a),-sin(a))/R;
 x.rgb*=1.+k[3]*max(dot(out_(w,1.6*pose.z),sun),0.);if(x.a>.996||len<.3)return x;
 float N=clamp(ceil(len*.5),6.,110.),st=len/N,s=0.,lo=0.,hi=-1.;for(int i=0;i<110;i++){if(float(i)>=N)break;s=(float(i)+J())*st;if(A(w-d*s)>.5){hi=s;break;}lo=s;}
 if(hi<0.)return x;for(int i=0;i<5;i++){float m=(lo+hi)*.5;if(A(w-d*m)>.5)hi=m;else lo=m;}
 vec2 n=normalize(out_(w-d*hi,2.)+1e-5);float l=smoothstep(-.9,.7,dot(n,sun));vec3 s0=mix(L(c[1]),L(c[0]),l)*mix(1.,k[2],hi/len)*(1.-.45*exp(-hi/(5.*pose.z)));
 return x+vec4(s0,1.)*(1.-x.a);}`,
  },
  /* The words are windows: `through` draws what is seen in them. The wall they are cut into throws its shadow inside. k: shadow dx 0, dy 10, softness 14, darkness .55 */
  window: {
    k: [0, 10, 14, 0.55],
    glsl: `
vec4 face(vec2 w){float a=A(w);if(a<.004)return vec4(0.);float s=0.;for(int i=0;i<16;i++){float f=(float(i)+J())/16.,h=float(i)*2.39996+J()*6.28;s+=1.-A(uv(px(w)-(vec2(k[0],k[1])+vec2(cos(h),sin(h))*sqrt(f)*k[2])*pose.z));}
 return vec4(lit(texture2D(thru,w)).rgb*(1.-k[3]*s/16.),1.)*a;}`,
  },
  /* Letters that flow into each other where they come close, like drops. k: how far they reach 14. At 0 they are the plain letters. */
  melt: {
    k: [14],
    soft: k => [k[0]],
    glsl: `
vec4 face(vec2 w){if(k[0]<.5)return I(w);vec4 b=lit(texture2D(soft0,w));float f=fwidth(b.a),a=smoothstep(.44-f,.44+f,b.a);return vec4(b.rgb/max(b.a,1e-3),1.)*a;}`,
  },
  /* Printed with a rubber stamp: rough edges, too much ink at the rim, too little in places. k: how rough 1, how worn .5, pattern 1 */
  ink: {
    k: [1, 0.5, 1],
    soft: () => [3],
    glsl: `
vec4 face(vec2 w){vec2 o=own(w),q=o+k[2]*37.;vec4 x=I(w),b=lit(texture2D(soft0,w));float e=(fbm(q*.11)-.47)*.9+(noise(q*.55)-.5)*.35,f=fwidth(b.a)*.8+.02,a=smoothstep(.5-f,.5+f,b.a+e*.55*k[0]);
 float worn=fbm(q*.012+3.)*.75+fbm(q*.05)*.35,hole=smoothstep(.02,-.05,worn-(noise(q*.42)*.6+noise(q*.9)*.4)*.55-.42+.42*k[1]),rim=smoothstep(.98,.6,b.a);
 vec3 tint=b.rgb/max(b.a,1e-3);return vec4(tint*mix(1.12,.86,rim),1.)*a*(1.-hole*.9*(1.-rim*.5))*(.93+.07*noise(q*.2));}`,
  },
  /* A glass tube bent into letters. The brightness of the letters, hdr, is the light in it, so the way in called neon makes it start like one; with hdr 0 the dark glass is left. Thin letters or an outline look best. k: glow 1, light on the wall 1, distance to the wall 18 */
  neon: {
    k: [1, 1, 18],
    soft: () => [7, 40, 260],
    glsl: `
vec4 face(vec2 w){vec4 x=I(w),n=lit(texture2D(soft0,w)),g=lit(texture2D(soft1,w)),h=lit(texture2D(soft2,w));vec3 wall=lit(texture2D(under,w)).rgb;
 float body=smoothstep(.12,.3,n.a),shade=texture2D(soft0,uv(px(w)-vec2(.35,1.)*k[2]*pose.z)).a;
 vec3 tube=n.rgb/max(n.a,1e-3);vec3 core=mix(tube,vec3(luma(tube))*1.6+tube,smoothstep(.5,1.,x.a));
 vec3 l=core*body+(n.rgb*.6+g.rgb*.9)*k[0]+(h.rgb*2.2+g.rgb*.3)*k[1]*(wall*6.+.02);
 return vec4(l+vec3(.05,.055,.065)*body,body*.85+(1.-body)*.45*shade);}`,
  },
};

const HEAD = `varying vec2 v;uniform sampler2D ink,hill,under,thru,soft0,soft1,soft2;uniform vec2 R;uniform float T,seed;uniform vec4 pose;uniform vec3 c[6];uniform float k[8];
${LIB}
float J(){return fract(seed*.61803399+.5);}
vec2 px(vec2 w){return vec2(w.x-.5,.5-w.y)*R;}vec2 uv(vec2 p){return vec2(p.x,-p.y)/R+.5;}
vec4 lit(vec4 x){if(lin<.5&&x.a>0.)x.rgb=toLin(clamp(x.rgb/x.a,0.,1.))*x.a;return x;}
vec4 I(vec2 w){return lit(texture2D(ink,w));}float A(vec2 w){return texture2D(ink,w).a;}
/* The place on the letters themselves, so that wear moves with them. */
vec2 own(vec2 w){return rot(pose.w)*(px(w)-pose.xy)/pose.z;}
/* What a letter is made of, and the glow around it, which has light but covers nothing. */
vec3 tone(vec4 x){return min(x.rgb/x.a,2.);}vec4 halo(vec4 x,vec3 c){return vec4(max(x.rgb-c*x.a,0.),0.);}
vec3 relief(vec2 w){vec4 x=texture2D(hill,w);return x.a>.004?x.xyz/x.a:vec3(0.,0.,1.);}
`;
const HALF =
  "varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){gl_FragColor=(texture2D(t,v+d*vec2(1,1))+texture2D(t,v+d*vec2(-1,1))+texture2D(t,v+d*vec2(1,-1))+texture2D(t,v+d*vec2(-1,-1)))*.25;}";
const SMEAR =
  "varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec4 s=vec4(0.);float w=0.;for(int i=-9;i<10;i++){float x=float(i)/9.,g=exp(-3.5*x*x);s+=texture2D(t,v+d*x)*g;w+=g;}gl_FragColor=s/w;}";

/* The surface a skin takes when it is blown up inside an outline, 0 at the edge. Solved on a small copy of the letter first and then on larger ones, each starting from the one before. */
const swollen = new WeakMap();
const swell = q => {
  if (swollen.has(q.t)) return swollen.get(q.t);
  const from = q.t.image,
    k = Math.min(1, 460 / (from.width / q.w)),
    sizes = [];
  for (let s = k; s === k || Math.min(from.width, from.height) * s > 10; s /= 2)
    sizes.unshift([Math.max(4, Math.round(from.width * s)), Math.max(4, Math.round(from.height * s))]);
  let u, w0, h0, A;
  for (const [w, h] of sizes) {
    const c = document.createElement("canvas"),
      x = c.getContext("2d");
    c.width = w;
    c.height = h;
    x.imageSmoothingQuality = "high";
    x.drawImage(from, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data,
      v = new Float32Array(w * h);
    A = new Float32Array(w * h);
    for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3] / 255;
    if (u)
      for (let y = 0; y < h; y++)
        for (let X = 0; X < w; X++) {
          const a = Math.min(w0 - 1.001, Math.max(0, ((X + 0.5) * w0) / w - 0.5)),
            b = Math.min(h0 - 1.001, Math.max(0, ((y + 0.5) * h0) / h - 0.5)),
            i = a | 0,
            j = b | 0,
            e = a - i,
            f = b - j,
            o = j * w0 + i;
          v[y * w + X] =
            ((u[o] * (1 - e) + u[o + 1] * e) * (1 - f) + (u[o + w0] * (1 - e) + u[o + w0 + 1] * e) * f) * (w / w0) ** 2;
        }
    for (let n = 0; n < 40; n++)
      for (let y = 1; y < h - 1; y++)
        for (let X = 1 + ((y + n) & 1); X < w - 1; X += 2) {
          const i = y * w + X,
            now = (v[i - 1] + v[i + 1] + v[i - w] + v[i + w] + 4 * A[i]) / (4 + 8 * (1 - A[i]));
          v[i] += 1.6 * (now - v[i]);
        }
    u = v;
    w0 = w;
    h0 = h;
  }
  const em = w0 / q.w,
    half = THREE.DataUtils.toHalfFloat,
    make = f => {
      const d = new Uint16Array(w0 * h0 * 4);
      for (let y = 0; y < h0; y++)
        for (let X = 0; X < w0; X++) {
          const i = y * w0 + X,
            o = ((h0 - 1 - y) * w0 + X) * 4,
            a = Math.min(1, A[i] * 4),
            l = X && X < w0 - 1 && y && y < h0 - 1,
            gx = l ? (u[i + 1] - u[i - 1]) / 2 : 0,
            gy = l ? (u[i + w0] - u[i - w0]) / 2 : 0,
            s = f((-0.5 * gx) / em, (-0.5 * gy) / em, Math.sqrt(Math.max(0, u[i])) / em);
          for (let j = 0; j < 3; j++) d[o + j] = half(s[j] * a);
          d[o + 3] = half(a);
        }
      const t = new THREE.DataTexture(d, w0, h0, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.isLayer = true;
      t.needsUpdate = true;
      return t;
    };
  const r = [make((x, y, z) => [0, 0, z]), make((x, y) => [x, y, 0]), make((x, y) => [-y, x, 0])];
  q.t.addEventListener("dispose", () => r.forEach(t => t.dispose()));
  swollen.set(q.t, r);
  return r;
};

const mats = {},
  targets = {},
  V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
let deep = 0;
const spare = (g, slot, w, h) => (targets[`${slot}|${w}|${h}`] ??= g.target(w, h));
const run = (g, name, code, u, to) => {
  const m = (mats[name] ??= g.full(code, { t: null, d: V2() }));
  m.uniforms.t.value = u.t;
  m.uniforms.d.value.set(...u.d);
  g.pass(m, to);
  return to.texture;
};
/* The picture t out of focus by r pixels, on a surface just large enough for it. */
const soften = (g, t, r, slot) => {
  let { w, h } = g.here;
  const d = [r / w, r / h];
  for (let s = 2; s <= r / 5; s *= 2) {
    const e = [0.5 / w, 0.5 / h];
    w = Math.ceil(w / 2);
    h = Math.ceil(h / 2);
    t = run(g, "half", HALF, { t, d: e }, spare(g, slot + s, w, h));
  }
  t = run(g, "smear", SMEAR, { t, d: [d[0], 0] }, spare(g, slot + "x", w, h));
  return run(g, "smear", SMEAR, { t, d: [0, d[1]] }, spare(g, slot + "y", w, h));
};
export function face(g, name, draw, { k = [], c = [], a = 1, through } = {}) {
  const F = FACE[name];
  if (!F) throw new Error(`no material is called "${name}"; there are: ${Object.keys(FACE).join(", ")}`);
  const { w, h } = g.here,
    [x, y] = g.project(0, 0),
    [x1, y1] = g.project(100, 0),
    s = Math.hypot(x1 - x, y1 - y) / 100,
    rz = Math.atan2(y1 - y, x1 - x),
    layer = (part, f, o = { x, y, s, rz }) => g.layer(`face${deep}${part}`, () => g.group(o, f), { w, h }),
    K = Array.from({ length: 8 }, (_, i) => k[i] ?? F.k?.[i] ?? 0);
  deep++;
  const ink = layer("ink", draw),
    hill = F.relief ? layer("hill", () => asRelief(swell, draw)) : null,
    thru = through ? layer("thru", through, {}) : null;
  g.flush();
  const soft = (F.soft?.(K) ?? []).map((r, i) => soften(g, ink, Math.max(0.5, r * s), `soft${deep}${i}`));
  deep--;
  const m = (mats["face:" + name] ??= g.full(`${HEAD}${F.glsl}\nvoid main(){gl_FragColor=face(v);}`, {
      ink: null,
      hill: null,
      under: null,
      thru: null,
      soft0: null,
      soft1: null,
      soft2: null,
      R: V2(),
      T: 0,
      seed: 0,
      lin: 1,
      pose: new THREE.Vector4(),
      c: Array.from({ length: 6 }, () => new THREE.Vector3()),
      k: new Array(8).fill(0),
    })),
    u = m.uniforms,
    to = spare(g, `face${deep}`, w, h);
  u.ink.value = ink;
  u.hill.value = hill;
  u.thru.value = thru;
  soft.forEach((q, i) => {
    u["soft" + i].value = q;
  });
  u.under.value = g.here.a.texture;
  u.R.value.set(w, h);
  u.seed.value = g.sub.i;
  u.pose.value.set(x, y, s, rz);
  u.k.value = K;
  for (let i = 0; i < 6; i++) u.c.value[i].fromArray(rgb(c[i] ?? F.c?.[i] ?? "#ffffff"));
  g.pass(m, to);
  g.lay(to.texture, { a });
}
