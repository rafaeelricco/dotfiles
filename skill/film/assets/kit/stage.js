/* The stage. A film is { bg, draw(t, g), grade(t), cuts: [times of hard cuts] } and every frame is a pure function of its time.
   draw paints one instant. A frame is the average of many instants spread over the open shutter, so motion blur, smooth
   edges, soft shadows and depth of field all come from the same average. Samples are added until the picture stops changing.
   Units are pixels, the origin is the middle of the frame, y points down, z points at the viewer. */
import * as THREE from "three";
import { rgb, halton, clamp } from "./math.js";
import { LIB, COLOR } from "./glsl.js";
import { PAINTS, DUST, USUAL as PAINT_USUAL } from "./paint.js";
import { FX, USUAL as FX_USUAL } from "./fx.js";
import { late } from "./light.js";
import { TRANSITIONS, USUAL as TURN_USUAL, COLOURS, pace } from "./transitions.js";

const VS = `varying vec2 p;varying vec2 gp[3];uniform vec2 hs;uniform float pad;uniform mat4 pl[3];
void main(){p=position.xy*(hs+pad);for(int i=0;i<3;i++)gp[i]=(pl[i]*vec4(p,0.,1.)).xy;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,0.,1.);}`;
const CLIP = `uniform vec4 cl[3];uniform vec2 clr[3];varying vec2 gp[3];
float clipped(){float k=1.;for(int i=0;i<3;i++){if(cl[i].z<=0.)break;float d=sbox(gp[i]-cl[i].xy,cl[i].zw,min(clr[i].x,min(cl[i].z,cl[i].w))),w=max(fwidth(d)*.6,clr[i].y);k=min(k,1.-smoothstep(-w,w,d));}return k;}`;
const BOX = `${LIB}
varying vec2 p;uniform vec2 hs,gd,wipe,split;uniform float ring,sq,r,a,bw,sb,so,sa,soft,ut,mk,lod,hdr,mid,add,turn;uniform vec3 c1,c2,c3,cs,bc,sc,sheen,blur;uniform vec4 crop;uniform sampler2D t;${CLIP}
vec4 tx(vec2 q,float l){vec2 i=mk<.5?vec2(1.):step(vec2(0.),q)*step(q,vec2(1.));return texture2D(t,crop.xy+clamp(q,0.,1.)*crop.zw,l)*i.x*i.y;}
vec4 tl(vec2 q,float l){vec2 i=mk<.5?vec2(1.):step(vec2(0.),q)*step(q,vec2(1.));return textureLod(t,crop.xy+clamp(q,0.,1.)*crop.zw,l)*i.x*i.y;}
vec4 read(vec2 q){
 if(blur.z>.25){vec2 k=blur.zz/(2.*hs);float dens=float(textureSize(t,0).x)*abs(crop.z)/(2.*hs.x),l=log2(max(blur.z*dens*.4,1.));vec4 s=vec4(0.);float w=0.;for(int i=0;i<24;i++){float f=(float(i)+.5)/24.,an=float(i)*2.39996+turn,g=exp(-2.2*f);s+=tl(q+vec2(cos(an),sin(an))*sqrt(f)*k,l)*g;w+=g;}return s/w;}
 if(abs(blur.x)+abs(blur.y)>.5){vec2 k=blur.xy/(2.*hs);vec4 s=vec4(0.);for(int i=0;i<20;i++)s+=tx(q+k*((float(i)+.5)/20.-.5),lod);return s/20.;}
 return tx(q,lod);}
void main(){float R=min(r,min(hs.x,hs.y))*(p.y<0.?1.-sq:1.),d=sbox(p,hs,R),w=max(fwidth(p.y)*.6,soft),m=1.-smoothstep(-w,w,d);vec2 q=p/hs*.5+.5;
 float gt=clamp(dot(p/hs,gd)*.5+.5,0.,1.);vec3 c=mid>0.?(gt<mid?mix(L(c1),L(c3),gt/mid):mix(L(c3),L(c2),(gt-mid)/(1.-mid))):mix(L(c1),L(c2),gt);float ca=1.;
 if(split.y>0.)c=mix(L(cs),c,smoothstep(split.x-split.y,split.x+split.y,q.x));
 c*=hdr;
 if(ut>.5){vec4 x=read(q);if(mk>1.5){vec3 e=x.rgb/max(x.a,1e-3);c=(ut>1.5?e:L(e))*hdr;ca=x.a;if(r<=0.)m=1.;}else if(mk>.5){ca=x.a;m=1.;}else{vec3 e=x.rgb/max(x.a,1e-3);c=mix(c,(ut>1.5?e:L(e))*hdr,x.a);}}
 if(wipe.y>0.)ca*=1.-smoothstep(wipe.x-wipe.y,wipe.x+wipe.y,q.x);else if(wipe.y<0.)ca*=smoothstep(wipe.x+wipe.y,wipe.x-wipe.y,q.x);
 if(ring>0.)ca*=smoothstep(-ring-w,-ring+w,d);
 if(bw>0.)c=mix(c,L(bc),(1.-smoothstep(-w,w,d))*smoothstep(-bw-w,-bw+w,d));
 if(sheen.z!=0.)c+=sheen.z*bell(q.x+q.y*.12-sheen.x,sheen.y);
 float A=m*ca,s=0.;if(sa>0.){float e=sbox(p-vec2(0.,so),hs-sb*.18,R);s=1.-smoothstep(-sb,sb,e);s*=s*sa;}
 gl_FragColor=vec4(c*A+L(sc)*s*(1.-A),(A+s*(1.-A))*(1.-add))*a*clipped();}`;
/* A lit shape: a rounded box with light on its edge. b is its centre and half size, L0 its light (x, y, reach). over: 0 adds light, 1 lays colour. */
const LUM = `${LIB}
varying vec2 p;uniform vec4 b;uniform vec3 c1,c2,lc,L0;uniform float r,a,rim,rw,glow,gw,inn,iw,over;${CLIP}
void main(){float d=sbox(p-b.xy,b.zw,min(r,min(b.z,b.w))),w=max(fwidth(p.y)*.6,.4),m=1.-smoothstep(-w,w,d),l=exp(-dot((p-L0.xy)/L0.z,(p-L0.xy)/L0.z));
 vec3 f=mix(L(c2),L(c1),smoothstep(0.,iw,-d));float q=rim*(.1+.9*l)*bell(d,rw)+glow*l*exp(-max(d,0.)/gw)*(1.-m)+inn*l*exp(min(d,0.)/iw)*m;float k=clamp(q,0.,1.);
 gl_FragColor=(over>.5?vec4(mix(f*m,L(lc),k),max(m,k)):vec4(f*m+L(lc)*q,m))*a*clipped();}`;
/* Shapes that melt into each other. */
const GOO = `${LIB}
varying vec2 p;uniform vec4 s[12];uniform float rr[12];uniform int n;uniform float k,a,glow,gw,hdr;uniform vec3 c1,c2,lc;uniform vec2 span;${CLIP}
void main(){float d=1e5;for(int i=0;i<12;i++){if(i>=n)break;d=smin(d,sbox(p-s[i].xy,s[i].zw,min(rr[i],min(s[i].z,s[i].w))),k);}
 float w=fwidth(p.y)*.6,m=1.-smoothstep(-w,w,d),g=glow*exp(-max(d,0.)/gw)*(1.-m);vec3 c=mix(L(c1),L(c2),smoothstep(span.x,span.y,p.x))*hdr;gl_FragColor=vec4(c*m+L(lc)*g,m)*a*clipped();}`;
/* Part of a ring with round ends. ang is where it starts and where it ends, in turns, clockwise from the top. */
const ARC = `${LIB}
varying vec2 p;uniform float r,w0,a,hdr,cap;uniform vec2 ang;uniform vec3 c1,c2;${CLIP}
void main(){float tau=6.2831853,len=(ang.y-ang.x)*tau,th=mod(atan(p.x,-p.y)-ang.x*tau,tau),d;float R=length(p);
 if(th<=len||len>=tau)d=abs(R-r)-w0;else{vec2 A=r*vec2(sin(ang.x*tau),-cos(ang.x*tau)),B=r*vec2(sin(ang.y*tau),-cos(ang.y*tau));d=cap>.5?min(length(p-A),length(p-B))-w0:max(abs(R-r)-w0,min(th-len,tau-th)*r);}
 float w=fwidth(R)*.6,m=1.-smoothstep(-w,w,d);gl_FragColor=vec4(mix(L(c1),L(c2),th<=len?th/max(len,1e-3):th-len<tau-th?1.:0.)*hdr*m,m)*a*clipped();}`;
const FLAT = `${LIB}
varying vec2 p;uniform vec3 c1,c2;uniform vec4 gr;uniform float a,hdr;${CLIP}
void main(){vec3 c=mix(L(c1),L(c2),clamp(dot(p-gr.xy,gr.zw),0.,1.));gl_FragColor=vec4(c*hdr,1.)*a*clipped();}`;
const LINEV = `attribute vec4 q;varying vec2 p;varying vec2 gp[3];varying vec2 e;uniform mat4 pl[3];void main(){p=position.xy;e=q.xy;for(int i=0;i<3;i++)gp[i]=(pl[i]*vec4(p,0.,1.)).xy;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,0.,1.);}`;
const LINEF = `${LIB}
varying vec2 p;varying vec2 e;uniform vec3 c1,c2;uniform float a,hdr,glow;${CLIP}
void main(){float d=abs(e.x),w=fwidth(e.x),core=glow>0.?1./glow:1.,m=1.-smoothstep(core-w,core,d);float g=glow>0.?exp(-4.5*d*d)*.6*(1.-m):0.;vec3 c=mix(L(c1),L(c2),e.y)*hdr;gl_FragColor=vec4(c*(m+g),m)*a*clipped();}`;
const DUSTV = `${LIB}
#define FORM
attribute vec4 pa,pb,sd;varying vec4 co;varying vec3 fo;varying float sz;uniform float T,size,a,hdr;uniform vec3 c[6];uniform float k[8];vec3 form=vec3(0.,1.,0.);
DUST
void main(){vec3 P=pa.xyz,C=c[0];float S=2.,O=1.;dust(P,S,O,C);fo=form;vec4 e=viewMatrix*modelMatrix*vec4(P,1.);gl_Position=projectionMatrix*e;float d=S*size*2400./max(-e.z,1.);sz=max(d*2.+1.,2.);co=vec4(L(C)*hdr,O*a*min(1.,(d*2.+1.)*(d*2.+1.)*.25));gl_PointSize=sz;}`;
/* form: how far the dot is turned, how thin it is (1 is round), and its shape: 0 a disc, 1 a sheet of paper, 2 a petal. */
const DUSTF =
  "varying vec4 co;varying vec3 fo;varying float sz;uniform float add,round;void main(){float s=sin(fo.x),e=cos(fo.x),n=clamp(fo.y,min(2./sz,1.),1.);vec2 q=mat2(e,-s,s,e)*(gl_PointCoord*2.-1.);if(fo.z>1.5)n*=.80-.45*q.x;q.y/=n;float d=fo.z>.5&&fo.z<1.5?max(abs(q.x)*1.42,abs(q.y)*1.42):length(q),w=min(2.5/(sz*n),1.),m=round>.5?1.-smoothstep(1.-w,1.,d):exp(-4.5*d*d);gl_FragColor=vec4(co.rgb,1.-add)*co.a*m;}";
const QUAD = "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}";
/* Bloom is a chain: halve six times, then come back up adding each size, so light spills near and far. */
const DOWN = `varying vec2 v;uniform sampler2D t;uniform vec2 d;uniform float th,first,lin;${COLOR.replace("uniform float lin;", "")}
vec3 s(vec2 o){vec3 c=texture2D(t,v+o*d).rgb;if(first>.5){if(lin<.5)c=toLin(clamp(c,0.,1.));float m=max(c.r,max(c.g,c.b)),k=max(m-th,0.);k=k*k/(k+th*.35+1e-4);c*=min(k,24.)/max(m,1e-4);}return c;}
void main(){vec3 a=s(vec2(0)),b=s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)),c=s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)),e=s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2));gl_FragColor=vec4(a*.125+b*.125+c*.0625+e*.03125,1.);}`;
const UP = `varying vec2 v;uniform sampler2D t,u;uniform vec2 d;uniform float k;
void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=texture2D(t,v+vec2(i,j)*d).rgb*float((2-abs(i))*(2-abs(j)));gl_FragColor=vec4(texture2D(u,v).rgb+c/16.*k,1.);}`;
const STREAK =
  "varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=vec3(0.);float s=0.;for(int i=-12;i<13;i++){float x=float(i),w=exp(-abs(x)*.16);c+=texture2D(t,v+d*x).rgb*w;s+=w;}gl_FragColor=vec4(c/s,1.);}";
/* Light shafts: every pixel gathers the bright picture along the line to the source. */
const RAYS =
  "varying vec2 v;uniform sampler2D t;uniform vec2 o;uniform float len,fall;void main(){vec3 c=vec3(0.);float s=0.;vec2 e=(o-v)*len;for(int i=0;i<72;i++){float f=(float(i)+.5)/72.,w=pow(1.-f,fall);c+=texture2D(t,v+e*f).rgb*w;s+=w;}gl_FragColor=vec4(c/s,1.);}";
const LENS = `varying vec2 v;uniform sampler2D t,g1,g2,g3;uniform vec2 R,gc;uniform vec3 lift,gain,flashC,streakC;uniform vec4 shock;
uniform float seed,exposure,contrast,saturation,temp,bloom,streak,rays,ca,bulge,vig,grain,bars,flash,fade,tone;${COLOR}
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 at(vec2 w){vec3 c=texture2D(t,w).rgb;return lin>.5?c:toLin(c);}
void main(){vec2 P=vec2(v.x-.5,.5-v.y)*R-gc;float d=length(P),k=shock.z*smoothstep(0.,160.,d)*exp(-pow((d-shock.x)/max(shock.y,1.),2.));vec2 n=P/max(d,1e-3)*vec2(1.,-1.),q=v-.5,w=.5+q*(1.+bulge*(dot(q,q)-.25))-n*k*46./R,e=n*(k*10.+ca*d*.012)/R;
 vec3 c;if(k!=0.||ca>0.){c=vec3(0.);vec3 s=vec3(0.);for(int i=0;i<9;i++){float f=float(i)/4.-1.;vec3 m=vec3(max(0.,f),1.-abs(f),max(0.,-f))+vec3(.02);c+=at(w+e*f*2.)*m;s+=m;}c/=s;}else c=at(w);
 c+=texture2D(g1,w).rgb*bloom+texture2D(g2,w).rgb*streak*streakC+texture2D(g3,w).rgb*rays;
 c*=exposure*vec3(1.+.18*temp,1.,1.-.18*temp);c*=1.-vig*smoothstep(.28,.92,length((v-.5)*vec2(R.x/R.y,1.)*.78));c=c*gain+lift*(1.-min(c,1.));
 if(tone>1.5){c*=.72;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);}else{float m=max(c.r,max(c.g,c.b));if(m>1.)c=mix(c/m,vec3(1.),1.-exp(-.32*(m-1.)));}
 c=toGam(clamp(c,0.,1.));c=mix(vec3(luma(c)),c,saturation);c=(c-.5)*contrast+.5;c=mix(c,flashC,flash)*(1.-fade);
 float y=clamp(luma(c),0.,1.),g=h(floor(v*R)+floor(seed/2.)*17.3)+h(floor(v*R)+floor(seed/2.)*31.7+5.)-1.;c+=grain*g*(.35+1.3*sqrt(y)*(1.-y));
 if(bars>0.)c*=step(bars*.5,v.y)*step(v.y,1.-bars*.5);c+=(h(v*R+seed*91.7)+h(v.yx*R.yx+seed*37.1)-1.)/255.;gl_FragColor=vec4(c,1.);}`;
const NEED = `varying vec2 v;uniform sampler2D t,u;uniform float n,lin;uniform vec2 d;${COLOR.replace("uniform float lin;", "")}
void main(){float e=0.;for(int i=0;i<8;i++)for(int j=0;j<8;j++){vec2 w=v+(vec2(i,j)-3.5)*d;vec3 a=texture2D(t,w).rgb*n,b=texture2D(u,w).rgb*n;if(lin>.5){a=toGam(min(a,1.));b=toGam(min(b,1.));}a=abs(a-b);e=max(e,max(a.r,max(a.g,a.b)));}gl_FragColor=vec4(e);}`;
const PEAK =
  "varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){float e=0.;for(int i=0;i<8;i++)for(int j=0;j<8;j++)e=max(e,texture2D(t,v+(vec2(i,j)-3.5)*d).r);gl_FragColor=vec4(e);}";
const ID = new THREE.Matrix4();
export const GRADE = {
  exposure: 1,
  contrast: 1,
  saturation: 1,
  temp: 0,
  bloom: 0,
  bloomAt: 0.9,
  streak: 0,
  rays: 0,
  raysAt: [0, 0],
  raysLen: 0.9,
  raysFall: 1.6,
  ca: 0,
  bulge: 0,
  vig: 0,
  grain: 0,
  bars: 0,
  flash: 0,
  fade: 0,
  lift: [0, 0, 0],
  gain: [1, 1, 1],
  flashC: "#ffffff",
  streakC: "#9fc4ff",
  shock: [0, 70, 0],
  centre: [0, 0],
  tone: "graphic",
};

export function createStage(canvas, { width: W = 1920, height: H = 1080, fps = 60 } = {}) {
  const r = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    stencil: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  r.autoClear = false;
  r.toneMapping = THREE.NoToneMapping;
  r.outputColorSpace = THREE.LinearSRGBColorSpace;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const LIN = { value: 1 },
    TIME = { value: 0 };
  const target = (w, h, type = THREE.HalfFloatType, deep = false) =>
    new THREE.WebGLRenderTarget(Math.ceil(w), Math.ceil(h), {
      type,
      depthBuffer: deep,
      stencilBuffer: deep,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
  /* A surface can be read while it is written: `a` is the picture, `b` its spare. */
  const surface = (w, h) => ({ w, h, a: target(w, h, THREE.HalfFloatType, true), b: null }),
    main = surface(W, H),
    sumA = target(W, H, THREE.FloatType),
    sumB = target(W, H, THREE.FloatType);
  const pick = (set, name, what) =>
    set[name]
    ?? (() => {
      throw new Error(`no ${what} is called "${name}"; there are: ${Object.keys(set).join(", ")}`);
    })();
  const u = o =>
      Object.fromEntries(
        Object.entries(o).map(([k, value]) => [
          k,
          k === "lin" ? LIN
          : k === "T" ? TIME
          : { value },
        ]),
      ),
    V2 = (x = 0, y = 0) => new THREE.Vector2(x, y),
    V3 = () => new THREE.Vector3(),
    V4 = (...q) => new THREE.Vector4(...q);
  const qs = new THREE.Scene(),
    qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  qm.frustumCulled = false;
  qs.add(qm);
  const full = (fragmentShader, uniforms, extra = {}) =>
    new THREE.ShaderMaterial({
      vertexShader: QUAD,
      fragmentShader,
      uniforms: u(uniforms),
      depthTest: false,
      depthWrite: false,
      ...extra,
    });
  const pass = (m, to) => {
    qm.material = m;
    r.setRenderTarget(to);
    r.render(qs, qc);
  };
  const over = {
    transparent: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  };
  const plus = full(
    "varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=vec4(min(max(texture2D(t,v).rgb,0.),400.),1.);}",
    { t: null },
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
  );
  const mean = full(
      "varying vec2 v;uniform sampler2D t,u;uniform float k;void main(){gl_FragColor=vec4((texture2D(t,v).rgb+texture2D(u,v).rgb)*k,1.);}",
      { t: sumA.texture, u: sumB.texture, k: 1 },
    ),
    avg = target(W, H);
  const need = full(NEED, { t: sumA.texture, u: sumB.texture, n: 1, lin: 1, d: V2(1 / W, 1 / H) }),
    n1 = target(W / 8, H / 8),
    peak = full(PEAK, { t: n1.texture, d: V2(8 / W, 8 / H) }),
    n2 = target(W / 64, H / 64, THREE.FloatType),
    seen = new Float32Array(n2.width * n2.height * 4);
  const chain = Array.from({ length: 7 }, (_, i) => target(W / 2 ** (i + 1), H / 2 ** (i + 1))),
    back = chain.map(c => target(c.width, c.height)),
    down = full(DOWN, { t: null, d: V2(), th: 1, first: 0, lin: 1 }),
    up = full(UP, { t: null, u: null, d: V2(), k: 1 });
  const streak = full(STREAK, { t: null, d: V2() }),
    s1 = target(W / 4, H / 4),
    s2 = target(W / 4, H / 4),
    rays = full(RAYS, { t: null, o: V2(), len: 1, fall: 1.5 }),
    r1 = target(W / 2, H / 2),
    r2 = target(W / 2, H / 2);
  const lens = full(LENS, {
    t: avg.texture,
    g1: back[0].texture,
    g2: s2.texture,
    g3: r2.texture,
    R: V2(W, H),
    gc: V2(),
    lift: V3(),
    gain: V3(),
    flashC: V3(),
    streakC: V3(),
    shock: V4(),
    seed: 0,
    lin: 1,
    exposure: 1,
    contrast: 1,
    saturation: 1,
    temp: 0,
    bloom: 0,
    streak: 0,
    rays: 0,
    ca: 0,
    bulge: 0,
    vig: 0,
    grain: 0,
    bars: 0,
    flash: 0,
    fade: 0,
    tone: 0,
  });

  const D = 2400,
    cam = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / D) * 180) / Math.PI, W / H, 20, 60000),
    scene = new THREE.Scene(),
    root = new THREE.Matrix4().makeScale(1, -1, 1),
    plane = new THREE.PlaneGeometry(2, 2),
    blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.needsUpdate = true;
  cam.matrixAutoUpdate = false;
  cam.matrixWorldAutoUpdate = false;
  cam.updateMatrixWorld = () => {};
  cam.updateProjectionMatrix();
  scene.matrixWorldAutoUpdate = false;
  const base = () => ({
      hs: V2(W, H),
      pad: 0,
      a: 1,
      lin: 1,
      pl: [0, 1, 2].map(() => ID.clone()),
      cl: [0, 1, 2].map(() => V4(0, 0, 0, 0)),
      clr: [0, 1, 2].map(() => V2()),
    }),
    P0 = cam.projectionMatrix.clone();
  const pools = {};
  let order = 0,
    fresh = [],
    M = root.clone(),
    al = 1,
    stack = [],
    here = main,
    clipNow = null;
  const make = (key, vertexShader, fragmentShader, uniforms, geo = plane, dots = false) => {
    const q = (pools[key] ??= { n: 0, L: [] });
    let m = q.L[q.n];
    if (!m) {
      m = new (dots ? THREE.Points : THREE.Mesh)(
        typeof geo === "function" ? geo() : geo,
        new THREE.ShaderMaterial({
          ...over,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader,
          fragmentShader,
          uniforms: u({ ...base(), ...uniforms() }),
        }),
      );
      m.matrixAutoUpdate = false;
      m.matrixWorldAutoUpdate = false;
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
      q.L.push(m);
    }
    q.n++;
    m.renderOrder = order++;
    fresh.push(m);
    return m;
  };
  const E = new THREE.Euler(),
    Q = new THREE.Quaternion(),
    A = V3(),
    B = V3(),
    P = new THREE.Matrix4();
  const place = o => {
    E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ");
    const s = o.s ?? 1;
    return P.compose(
      A.set(o.x ?? 0, o.y ?? 0, o.z ?? 0),
      Q.setFromEuler(E),
      B.set(s * (o.sx ?? 1), s * (o.sy ?? 1), s),
    );
  };
  /* Sets what every flat thing shares. A clip is [x, y, w, h, radius, softness] and stays where it was made, whatever moves inside it. A thing is cut by its own clip and by the ones around it, three in all. */
  const put = (m, o, a) => {
    const v = m.material.uniforms;
    let i = 0;
    m.matrixWorld.copy(M).multiply(place(o));
    v.a.value = a;
    const cut = (c, inv) => {
      if (i > 2) return;
      inv ? v.pl.value[i].multiplyMatrices(inv, m.matrixWorld) : v.pl.value[i].copy(P);
      v.cl.value[i].set(c[0], c[1], Math.max(0.01, c[2] / 2), Math.max(0.01, c[3] / 2));
      v.clr.value[i++].set(c[4] ?? 0, c[5] ?? 0);
    };
    if (o.clip) cut(o.clip);
    for (let q = clipNow; q; q = q.up) cut(q.c, q.inv);
    for (; i < 3; i++) v.cl.value[i].set(0, 0, 0, 0);
    return v;
  };
  const col = (v, c, d) => v.value.fromArray(rgb(c ?? d)),
    list = (v, o, n) => {
      for (let i = 0; i < n; i++) v[i] = o?.[i] ?? 0;
    };
  const flush = () => {
    if (!fresh.length) return;
    for (const m of fresh) m.visible = true;
    r.setRenderTarget(here.a);
    r.render(scene, cam);
    for (const m of fresh) m.visible = false;
    fresh = [];
  };
  const spare = s => (s.b ??= target(s.w, s.h, THREE.HalfFloatType, true));
  const wipeOut = (s, bg) => {
    r.setRenderTarget(s.a);
    if (bg) {
      const c = rgb(bg),
        k = new THREE.Color();
      LIN.value ? k.setRGB(...c, THREE.SRGBColorSpace) : k.setRGB(...c, THREE.LinearSRGBColorSpace);
      r.setClearColor(k, 1);
    } else r.setClearColor(0, 0);
    r.clear();
  };
  const surfaces = {},
    shaders = {},
    fresh8 = () => ({ c: Array.from({ length: 6 }, V3), k: new Array(8).fill(0) });
  const custom = (o, v, usual) => {
    for (let i = 0; i < 6; i++) v.c.value[i].fromArray(rgb(o.c?.[i] ?? o.c?.at(-1) ?? "#ffffff"));
    list(v.k.value, usual ? usual.map((x, i) => o.k?.[i] ?? x) : o.k, 8);
  };
  let BG = "#000000",
    projection = P0,
    nest = 0,
    opened = {};

  const g = {
    W,
    H,
    fps,
    D,
    three: THREE,
    renderer: r,
    sub: { i: 0, n: 1, lens: [0, 0], light: [0, 0], px: [0, 0] },
    push(o) {
      stack.push([M, al]);
      M = M.clone().multiply(place(o));
      al *= o.a ?? 1;
    },
    pop() {
      [M, al] = stack.pop();
    },
    group(o, f) {
      if ((o.a ?? 1) <= 0.002) return;
      g.push(o);
      f();
      g.pop();
    },
    get alpha() {
      return al;
    },
    /* Everything drawn inside f is cut to this rounded box: [x, y, w, h, radius, softness]. A clip inside a clip cuts to both. */
    clip(c, f) {
      const was = clipNow;
      clipNow = { c, inv: M.clone().invert(), up: was };
      f();
      clipNow = was;
    },
    /* A rounded box. fill, fill2, fill3 (at mid) along ang. tex shows a picture; mask: true uses it as a stencil for the fill; cut: true keeps its own alpha.
       blur: [dx, dy] smears it, soften: px defocuses it. split: [0..1, softness, colour] recolours the part before a point. hdr above 1 makes it a light, add: 1 lays it on as light. */
    box(o) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003 || o.w <= 0.2 || o.h <= 0.2) return;
      const v = put(
          make("box", VS, BOX, () => ({
            gd: V2(),
            wipe: V2(),
            split: V2(),
            r: 0,
            bw: 0,
            sb: 0,
            so: 0,
            sa: 0,
            soft: 0,
            ut: 0,
            mk: 0,
            lod: 0,
            ring: 0,
            sq: 0,
            hdr: 1,
            mid: 0,
            add: 0,
            turn: 0,
            c1: V3(),
            c2: V3(),
            c3: V3(),
            cs: V3(),
            bc: V3(),
            sc: V3(),
            sheen: V3(),
            blur: V3(),
            crop: V4(0, 0, 1, 1),
            t: blank,
          })),
          o,
          a,
        ),
        an = o.ang ?? 0;
      v.hs.value.set(o.w / 2, o.h / 2);
      v.r.value = o.r ?? 0;
      col(v.c1, o.fill, "#ffffff");
      col(v.c2, o.fill2 ?? o.fill, "#ffffff");
      col(v.c3, o.fill3 ?? o.fill, "#ffffff");
      v.mid.value = o.fill3 ? (o.mid ?? 0.5) : 0;
      v.gd.value.set(Math.cos(an), Math.sin(an));
      v.hdr.value = o.hdr ?? 1;
      v.add.value = o.add ?? 0;
      v.bw.value = o.bw ?? 0;
      col(v.bc, o.bc, "#e0e0e0");
      v.sa.value = o.sh ?? 0;
      v.sb.value = o.sb ?? 46;
      v.so.value = o.so ?? (o.sb ?? 46) * 0.5;
      col(v.sc, o.sc, "#111111");
      v.soft.value = o.soft ?? 0;
      const lay = o.tex?.isLayer,
        C = o.crop ?? [0, 0, 1, 1];
      v.ut.value =
        o.tex ?
          lay ? 2
          : 1
        : 0;
      v.t.value = o.tex ?? blank;
      v.mk.value =
        o.mask ? 1
        : o.cut || lay ? 2
        : 0;
      v.lod.value = o.lod ?? 0;
      v.ring.value = o.ring ?? 0;
      v.sq.value = o.sq ?? 0;
      if (lay) v.crop.value.set(C[0], 1 - C[1], C[2], -C[3]);
      else v.crop.value.set(...C);
      v.sheen.value.set(...(o.sheen ?? [0, 1, 0]));
      v.wipe.value.set(...(o.wipe ?? [0, 0]));
      v.split.value.set(o.split?.[0] ?? 0, o.split ? Math.max(1e-4, o.split[1]) : 0);
      col(v.cs, o.split?.[2], "#ffffff");
      v.blur.value.set(o.blur?.[0] ?? 0, o.blur?.[1] ?? 0, o.soften ?? 0);
      v.turn.value = g.sub.i * 1.7;
      v.pad.value = Math.max(
        2 + (o.soft ?? 0) * 2,
        o.sh ? (o.sb ?? 46) * 1.7 : 0,
        (Math.abs(o.blur?.[0] ?? 0) + Math.abs(o.blur?.[1] ?? 0)) / 2 + 2,
        (o.soften ?? 0) * 1.1 + 2,
      );
    },
    lum(o) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003) return;
      const v = put(
        make("lum", VS, LUM, () => ({
          b: V4(),
          c1: V3(),
          c2: V3(),
          lc: V3(),
          L0: V3(),
          r: 0,
          rim: 0,
          rw: 1.4,
          glow: 0,
          gw: 60,
          inn: 0,
          iw: 80,
          over: 0,
        })),
        { clip: o.clip },
        a,
      );
      v.b.value.set(o.x ?? 0, o.y ?? 0, o.w / 2, o.h / 2);
      v.r.value = o.r ?? 0;
      col(v.c1, o.fill, "#000000");
      col(v.c2, o.edge ?? o.fill, "#000000");
      col(v.lc, o.light, "#ffffff");
      v.L0.value.set(...(o.L ?? [0, 0, 900]));
      v.rim.value = o.rim ?? 1;
      v.rw.value = o.rw ?? 1.4;
      v.glow.value = o.glow ?? 0;
      v.gw.value = o.gw ?? 60;
      v.inn.value = o.inn ?? 0;
      v.iw.value = o.iw ?? 80;
      v.over.value = o.over ?? 0;
    },
    /* shapes: up to twelve [x, y, w, h, r]. k is how far apart they start to melt. */
    goo(o) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003) return;
      const v = put(
        make("goo", VS, GOO, () => ({
          s: Array.from({ length: 12 }, () => V4()),
          rr: new Array(12).fill(0),
          n: 0,
          k: 1,
          glow: 0,
          gw: 70,
          hdr: 1,
          c1: V3(),
          c2: V3(),
          lc: V3(),
          span: V2(-960, 960),
        })),
        o,
        a,
      );
      v.n.value = o.shapes.length;
      o.shapes.forEach((q, i) => {
        v.s.value[i].set(q[0], q[1], Math.max(0.1, q[2] / 2), Math.max(0.1, q[3] / 2));
        v.rr.value[i] = q[4] ?? 1e4;
      });
      v.k.value = Math.max(0.01, o.k ?? 60);
      v.glow.value = o.glow ?? 0;
      v.gw.value = o.gw ?? 70;
      v.hdr.value = o.hdr ?? 1;
      col(v.c1, o.fill, "#ffffff");
      col(v.c2, o.fill2 ?? o.fill, "#ffffff");
      col(v.lc, o.light ?? o.fill, "#ffffff");
      v.span.value.set(...(o.span ?? [-W / 2, W / 2]));
    },
    arc(o) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003 || o.to <= o.from) return;
      const v = put(
        make("arc", VS, ARC, () => ({ r: 0, w0: 1, hdr: 1, cap: 1, ang: V2(), c1: V3(), c2: V3() })),
        o,
        a,
      );
      v.hs.value.set(o.r + o.w, o.r + o.w);
      v.pad.value = 2;
      v.r.value = o.r;
      v.w0.value = o.w / 2;
      v.cap.value = o.cap ?? 1;
      v.hdr.value = o.hdr ?? 1;
      v.ang.value.set(o.from ?? 0, o.to ?? 1);
      col(v.c1, o.fill, "#ffffff");
      col(v.c2, o.fill2 ?? o.fill, "#ffffff");
    },
    /* A vector shape from vector(). mask: 1 cuts it out of everything drawn later with clipped: 1, so what is behind shows through. */
    shape(o) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003) return;
      const m = make("shape", VS.replace("position.xy*(hs+pad)", "position.xy"), FLAT, () => ({
          c1: V3(),
          c2: V3(),
          gr: V4(),
          hdr: 1,
        })),
        v = put(m, o, a),
        q = m.material;
      m.geometry = o.geo;
      col(v.c1, o.fill, "#ffffff");
      col(v.c2, o.fill2 ?? o.fill, "#ffffff");
      v.gr.value.set(...(o.along ?? [0, 0, 0, 0]));
      v.hdr.value = o.hdr ?? 1;
      q.colorWrite = !o.mask;
      q.stencilWrite = !!(o.mask || o.clipped);
      q.stencilRef = 1;
      q.stencilFunc = o.mask ? THREE.AlwaysStencilFunc : THREE.NotEqualStencilFunc;
      q.stencilZPass = o.mask ? THREE.ReplaceStencilOp : THREE.KeepStencilOp;
    },
    /* A line through points [[x, y], ...]. trim draws only part of it, taper thins the ends, glow gives it a halo that many times its width. */
    path(pts, o = {}) {
      const a = al * (o.a ?? 1),
        n = pts.length;
      if (a <= 0.003 || n < 2) return;
      const S = [0];
      for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const len = S[n - 1],
        [t0, t1] = (o.trim ?? [0, 1]).map(x => clamp(x) * len),
        K = [];
      const at = s => {
        let i = 1;
        while (i < n - 1 && S[i] < s) i++;
        const f = clamp((s - S[i - 1]) / Math.max(1e-6, S[i] - S[i - 1]));
        return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f, s];
      };
      if (t1 - t0 < 0.01) return;
      const m = make(
          "path",
          LINEV,
          LINEF,
          () => ({ c1: V3(), c2: V3(), hdr: 1, glow: 0 }),
          () => new THREE.BufferGeometry(),
        ),
        v = put(m, o, a);
      K.push(at(t0));
      for (let i = 0; i < n; i++) if (S[i] > t0 + 1e-3 && S[i] < t1 - 1e-3) K.push([pts[i][0], pts[i][1], S[i]]);
      K.push(at(t1));
      const c = K.length,
        pos = new Float32Array(c * 6),
        q = new Float32Array(c * 8),
        ix = [],
        hw = ((o.w ?? 4) / 2) * (o.glow ? o.glow : 1);
      for (let i = 0; i < c; i++) {
        const p = K[Math.max(0, i - 1)],
          z = K[Math.min(c - 1, i + 1)],
          dx = z[0] - p[0],
          dy = z[1] - p[1],
          l = Math.hypot(dx, dy) || 1,
          f = (K[i][2] - t0) / (t1 - t0),
          k = hw * (o.taper ? Math.min(1, Math.min(f, 1 - f) / o.taper + 0.02) : 1);
        for (const s of [0, 1]) {
          const e = s ? 1 : -1;
          pos.set([K[i][0] - (dy / l) * k * e, K[i][1] + (dx / l) * k * e, 0], (i * 2 + s) * 3);
          q.set([e, K[i][2] / len, 0, 0], (i * 2 + s) * 4);
        }
        if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      }
      m.geometry.dispose();
      m.geometry = new THREE.BufferGeometry();
      m.geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      m.geometry.setAttribute("q", new THREE.BufferAttribute(q, 4));
      m.geometry.setIndex(ix);
      col(v.c1, o.fill, "#ffffff");
      col(v.c2, o.fill2 ?? o.fill, "#ffffff");
      v.hdr.value = o.hdr ?? 1;
      v.glow.value = o.glow ?? 0;
    },
    /* A moving surface from paint.js inside a rounded box: g.paint('silk', { c: [...colours], k: [...numbers] }). Fills the frame unless w and h are given. */
    paint(name, o = {}) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003) return;
      const v = put(
        make(
          "paint:" + name,
          VS,
          `${LIB}varying vec2 p;uniform vec2 hs;uniform float T,r,a,hdr,soft,add;uniform vec3 c[6];uniform float k[8];${CLIP}\n${pick(PAINTS, name, "surface")}\nvoid main(){vec2 q=p/hs*.5+.5;float d=sbox(p,hs,min(r,min(hs.x,hs.y))),w=max(fwidth(p.y)*.6,soft),m=1.-smoothstep(-w,w,d);vec4 x=paint(p,q);gl_FragColor=vec4(L(max(x.rgb,0.))*hdr,1.-add)*x.a*m*a*clipped();}`,
          () => ({ ...fresh8(), T: 0, r: 0, hdr: 1, soft: 0, add: 0 }),
        ),
        o,
        a,
      );
      v.hs.value.set((o.w ?? W + 80) / 2, (o.h ?? H + 80) / 2);
      v.pad.value = 2 + (o.soft ?? 0) * 2;
      v.r.value = o.r ?? 0;
      v.soft.value = o.soft ?? 0;
      v.hdr.value = o.hdr ?? 1;
      v.add.value = o.add ?? 0;
      custom(o, v, PAINT_USUAL[name]);
      v.T = o.t === undefined ? TIME : { value: o.t };
    },
    /* A cloud from dust(): thousands of points moved by a formula from paint.js. add: 1 makes them light. */
    dust(name, geo, o = {}) {
      const a = al * (o.a ?? 1);
      if (a <= 0.003) return;
      const m = make(
          "dust:" + name,
          DUSTV.replace("DUST", pick(DUST, name, "cloud")),
          DUSTF,
          () => ({ ...fresh8(), T: 0, size: 1, hdr: 1, add: 0, round: 1 }),
          geo,
          true,
        ),
        v = put(m, o, a);
      m.geometry = geo;
      v.size.value = o.size ?? 1;
      v.hdr.value = o.hdr ?? 1;
      v.add.value = o.add ?? 0;
      v.round.value = o.soft ? 0 : 1;
      custom(o, v, PAINT_USUAL[name]);
      v.T = o.t === undefined ? TIME : { value: o.t };
    },
    /* Runs a whole-frame effect from fx.js over what has been drawn so far. */
    fx(name, o = {}) {
      flush();
      const m = (shaders["fx:" + name] ??= full(
          `varying vec2 v;uniform sampler2D t;uniform vec2 R;uniform float T,seed;uniform vec3 c[6];uniform float k[8];${LIB}\nvec4 S(vec2 w){return texture2D(t,w);}\n${pick(FX, name, "effect")}\nvoid main(){gl_FragColor=fx(v);}`,
          { t: null, R: V2(), T: 0, seed: 0, lin: 1, ...fresh8() },
        )),
        v = m.uniforms,
        b = spare(here);
      v.t.value = here.a.texture;
      v.R.value.set(here.w, here.h);
      v.T.value = o.t ?? TIME.value;
      v.seed.value = g.sub.i;
      custom(o, v, FX_USUAL[name]);
      pass(m, b);
      r.clearStencil();
      here.b = here.a;
      here.a = b;
    },
    /* Draws f on its own surface and returns the picture as a texture for g.box({ tex }) or a 3D material. Units inside are pixels of that surface. */
    layer(key, f, { w = W, h = H, bg } = {}) {
      const s = (surfaces[`${key}|${w}|${h}`] ??= surface(w, h)),
        was = [here, M, al, stack, clipNow, cam.projectionMatrix.clone(), cam.matrixWorld.clone(), fresh];
      flush();
      fresh = [];
      here = s;
      M = root.clone();
      al = 1;
      stack = [];
      clipNow = null;
      wipeOut(s, bg);
      if (w !== W || h !== H) {
        const c = cam.projectionMatrix;
        c.copy(P0);
        c.elements[0] *= W / w;
        c.elements[5] *= H / h;
        c.elements[8] += (g.sub.px[0] * 2) / w;
        c.elements[9] += (g.sub.px[1] * 2) / h;
        cam.projectionMatrixInverse.copy(c).invert();
      }
      g.cam();
      f();
      flush();
      [here, M, al, stack, clipNow] = was;
      fresh = [];
      cam.projectionMatrix.copy(was[5]);
      cam.projectionMatrixInverse.copy(was[5]).invert();
      cam.matrixWorld.copy(was[6]);
      cam.matrixWorldInverse.copy(was[6]).invert();
      s.a.texture.isLayer = true;
      return s.a.texture;
    },
    /* Two scenes and a way from one to the other, 0 to 1. Both keep moving. Outside 0..1 only one of them is drawn. */
    transition(name, p, first, second, o = {}) {
      const p0 = (opened[name + nest + (o.key ?? "")] ??= p);
      if (p0 <= 0) return first();
      if (p0 >= 1) return second();
      const id = `${nest++}${o.key ?? ""}`,
        size = { w: here.w, h: here.h, bg: o.bg ?? BG },
        a = g.layer("from" + id, first, size),
        b = g.layer("to" + id, second, size);
      nest--;
      flush();
      const m = (shaders["tr:" + name] ??= full(
          `varying vec2 v;uniform sampler2D ta,tb;uniform vec2 R;uniform float T,p,seed;uniform vec3 c[6];uniform float k[8];${LIB}\nvec3 A(vec2 w){return texture2D(ta,w).rgb;}vec3 B(vec2 w){return texture2D(tb,w).rgb;}vec3 Am(vec2 w){return A(1.-abs(1.-mod(w,2.)));}vec3 Bm(vec2 w){return B(1.-abs(1.-mod(w,2.)));}\n${pick(TRANSITIONS, name, "transition")}\nvoid main(){gl_FragColor=vec4(tr(v),1.);}`,
          { ta: null, tb: null, tm: blank, R: V2(), T: 0, p: 0, seed: 0, lin: 1, ...fresh8() },
        )),
        v = m.uniforms;
      v.ta.value = a;
      v.tb.value = b;
      v.tm.value = o.tex ?? blank;
      v.R.value.set(here.w, here.h);
      v.T.value = TIME.value;
      v.p.value = pace(name, p, o.ease, p0);
      v.seed.value = g.sub.i;
      custom({ ...o, c: o.c ?? COLOURS[name] }, v, TURN_USUAL[name]);
      pass(m, here.a);
    },
    /* Lays a surface over the current picture. Used by world.js. */
    lay(texture, { a = 1, add = 0 } = {}) {
      flush();
      const m = (shaders.lay ??= full(
        `varying vec2 v;uniform sampler2D t;uniform float a,add;${COLOR}\nvoid main(){vec4 x=texture2D(t,v);if(lin<.5&&x.a>0.)x.rgb=toGam(x.rgb/x.a)*x.a;gl_FragColor=vec4(x.rgb*a,x.a*a*(1.-add));}`,
        { t: null, a: 1, add: 0, lin: 1 },
        over,
      ));
      m.uniforms.t.value = texture;
      m.uniforms.a.value = a * al;
      m.uniforms.add.value = add;
      pass(m, here.a);
    },
    flush,
    surface,
    target,
    pass,
    full,
    get here() {
      return here;
    },
    get time() {
      return TIME.value;
    },
    cam(o = {}) {
      flush();
      E.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ");
      Q.setFromEuler(E);
      A.set(0, 0, D / (o.zoom ?? 1)).applyQuaternion(Q);
      cam.matrixWorld.compose(
        B.set((o.x ?? 0) + A.x, -(o.y ?? 0) + A.y, (o.z ?? 0) + A.z),
        Q,
        new THREE.Vector3(1, 1, 1),
      );
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    },
    /* Where a point of the current group lands on the frame, in pixels from the middle. */
    project(x, y, z = 0) {
      const v = new THREE.Vector4(x, y, z, 1).applyMatrix4(M).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(P0);
      return [(v.x / v.w) * (W / 2), -(v.y / v.w) * (H / 2)];
    },
  };

  /* A frame next to a hard cut shows only its own side: an instant that falls across the cut is mirrored back, so the blur stays and the scenes do not mix. */
  const sided = (x, t, cuts = []) =>
    cuts.reduce(
      (v, c) =>
        t >= c - 1e-6 ?
          v < c ?
            2 * c - v
          : v
        : v >= c ? 2 * c - v - 1e-6
        : v,
      x,
    );
  const disc = (i, a, b) => {
    const q = Math.sqrt(halton(i + 1, a)),
      th = halton(i + 1, b) * Math.PI * 2;
    return [q * Math.cos(th), q * Math.sin(th)];
  };
  const instant = (t, film, i, sh, into) => {
    const jx = halton(i + 1, 2) - 0.5,
      jy = halton(i + 1, 3) - 0.5;
    projection.copy(P0);
    projection.elements[8] += (jx * 2) / W;
    projection.elements[9] += (jy * 2) / H;
    cam.projectionMatrix.copy(projection);
    cam.projectionMatrixInverse.copy(projection).invert();
    g.sub = { i, px: [jx, jy], lens: disc(i, 5, 7), light: disc(i, 7, 11), mirror: disc(i, 11, 13) };
    if (!i) opened = {};
    order = 0;
    for (const q of Object.values(pools)) q.n = 0;
    fresh = [];
    M = root.clone();
    al = 1;
    stack = [];
    clipNow = null;
    here = main;
    BG = typeof film.bg === "function" ? film.bg(t) : (film.bg ?? "#000000");
    wipeOut(main, BG);
    g.cam();
    TIME.value = Math.max(0, sided(t + (late(i) + 1 / 512 - 0.5) * sh, t, film.cuts));
    film.draw(TIME.value, g);
    flush();
    plus.uniforms.t.value = main.a.texture;
    pass(plus, into);
  };
  projection = P0.clone();
  /* Blocks of the frame where the first half of the samples still disagrees with the second. */
  const unsettled = n => {
    need.uniforms.n.value = 2 / n;
    pass(need, n1);
    pass(peak, n2);
    r.readRenderTargetPixels(n2, 0, 0, n2.width, n2.height, seen);
    let k = 0;
    for (let i = 0; i < seen.length; i += 4) if (seen[i] > 0.1) k++;
    return k;
  };
  const clear = s => {
    r.setRenderTarget(s);
    r.setClearColor(0, 1);
    r.clear();
  };

  return {
    renderer: r,
    g,
    /* quality: { least, most } samples, both powers of two, and shutter, the share of a frame that is exposed. Returns how many samples were used. */
    frame(
      t,
      film,
      {
        least = 16,
        most = film.most ?? 64,
        shutter = typeof film.shutter === "function" ? film.shutter(t) : (film.shutter ?? 0.6),
      } = {},
    ) {
      LIN.value = film.display ? 0 : 1;
      const sh = shutter / fps;
      clear(sumA);
      clear(sumB);
      let n = least;
      for (let i = 0; i < n; i++) instant(t, film, i, sh, i < n / 2 ? sumA : sumB);
      while (n < most && unsettled(n) > 3) {
        plus.uniforms.t.value = sumB.texture;
        pass(plus, sumA);
        clear(sumB);
        for (let i = n; i < n * 2; i++) instant(t, film, i, sh, sumB);
        n *= 2;
      }
      mean.uniforms.k.value = 1 / n;
      pass(mean, avg);
      const o = { ...GRADE, ...film.grade?.(t) },
        v = lens.uniforms;
      for (const k of [
        "exposure",
        "contrast",
        "saturation",
        "temp",
        "bloom",
        "streak",
        "rays",
        "ca",
        "bulge",
        "vig",
        "grain",
        "bars",
        "flash",
        "fade",
      ])
        v[k].value = o[k];
      for (const k of ["lift", "gain", "flashC", "streakC"]) v[k].value.fromArray(rgb(o[k]));
      v.shock.value.set(o.shock[0], o.shock[1], o.shock[2], 0);
      v.gc.value.set(...o.centre);
      v.tone.value = o.tone === "film" ? 2 : 0;
      v.seed.value = Math.round(t * fps) % 997;
      if (o.bloom > 0 || o.streak > 0 || o.rays > 0) {
        chain.forEach((c, i) => {
          const from = i ? chain[i - 1] : avg;
          down.uniforms.t.value = from.texture;
          down.uniforms.d.value.set(1 / from.width, 1 / from.height);
          down.uniforms.first.value = i ? 0 : 1;
          down.uniforms.th.value = o.bloomAt;
          pass(down, c);
        });
        for (let i = chain.length - 2; i >= 0; i--) {
          const from = i === chain.length - 2 ? chain[i + 1] : back[i + 1];
          up.uniforms.t.value = from.texture;
          up.uniforms.u.value = chain[i].texture;
          up.uniforms.d.value.set(1 / from.width, 1 / from.height);
          up.uniforms.k.value = 0.85;
          pass(up, back[i]);
        }
      }
      if (o.streak > 0) {
        streak.uniforms.t.value = chain[1].texture;
        streak.uniforms.d.value.set(3 / W, 0);
        pass(streak, s1);
        streak.uniforms.t.value = s1.texture;
        streak.uniforms.d.value.set(14 / W, 0);
        pass(streak, s2);
        streak.uniforms.t.value = s2.texture;
        streak.uniforms.d.value.set(44 / W, 0);
        pass(streak, s1);
        streak.uniforms.t.value = s1.texture;
        streak.uniforms.d.value.set(5 / W, 0);
        pass(streak, s2);
      }
      if (o.rays > 0) {
        rays.uniforms.o.value.set(0.5 + o.raysAt[0] / W, 0.5 - o.raysAt[1] / H);
        rays.uniforms.fall.value = o.raysFall;
        rays.uniforms.t.value = back[1].texture;
        rays.uniforms.len.value = o.raysLen;
        pass(rays, r1);
        rays.uniforms.t.value = r1.texture;
        rays.uniforms.len.value = o.raysLen / 24;
        rays.uniforms.fall.value = 0;
        pass(rays, r2);
      }
      pass(lens, null);
      r.getContext().finish();
      return n;
    },
  };
}

export function texture(c, { linear = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 16;
  t.flipY = false;
  t.premultiplyAlpha = true;
  t.generateMipmaps = !linear;
  t.minFilter = linear ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  return t;
}
export const image = src =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => {
      const t = texture(i);
      t.needsUpdate = true;
      t.size = [i.naturalWidth, i.naturalHeight];
      ok(t);
    };
    i.onerror = () => no(new Error("missing picture " + src));
    i.src = src;
  });
/* Paints once on a 2D canvas and keeps the result as a texture. */
export const plate = (w, h, f) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  f(c.getContext("2d"), w, h);
  return texture(c);
};
/* Contours as flat x,y lists, the outline first and then its openings, moved so that (cx, cy) is the origin. */
export function vector(contours, cx = 0, cy = 0) {
  const V = contours.map(c =>
      Array.from({ length: c.length / 2 }, (_, i) => new THREE.Vector2(c[i * 2] - cx, c[i * 2 + 1] - cy)),
    ),
    f = THREE.ShapeUtils.triangulateShape(V[0], V.slice(1)),
    P = V.flat(),
    g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(P.flatMap(v => [v.x, v.y, 0])), 3));
  g.setIndex(f.flat());
  return g;
}
/* Points for g.dust. f(i) returns { a: [x, y, z, w], b: [x, y, z, w], s: [four random numbers] }: two places and a character. */
export const dust = (n, f) => {
  const K = { a: new Float32Array(n * 4), b: new Float32Array(n * 4), s: new Float32Array(n * 4) };
  for (let i = 0; i < n; i++) {
    const o = f(i);
    for (const k of ["a", "b", "s"]) for (let j = 0; j < 4; j++) K[k][i * 4 + j] = o[k]?.[j] ?? 0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("pa", new THREE.BufferAttribute(K.a, 4));
  g.setAttribute("pb", new THREE.BufferAttribute(K.b, 4));
  g.setAttribute("sd", new THREE.BufferAttribute(K.s, 4));
  return g;
};
