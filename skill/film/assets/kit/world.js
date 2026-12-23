/* Real depth: a three.js room drawn into the same frame. Any unit works; about 1 to 10 for the size of the set is easiest.
   Every instant of a frame moves the lens, the lamps and one piece of the sky, so focus blur, soft shadows, the dark where things
   touch and the light a floor throws back are real averages, not filters. Give such a film `most: 128`. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { SVGLoader } from "three/addons/loaders/SVGLoader.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { clamp, decay, ex, inOut, inOutS, keys, lerp, ramp, rnd, smooth, toLinear } from "./math.js";
import { NOISE } from "./glsl.js";
export { THREE };

const TAU = Math.PI * 2,
  V3 = (...q) => new THREE.Vector3(...q),
  color = c => new THREE.Color().setRGB(...toLinear(c), THREE.LinearSRGBColorSpace);
/* Even sequences for the pieces of sky. Any 16, 32, 64 or 128 of them in a row have the same mean, so a frame that needed fewer instants is not darker. */
const UP = [128, 192, 160, 240, 136, 204, 170, 255],
  DOWN = [128, 192, 96, 144, 232, 92, 142, 197],
  WAVE = [128, 64, 32, 16, 8, 4, 2, 1];
const even = (i, V) => {
  let x = 0;
  for (let n = i, k = 0; n; n >>= 1, k++) if (n & 1) x ^= V[k];
  const n = i < 16 ? 16 : 2 ** Math.floor(Math.log2(i));
  return (Math.floor((x / 256) * n) + 0.5) / n;
};
const toward = (y, turn) => {
  const q = Math.sqrt(1 - y * y),
    a = turn * TAU;
  return V3(q * Math.cos(a), y, q * Math.sin(a));
};
/* A point of a disc becomes one of a bell curve: most of a blur is near its middle. */
const bell = ([x, y]) => {
  const q = Math.hypot(x, y) || 1,
    n = Math.sqrt(-Math.log(1 - 0.96 * q * q)) / q;
  return [x * n, y * n];
};

/* ---- Light ----
   Matte light comes only from lamps, from the sky and from the floor. The sky is one lamp that stands somewhere else on the dome at every instant,
   and a second one looks up from below and brings back what the floor throws. Reflections come only from studio(): cards of light, the lamps as
   discs, the floor with its shadows, and a room that is the colour of the backdrop behind the set and dark on the side of the camera, as a real studio is. */
const CARDS = 8,
  LAMPS = 4,
  share = {
    card: { value: new Float32Array(CARDS * 16) },
    orb: { value: new Float32Array(LAMPS * 12) },
    room: { value: new Float32Array(40) },
  };
const STUDIO = `
uniform vec4 card[ ${CARDS * 4} ], orb[ ${LAMPS * 3} ], room[ 10 ];
#define HIGH room[ 0 ].rgb
#define LOW room[ 1 ].rgb
#define FLOOR room[ 2 ]
#define FAR room[ 3 ]
#define ANSWER room[ 4 ].w
#define LIFT room[ 5 ].w
#define MIDDLE room[ 6 ]
#define NEAR room[ 7 ].rgb
#define SHARP( r ) ( 1. - smoothstep( .2, .45, r ) )
float band( float x, float w ) { return .5 * ( tanh( clamp( ( 1. - x ) / w, -6., 6. ) ) + tanh( clamp( ( 1. + x ) / w, -6., 6. ) ) ); }
#ifdef AROUND
uniform samplerCube around; uniform vec4 core;
#endif
vec3 ground( vec3 q );
vec3 studio( vec3 p, vec3 r, float rough ) {
	float s = rough * rough * 1.3 + .002, b = smoothstep( -.45 - s, .75 + s, dot( r.xz, room[ 8 ].xy ) ); vec3 c = mix( mix( NEAR, LOW, b ), HIGH, smoothstep( -s, .85 + s, r.y ) );
	vec3 q = p + r * max( p.y - FLOOR.w, 0. ) / max( -r.y, .01 ); c = mix( c, mix( ground( q ), NEAR, ( 1. - b ) * smoothstep( .8, 3.5, length( q.xz - MIDDLE.xz ) / MIDDLE.w ) ), smoothstep( .6 * s, -.6 * s - .004, r.y ) );
	for ( int i = 0; i < ${CARDS}; i ++ ) {
		vec4 a = card[ i * 4 ], x = card[ i * 4 + 1 ], y = card[ i * 4 + 2 ], k = card[ i * 4 + 3 ]; if ( k.a <= 0. ) break;
		vec3 n = cross( x.xyz, y.xyz ); float d = dot( r, n ), t = dot( a.xyz - p, n ) / ( abs( d ) > 1e-5 ? d : 1e-5 ); if ( t <= 0. ) continue;
		vec3 h = p + r * t - a.xyz; float w = s * t; c += k.rgb * band( dot( h, x.xyz ), a.w + w * length( x.xyz ) ) * band( dot( h, y.xyz ), a.w + w * length( y.xyz ) );
	}
	for ( int i = 0; i < ${LAMPS}; i ++ ) {
		vec4 a = orb[ i * 3 ], b = orb[ i * 3 + 1 ], d = orb[ i * 3 + 2 ]; if ( a.w <= 0. ) continue;
		vec3 o = a.xyz - p; float t = dot( o, r ); if ( t <= 0. ) continue;
		float w = s * t, R = sqrt( a.w * a.w + w * w ), m = clamp( w / R + .06, 0., 1. );
		c += b.rgb * SHARP( rough ) * ( a.w * a.w / ( R * R ) ) * smoothstep( 1. + m, 1. - m, length( o - r * t ) / R ) * smoothstep( d.w - .05, d.w + .05, dot( normalize( -o ), d.xyz ) );
	}
	return c;
}`;
/* What stands between a point and a lamp: a is 1 when nothing does, rgb is the colour of what does, below zero when light passes through it.
   The shadow map is compared where the middle of its own texel lies on the plane of the surface, so a surface never shades itself and a shadow starts exactly at the foot. */
const REACH = `
#ifdef USE_SHADOWMAP
vec4 reach( sampler2D m, vec2 size, vec4 c ) {
	vec3 q = c.xyz / c.w, a = dFdx( q ), b = dFdy( q ); float k = a.x * b.y - a.y * b.x; vec2 w = ( floor( q.xy * size ) + .5 ) / size, e = w - q.xy;
	float z = q.z + clamp( ( ( b.y * a.z - a.y * b.z ) * e.x + ( a.x * b.z - b.x * a.z ) * e.y ) / ( abs( k ) > 1e-14 ? k : 1e-14 ), -.012, .012 );
	vec4 s = textureLod( m, w, 0. ); return vec4( s.gba, any( greaterThan( abs( q.xy - .5 ), vec2( .5 ) ) ) || c.w <= 0. ? 1. : step( min( z, 1. ), s.r ) );
}
vec3 past( vec4 s, float k ) { return mix( s.r < 0. ? - s.rgb : s.rgb * k, vec3( 1. ), s.a ); }
#endif`;
const ROOM = `${REACH}
#if defined( STANDARD ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
#define IN_ROOM
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#if NUM_SPOT_LIGHT_COORDS > 0
uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
#endif
${STUDIO}
/* 0 on the set, 1 where the floor has become the backdrop. */
float faraway( vec3 q ) { return smoothstep( .12, .8, length( q.xz - MIDDLE.xz ) / FAR.w ); }
/* A thing in front of the sky sends some light of its own colour. */
vec3 sky( vec3 p ) { return past( reach( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalShadowMatrix[ 0 ] * vec4( p, 1. ) ), ANSWER ); }
/* The same, but the piece of sky is as wide as the gap to its neighbours. Four looks around find how far away the thing is that blocks the light, and five more are spread over the width that belongs to that distance, so no steps show in a wide shadow and the foot of a thing stays sharp. */
float above( float z, float s ) { return s < 1. ? max( z - s, 0. ) : 0.; }
vec3 skies( vec3 p ) {
	vec3 q = ( directionalShadowMatrix[ 0 ] * vec4( p, 1. ) ).xyz, a = dFdx( q ), b = dFdy( q ), here = sky( p ), sum = here; float k = a.x * b.y - a.y * b.x, wide = .18 * max( q.z, 0. ), t = PI2 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + room[ 0 ].w );
	if ( any( greaterThan( abs( q.xy - .5 ), vec2( .5 + wide ) ) ) ) return here;
	vec2 g = clamp( vec2( b.y * a.z - a.y * b.z, a.x * b.z - b.x * a.z ) / ( abs( k ) > 1e-14 ? k : 1e-14 ), -40., 40. ); float gap = above( q.z, textureLod( directionalShadowMap[ 0 ], q.xy, 0. ).r ), most = gap;
	for ( int i = 0; i < 4; i ++ ) { float r = wide * ( .15 + .25 * float( i ) ); vec2 o = r * vec2( cos( t ), sin( t ) ); t += 2.4; float d = above( q.z + dot( g, o ), textureLod( directionalShadowMap[ 0 ], q.xy + o, 0. ).r ); if ( d * .18 > r ) most = max( most, d ); }
	if ( most <= 0. ) return here;
	for ( int i = 0; i < 5; i ++ ) { float r = .18 * most * sqrt( ( float( i ) + .5 ) * .2 ); vec2 o = r * vec2( cos( t ), sin( t ) ); t += 2.4; vec4 s = textureLod( directionalShadowMap[ 0 ], q.xy + o, 0. ); float d = above( q.z + dot( g, o ), s.r ); sum += max( d, gap ) * .18 > r ? past( vec4( s.gba, step( d, 0. ) ), ANSWER ) : here; }
	return sum / 6.;
}
/* The light that leaves the floor at q. */
vec3 ground( vec3 q ) {
	vec3 v = ( viewMatrix * vec4( q, 1. ) ).xyz, n = ( viewMatrix * vec4( 0., 1., 0., 0. ) ).xyz, e = directionalLights[ 0 ].color * room[ 4 ].y * sky( q ); IncidentLight l;
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		getSpotLightInfo( spotLights[ i ], v, l ); e += l.color * max( dot( n, l.direction ), 0. ) * past( reach( spotShadowMap[ i ], spotLightShadows[ i ].shadowMapSize, spotLightMatrix[ i ] * vec4( q, 1. ) ), 0. );
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHTS > 0
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointLightInfo( pointLights[ i ], v, l ); e += l.color * max( dot( n, l.direction ), 0. ); }
	#endif
	return mix( e * FLOOR.rgb * RECIPROCAL_PI, FAR.rgb, faraway( q ) );
}
/* On a glossy surface a lamp is seen as a shape, by studio(); its own glint would show every instant as a dot. */
float glint = 1.;
void RE_Direct_Room( const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight o ) {
	vec3 a = o.directSpecular;
	#ifdef USE_CLEARCOAT
	vec3 b = clearcoatSpecularDirect;
	#endif
	RE_Direct_Physical( l, p, n, v, cn, m, o ); o.directSpecular = mix( o.directSpecular, a, 1. - glint * ( 1. - SHARP( m.roughness ) ) );
	#ifdef USE_CLEARCOAT
	clearcoatSpecularDirect = mix( clearcoatSpecularDirect, b, 1. - glint * ( 1. - SHARP( m.clearcoatRoughness ) ) );
	#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Room
#endif`;
const SKY = `
#ifdef IN_ROOM
vec3 roomP = cameraPosition + ( vec4( geometryPosition, 0. ) * viewMatrix ).xyz; {
	vec3 a = roomP + inverseTransformDirection( geometryNormal, viewMatrix ) * LIFT, d = room[ 5 ].xyz; glint = 0.; directLight.visible = true;
	directLight.direction = directionalLights[ 0 ].direction; directLight.color = directionalLights[ 0 ].color * ( receiveShadow ? skies( a ) : vec3( 1. ) );
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	vec4 s = reach( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalShadowMatrix[ 1 ] * vec4( a, 1. ) );
	vec3 g = ground( roomP - d * max( roomP.y - FLOOR.w, 0. ) / min( d.y, -.01 ) );
	directLight.direction = directionalLights[ 1 ].direction; directLight.color = PI2 * ( receiveShadow ? mix( s.r < 0. ? - s.rgb * g : s.rgb * ANSWER * FAR.rgb, g, s.a ) : g );
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); glint = 1.;
}
#endif`;
const SHINE = `
#ifdef IN_ROOM
	{
		vec3 r = reflect( - geometryViewDir, geometryNormal ); r = inverseTransformDirection( normalize( mix( r, geometryNormal, material.roughness * material.roughness ) ), viewMatrix );
		vec3 c = studio( roomP, r, material.roughness );
		#ifdef AROUND
		if ( core.w > 0. ) { vec3 q = roomP - core.xyz; float b = dot( q, r ); vec4 s = textureLod( around, q + r * ( sqrt( max( b * b - dot( q, q ) + core.w * core.w, 0. ) ) - b ), log2( 1. + 210. * material.roughness * material.roughness ) ); c = mix( c, s.rgb / max( s.a, .001 ), s.a ); }
		#endif
		radiance += c;
		#ifdef USE_CLEARCOAT
		clearcoatRadiance += studio( roomP, inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix ), material.clearcoatRoughness );
		#endif
	}
#endif`;
const chunk = THREE.ShaderChunk,
  cutIn = (name, from, to, into) => {
    const s = chunk[name],
      i = s.indexOf(from),
      j = to ? s.indexOf(to, i) + to.length : i + from.length;
    if (i < 0 || j < i) throw new Error("this three.js version lays out its lights differently; use 0.180.0");
    chunk[name] = s.slice(0, i) + into + s.slice(j);
  };
chunk.shadowmap_pars_fragment += ROOM;
chunk.lights_fragment_maps += SHINE;
cutIn(
  "lights_fragment_begin",
  "#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )",
  "#pragma unroll_loop_end\n#endif",
  SKY,
);
cutIn(
  "lights_fragment_begin",
  "getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0",
  "",
  "past( reach( spotShadowMap[ i ], spotLightShadow.shadowMapSize, vSpotLightCoord[ i ] ), 0. ) : vec3( 1. )",
);
Object.assign(THREE.ShaderLib.physical.uniforms, share);
/* Shadow maps hold a depth and the colour of the thing that casts it. */
const casts = own => {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.customProgramCacheKey = () => "own";
  m.onBeforeCompile = s => {
    s.uniforms.own = { value: own };
    s.vertexShader =
      "varying vec3 mine;\n"
      + s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n#ifdef USE_INSTANCING_COLOR\nmine = instanceColor;\n#else\nmine = vec3( 1. );\n#endif",
      );
    s.fragmentShader =
      "uniform vec3 own;varying vec3 mine;\n"
      + s.fragmentShader.replace("packDepthToRGBA( fragCoordZ )", "vec4( fragCoordZ, own * mine )");
  };
  return m;
};

/* ---- Materials ---- */
const physical = (c, o) => new THREE.MeshPhysicalMaterial({ color: color(c), ...o });
/* Hard plastic under a clear coat. o takes any field of three's MeshPhysicalMaterial, here and in the materials below. */
export const glossy = (c, o = {}) =>
  physical(c, { roughness: 0.4, specularIntensity: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, ...o });
/* Clay: no shine, a little velvet at the edges. */
export const soft = (c, o = {}) =>
  physical(c, {
    roughness: 0.9,
    specularIntensity: 0.3,
    sheen: 0.3,
    sheenRoughness: 0.55,
    sheenColor: color(c).lerp(new THREE.Color(1, 1, 1), 0.35),
    ...o,
  });
const METALS = { chrome: "#e9ebef", gold: "#ffc869", copper: "#f7a27c", steel: "#b8bcc4", dark: "#4a4d55" };
/* A colour, or one of chrome, gold, copper, steel, dark. */
export const metal = (c = "chrome", o = {}) => physical(METALS[c] ?? c, { roughness: 0.08, metalness: 1, ...o });
/* Metal with fine lines along `axis`, so its reflections stretch across them. The lines follow the surface around a corner. */
export function brushed(c = "steel", { axis = [1, 0, 0], grain = 1, ...o } = {}) {
  const m = metal(c, { roughness: 0.22, ...o });
  m.customProgramCacheKey = () => "brushed";
  m.onBeforeCompile = s => {
    s.uniforms.axis = { value: V3(...axis) };
    s.uniforms.fine = { value: grain };
    const both = "uniform vec3 axis;varying vec3 one,two,own,out_;\n";
    s.vertexShader =
      both
      + s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
	own = position; out_ = normal; mat3 turned = normalMatrix;
	#ifdef USE_INSTANCING
	turned = turned * mat3( instanceMatrix );
	#endif
	one = turned * axis; two = turned * axis.yzx;`,
      );
    s.fragmentShader =
      both
      + `uniform float fine;
float tick( vec2 p ) { vec3 q = fract( p.xyx * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float hair( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f ); return mix( mix( tick( i ), tick( i + vec2( 1., 0. ) ), f.x ), mix( tick( i + vec2( 0., 1. ) ), tick( i + 1. ), f.x ), f.y ) - .5; }
`
      + s.fragmentShader.replace(
        "#include <clearcoat_normal_fragment_maps>",
        `#include <clearcoat_normal_fragment_maps>
	#ifdef IN_ROOM
	{
		vec3 n = normalize( out_ ); float end = smoothstep( .75, .9, abs( dot( n, axis ) ) ); vec3 a = cross( n, mix( axis, axis.yzx, end ) ), across = cross( normal, mix( one, two, end ) ); float k = min( length( a ) * 3., 1. ); a = normalize( a + 1e-5 );
		vec2 c = vec2( dot( own, a ) * 150., dot( own, cross( a, n ) ) * 1.6 ) * fine; float h = ( hair( c ) + .6 * hair( c * 2.3 ) ) * abs( 2. * end - 1. );
		normal = normalize( normal + across / max( length( across ), .001 ) * k * ( room[ 8 ].z * .13 + h * .05 ) ); diffuseColor.rgb *= 1. + .4 * h;
	}
	#endif`,
      );
  };
  return m;
}
/* Glass bends what stands behind it. frost blurs it, milk (0 to 1) mixes in white light, depth is how thick it must be to reach its colour, index how strongly it bends. */
export function glass(c = "#ffffff", { frost = 0, milk = 0, depth = 1, index = 1.45, spread = 0.02, ...o } = {}) {
  const m = physical("#000000", {
      roughness: Math.max(0.04, frost * 0.8),
      transparent: true,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      ...o,
    }),
    tint = color(c);
  m.color.copy(tint).multiplyScalar(milk);
  m.userData.glass = {
    shade: new THREE.Color(...tint.toArray().map(v => -clamp(2 * v * (0.92 - 0.3 * milk) - 1, 1e-3))),
  };
  m.customProgramCacheKey = () => "glass";
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, BENT, {
      tint: { value: tint },
      bend: { value: new THREE.Vector4(index, spread, frost, milk) },
      deep: { value: 1 / depth },
    });
    s.fragmentShader = s.fragmentShader
      .replace(
        "void main() {",
        `${THROUGH}\nvoid main() {\n	if ( gl_FragCoord.z > texelFetch( seenZ, ivec2( gl_FragCoord.xy ), 0 ).r ) discard;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
	{ vec3 n = inverseTransformDirection( normal, viewMatrix ), v = normalize( roomP - cameraPosition ); float f = .04 + .96 * pow( 1. - clamp( - dot( v, n ), 0., 1. ), 5. ); float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + room[ 0 ].w );
	vec4 a = through( roomP, v, n, bend.x + bend.y * wave.w, j ); outgoingLight += a.rgb * wave.rgb * ( 1. - f ) * ( 1. - bend.w ); diffuseColor.a = max( a.a, max( f, bend.w ) ); }\n#include <opaque_fragment>`,
      );
  };
  return m;
}
/* In a picture a ray is a straight line and its depth changes evenly along it. This walks from a to b until the ray is behind what the picture shows, unless it is so far behind that it passes at the back of it. Returns the part of the way it went; 1 is all of it. */
const WALK = `
float meets( sampler2D z, mat4 vi, vec3 a, vec3 b, float j, float thick ) {
	vec4 row = vec4( vi[ 0 ].w, vi[ 1 ].w, vi[ 2 ].w, vi[ 3 ].w ); float was = 0.;
	for ( int i = 0; i < 16; i ++ ) {
		float u = ( float( i ) + j ) / 16.; vec3 q = mix( a, b, u ); float d = textureLod( z, q.xy, 0. ).r;
		if ( q.z > d && 1. / dot( row, vec4( q * 2. - 1., 1. ) ) - 1. / dot( row, vec4( vec3( q.xy, d ) * 2. - 1., 1. ) ) < thick ) {
			for ( int k = 0; k < 6; k ++ ) { float m = .5 * ( was + u ); q = mix( a, b, m ); if ( q.z > textureLod( z, q.xy, 0. ).r ) u = m; else was = m; } return u;
		}
		was = u;
	}
	return 1.;
}
/* The end of a ray in the picture, cut where it leaves the frame or comes too near to the eye. s is how far it goes. */
vec4 leaves( mat4 vp, vec4 h, vec3 r, inout float s ) {
	vec4 k = vp * vec4( r, 0. ); if ( k.w < 0. ) s = min( s, .9 * h.w / - k.w ); vec2 a = h.xy / h.w, d = ( h.xy + k.xy * s ) / ( h.w + k.w * s ) - a, t = ( sign( d ) - a ) / ( abs( d ) + 1e-6 ) * sign( d ); float u = clamp( min( t.x, t.y ), 0., 1. );
	s *= u * h.w / ( ( 1. - u ) * ( h.w + k.w * s ) + u * h.w ); return h + k * s;
}`;
/* What is behind the glass, its depth, and the far side of the glass itself (normal and distance), shared by every glass material. */
const BENT = {
  seen: { value: null },
  seenZ: { value: null },
  exit: { value: null },
  vp: { value: new THREE.Matrix4() },
  vi: { value: new THREE.Matrix4() },
  tip: { value: new THREE.Vector4() },
  wave: { value: new THREE.Vector4() },
};
const THROUGH = `${WALK}
uniform sampler2D seen, seenZ, exit; uniform mat4 vp, vi; uniform vec4 bend, tip, wave; uniform vec3 tint; uniform float deep;
bool inside( vec3 q, out vec4 e ) { vec4 h = vp * vec4( q, 1. ); e = textureLod( exit, h.xy / h.w * .5 + .5, 0. ); return e.w > 0. && distance( q, cameraPosition ) < e.w; }
/* The ray bends as it enters, crosses the glass to its far side, bends again as it leaves, and is followed to what it meets. */
vec4 through( vec3 p, vec3 v, vec3 n, float index, float j ) {
	vec3 a = normalize( abs( n.y ) < .9 ? cross( n, vec3( 0., 1., 0. ) ) : cross( n, vec3( 1., 0., 0. ) ) ), g = ( a * tip.x + cross( n, a ) * tip.y ) * bend.z, d = refract( v, normalize( n + g ), 1. / index ), m = - n; float t = 0., u = 0.; vec4 e;
	for ( int i = 0; i < 12; i ++ ) { u = tip.w * ( float( i ) + j ) / 12.; if ( ! inside( p + d * u, e ) ) break; t = u; m = e.xyz; }
	for ( int i = 0; i < 6; i ++ ) { float k = .5 * ( t + u ); if ( inside( p + d * k, e ) ) { t = k; m = e.xyz; } else u = k; }
	m = normalize( m ); vec3 q = p + d * t, r = refract( d, - normalize( m + g ), index ); float f = .04 + .96 * pow( 1. - clamp( dot( r, m ), 0., 1. ), 5. ); if ( dot( r, r ) < .5 ) { r = reflect( d, - m ); f = 0.; }
	float s = 4. * MIDDLE.w, out_ = s; vec4 h = vp * vec4( q, 1. ), k = leaves( vp, h, r, s ); vec3 x = h.xyz / h.w * .5 + .5, y = k.xyz / k.w * .5 + .5; u = meets( seenZ, vi, x, y, j, .3 * MIDDLE.w ); vec2 w = mix( x, y, u ).xy; float z = h.w * k.w / mix( k.w, h.w, u ); s *= u * h.w / mix( k.w, h.w, u );
	vec2 o = smoothstep( vec2( .5 ), vec2( .47 ), abs( w - .5 ) ); float in_ = u < 1. || ( s > .99 * out_ && y.z <= textureLod( seenZ, y.xy, 0. ).r ) ? o.x * o.y : 0.; vec4 c = textureLod( seen, clamp( w, 0., 1. ), log2( max( bend.z * ( index - 1. ) * 2. * s / max( z, .01 ) * tip.z, 1. ) ) );
	c = mix( vec4( studio( q, r, bend.z ), 1. ), c, in_ ); return vec4( mix( c.rgb, studio( q, reflect( v, m ), bend.z ), f ) * pow( max( tint, 1e-4 ), vec3( t * deep ) ), c.a );
}`;
const farSide = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  vertexShader:
    "varying vec3 n,p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;n=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}",
  fragmentShader: "varying vec3 n,p;void main(){gl_FragColor=vec4(normalize(n),distance(p,cameraPosition));}",
});
const glows = (c, k, hot) => {
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: color(c) }, k: { value: k }, hot: { value: hot } },
    vertexShader:
      "varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}",
    fragmentShader:
      "uniform vec3 c;uniform float k,hot;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c*k*mix(1.,.3+.7*f,hot)+hot*.6*pow(f,6.)*min(k,1.),1.);}",
  });
  m.userData.glow = true;
  return m;
};
/* A thing that gives light and lights the room around it. k above 1 spills into the bloom. */
export const lamp = (c = "#ffffff", k = 1) => glows(c, k, 0);
/* A glass tube full of light: its colour, and pale along the middle. */
export const neon = (c = "#ff3d7f", k = 4) => glows(c, k, 1);
/* Changes how bright a lamp() or neon() is. */
export const dim = (mesh, k) => {
  mesh.material.uniforms.k.value = k;
};
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;
/* A dark sheet of glass that lights up. Put it on a pane() and hand it a picture or a g.layer() with show() before every draw. */
export const screen = (k = 1, o = {}) =>
  physical("#000000", {
    roughness: 0.1,
    specularIntensity: 0.7,
    emissive: new THREE.Color(1, 1, 1),
    emissiveIntensity: k,
    emissiveMap: blank,
    ...o,
  });
/* Puts a picture on a screen(). */
export function show(mesh, tex) {
  if (!tex.isLayer && !tex.userData.lit) {
    const c = (tex.userData.lit = tex.clone());
    c.colorSpace = THREE.SRGBColorSpace;
    c.repeat.set(1, -1);
    c.offset.set(0, 1);
    c.needsUpdate = true;
  }
  mesh.material.emissiveMap = tex.isLayer ? tex : tex.userData.lit;
}

/* ---- Shapes ----
   All of them cast and take shadows. box, pill, tube, pane and fromSvg are centred on the origin; letters and the buddy stand on y = 0. */

/* Any three.js geometry with a material, as a mesh. */
export const thing = (geometry, material) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = !material.userData.glow;
  return m;
};
/* r is the radius of the edges, and steps how finely they are cut: 2 or 3 is enough for hundreds of small ones. */
export const box = (w, h, d, r, material, steps = 8) => thing(new RoundedBoxGeometry(w, h, d, steps, r), material);
/* A sphere of radius r. */
export const ball = (r, material) => thing(new THREE.SphereGeometry(r, 96, 64), material);
/* Lies along x; w is its whole length. */
export const pill = (w, r, material) => {
  const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, w - 2 * r), 24, 64);
  g.rotateZ(Math.PI / 2);
  return thing(g, material);
};
/* A flat sheet with round corners, for screen(). */
export function pane(w, h, r, material) {
  const s = new THREE.Shape(),
    [x, y] = [w / 2, h / 2];
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  const g = new THREE.ShapeGeometry(s, 16),
    p = g.attributes.position,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return thing(g, material);
}
/* A round tube through points. tube.grow(p) draws it from its start to p of its length; at first it is only a dot. */
export function tube(points, r, material, { closed = false, sides = 20, steps = 200 } = {}) {
  const curve = new THREE.CatmullRomCurve3(
      points.map(q => V3(...q)),
      closed,
      "centripetal",
    ),
    F = curve.computeFrenetFrames(steps, closed),
    P = curve.getSpacedPoints(steps),
    long = curve.getLength(),
    row = sides + 1,
    cap = 8,
    ends = cap * 2 + 3;
  const g = new THREE.BufferGeometry(),
    pos = new THREE.BufferAttribute(new Float32Array((ends + steps + 1) * row * 3), 3),
    nor = pos.clone(),
    ix = [];
  g.setAttribute("position", pos);
  g.setAttribute("normal", nor);
  for (let j = 0; j < ends + steps; j++)
    if (j !== cap && j !== ends - 1)
      for (let i = 0; i < sides; i++) {
        const a = j * row + i,
          b = a + row;
        ix.push(a, b, a + 1, b, b + 1, a + 1);
      }
  g.setIndex(ix);
  const c = V3(),
    n = V3(),
    b = V3(),
    d = V3(),
    v = V3(),
    at = u => {
      const x = clamp(u) * steps,
        i = Math.min(steps - 1, Math.floor(x)),
        f = x - i;
      c.lerpVectors(P[i], P[i + 1], f);
      n.lerpVectors(F.normals[i], F.normals[i + 1], f).normalize();
      b.lerpVectors(F.binormals[i], F.binormals[i + 1], f).normalize();
      d.crossVectors(n, b);
    };
  /* One ring at u along the curve; e from -1 to 1 closes it into a round end. */
  const ring = (j, u, R, e = 0) => {
    const s = Math.sin((e * Math.PI) / 2),
      q = Math.cos((e * Math.PI) / 2);
    at(u);
    for (let i = 0; i < row; i++) {
      const a = (i / sides) * TAU;
      v.copy(n)
        .multiplyScalar(-Math.cos(a) * q)
        .addScaledVector(b, Math.sin(a) * q)
        .addScaledVector(d, s);
      nor.setXYZ(j * row + i, v.x, v.y, v.z);
      pos.setXYZ(j * row + i, c.x + v.x * R, c.y + v.y * R, c.z + v.z * R);
    }
  };
  /* The two ends come first and move; the rings between them stay, and only as many as are needed are drawn. */
  for (let j = 0; j <= steps; j++) ring(ends + j, j / steps, r);
  const m = thing(g, material);
  let now = -1;
  m.grow = p => {
    p = clamp(p, 1e-4);
    if (p === now) return m;
    now = p;
    const R = r * Math.min(1, (p * long) / r),
      k = R < r ? 0 : Math.floor(p * steps);
    for (let j = 0; j <= cap; j++) {
      ring(j, 0, R, j / cap - 1);
      ring(cap + 2 + j, p, R, j / cap);
    }
    ring(cap + 1, k / steps, R);
    for (const q of [pos, nor]) {
      if (q.version) q.addUpdateRange(0, ends * row * 3);
      q.needsUpdate = true;
    }
    g.setDrawRange(0, (ends - 2 + k) * sides * 6);
    m.visible = p > 0.0002;
    return m;
  };
  m.grow(1);
  g.computeBoundingSphere();
  m.userData.lit = {
    area: TAU * r * long,
    at: (u, out) => {
      at(u * now);
      return out.copy(c);
    },
    part: () => now,
  };
  return m;
}
/* n copies of one shape. many(...).place(f) puts them: f(i, o) moves, turns and scales o, which starts at the origin. paint(i) gives each its own colour. */
export function many(n, geometry, material, paint) {
  const m = new THREE.InstancedMesh(geometry, material, n),
    o = new THREE.Object3D();
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  if (paint) for (let i = 0; i < n; i++) m.setColorAt(i, color(paint(i)));
  m.place = f => {
    for (let i = 0; i < n; i++) {
      o.position.set(0, 0, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, 1);
      f(i, o);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    return m;
  };
  return m;
}
/* Gives flat shapes thickness and a round edge. The faces stay flat; the sides are smooth where they curve. */
function thick(shapes, depth, bevel, segments = 20) {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(1e-3, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelOffset: -bevel * 0.4,
    bevelSegments: 6,
    curveSegments: segments,
  });
  g.translate(0, 0, bevel - depth / 2);
  const side = g.groups.find(q => q.materialIndex === 1),
    s = new THREE.BufferGeometry(),
    N = g.attributes.normal;
  s.setAttribute(
    "position",
    new THREE.BufferAttribute(g.attributes.position.array.slice(side.start * 3, (side.start + side.count) * 3), 3),
  );
  N.array.set(toCreasedNormals(s, 0.6).attributes.normal.array, side.start * 3);
  return g;
}
/* Some fonts draw a letter with lines that cross each other. This cuts every edge where another crosses it and keeps the pieces that have ink on one side only. */
function hull(loops) {
  const E = loops.flatMap(L => L.map((a, i) => [a, L[(i + 1) % L.length]])).filter(([a, b]) => a.distanceTo(b) > 1e-7),
    X = (ax, ay, bx, by) => ax * by - ay * bx;
  let crossed = false;
  const parts = E.flatMap(([a, b], i) => {
    const T = [0, 1],
      rx = b.x - a.x,
      ry = b.y - a.y;
    E.forEach(([c, d], j) => {
      const sx = d.x - c.x,
        sy = d.y - c.y,
        k = X(rx, ry, sx, sy);
      if (i === j || Math.abs(k) < 1e-12) return;
      const t = X(c.x - a.x, c.y - a.y, sx, sy) / k,
        u = X(c.x - a.x, c.y - a.y, rx, ry) / k;
      if (t > 1e-5 && t < 1 - 1e-5 && u > -1e-5 && u < 1 + 1e-5) T.push(t);
    });
    if (T.length > 2) crossed = true;
    T.sort((p, q) => p - q);
    return T.slice(1).map((t, n) => [a.clone().lerp(b, T[n]), a.clone().lerp(b, t)]);
  });
  if (!crossed) return loops;
  const ink = (x, y) =>
    E.reduce((n, [a, b]) => {
      const s = X(b.x - a.x, b.y - a.y, x - a.x, y - a.y);
      return a.y <= y ? n + (b.y > y && s > 0) : n - (b.y <= y && s < 0);
    }, 0) !== 0;
  const kept = parts.flatMap(([a, b]) => {
      const n = a.distanceTo(b),
        nx = (-(b.y - a.y) / n) * 1e-5,
        ny = ((b.x - a.x) / n) * 1e-5,
        x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2,
        l = ink(x + nx, y + ny),
        r = ink(x - nx, y - ny);
      return l === r ? [] : [l ? [a, b] : [b, a]];
    }),
    out = [];
  while (kept.length) {
    const L = [kept.shift()];
    for (;;) {
      const e = L.at(-1)[1],
        i = kept.findIndex(([a]) => a.distanceTo(e) < 1e-5);
      if (i < 0) break;
      L.push(...kept.splice(i, 1));
    }
    out.push(L.map(([a]) => a));
  }
  return out.filter(L => L.length > 2);
}
/* The outlines of a .ttf, .otf or .woff file. */
export async function outlines(url) {
  const { default: ot } = await import("three/addons/libs/opentype.module.js");
  return ot.parse(await (await fetch(url)).arrayBuffer());
}
/* Letters with thickness. `font` comes from outlines(). Each letter is a child, so each can move: userData has its index i, its resting x and its width w. */
export function solid(font, text, { size = 1, depth = 0.24, bevel = 0.02, track = 0, material, side } = {}) {
  const group = new THREE.Group(),
    s = size / font.unitsPerEm,
    G = font.stringToGlyphs(text);
  let x = 0;
  for (const [i, gl] of G.entries()) {
    const path = new THREE.ShapePath(),
      f = (a, b) => [a * s, -b * s];
    for (const c of gl.getPath(0, 0, font.unitsPerEm).commands) {
      if (c.type === "M") path.moveTo(...f(c.x, c.y));
      else if (c.type === "L") path.lineTo(...f(c.x, c.y));
      else if (c.type === "Q") path.quadraticCurveTo(...f(c.x1, c.y1), ...f(c.x, c.y));
      else if (c.type === "C") path.bezierCurveTo(...f(c.x1, c.y1), ...f(c.x2, c.y2), ...f(c.x, c.y));
    }
    const w = gl.advanceWidth * s,
      was = path.subPaths.map(q => q.getPoints(14)),
      now = hull(was);
    if (now !== was) {
      path.subPaths = now.map(L => new THREE.Path(L));
    }
    const shapes = path.toShapes(now !== was || font.outlinesFormat === "cff");
    if (shapes.length) {
      const g = thick(shapes, depth, bevel);
      g.translate(-w / 2, 0, 0);
      const m = thing(g, material);
      if (side) m.material = [material, side];
      m.userData = { i, x: x + w / 2, w };
      group.add(m);
    }
    x += w + (G[i + 1] ? font.getKerningValue(gl, G[i + 1]) * s : 0) + track * size;
  }
  group.userData.w = x - track * size;
  for (const m of group.children) m.position.x = m.userData.x -= group.userData.w / 2;
  return group;
}
/* A shape from an SVG: the whole file as text, or only the d of a path. size is its larger side. material may be a function of the fill colour. */
export function fromSvg(svg, { size = 1, depth = 0.2, bevel = 0.02, material } = {}) {
  const { paths } = new SVGLoader().parse(
      svg.includes("<") ? svg : `<svg xmlns="http://www.w3.org/2000/svg"><path d="${svg}"/></svg>`,
    ),
    group = new THREE.Group();
  const all = paths.map(p => ({
      fill: "#" + p.color.getHexString(),
      shapes: SVGLoader.createShapes(p).map(s => s.extractPoints(48)),
    })),
    P = all.flatMap(p => p.shapes.flatMap(s => s.shape)),
    [x0, x1, y0, y1] = [
      Math.min(...P.map(p => p.x)),
      Math.max(...P.map(p => p.x)),
      Math.min(...P.map(p => p.y)),
      Math.max(...P.map(p => p.y)),
    ],
    k = size / Math.max(x1 - x0, y1 - y0);
  const put = L => L.map(p => new THREE.Vector2((p.x - (x0 + x1) / 2) * k, ((y0 + y1) / 2 - p.y) * k));
  for (const { fill, shapes } of all)
    if (shapes.length)
      group.add(
        thing(
          thick(
            shapes.map(s => {
              const q = new THREE.Shape(put(s.shape));
              q.holes = s.holes.map(h => new THREE.Path(put(h)));
              return q;
            }),
            depth,
            bevel,
          ),
          typeof material === "function" ? material(fill) : material,
        ),
      );
  return group;
}
/* A friendly round character. buddy.pose({ look: [x, y] from -1 to 1, shut: 0..1, squash, lean, hands: [left, right] raised 0..1 }). */
export function buddy(c = "#ff8a3d", { size = 1, skin = soft(c) } = {}) {
  const who = new THREE.Group(),
    body = new THREE.Group(),
    white = glossy("#ffffff"),
    dark = glossy("#15151a"),
    blush = soft("#ff6f7d"),
    wide = y => 0.47 * Math.max(0, 1 - Math.abs(2 * y - 1) ** 2.3) ** 0.5 * (1.09 - 0.2 * y);
  const profile = Array.from({ length: 65 }, (_, i) => {
      const y = 0.5 - 0.5 * Math.cos((i / 64) * Math.PI);
      return new THREE.Vector2(wide(y), y);
    }),
    put = (m, y, turn, out = 0) => {
      const r = wide(y) + out;
      m.position.set(Math.sin(turn) * r, y, Math.cos(turn) * r);
      m.rotation.set(0, turn, 0);
      return m;
    };
  body.add(thing(new THREE.LatheGeometry(profile, 96), skin));
  body.position.y = 0.07;
  const eyes = [-1, 1].map(k => {
    const e = put(new THREE.Group(), 0.63, k * 0.36, -0.035),
      iris = new THREE.Group(),
      lid = thing(new THREE.SphereGeometry(0.1245, 48, 24, 0, TAU, 0, Math.PI / 2), skin);
    lid.material.side = THREE.DoubleSide;
    iris.add(ball(0.112, dark));
    iris.children[0].scale.set(0.56, 0.62, 0.3);
    iris.children[0].position.z = 0.088;
    e.add(ball(0.112, white), iris, lid);
    body.add(e);
    return { iris, lid };
  });
  const mouth = tube(
    Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8 - 0.5) * 1.9;
      return [Math.sin(a) * 0.066, -Math.cos(a) * 0.045, 0];
    }),
    0.0105,
    dark,
    { sides: 10, steps: 24 },
  );
  put(mouth, 0.5, 0, 0.004);
  body.add(mouth);
  for (const k of [-1, 1]) {
    const m = put(ball(0.06, blush), 0.5, k * 0.62, -0.012);
    m.scale.set(1, 0.7, 0.35);
    body.add(m);
  }
  const hands = [-1, 1].map(k => {
      const m = ball(0.085, skin);
      body.add(m);
      return m;
    }),
    feet = [-1, 1].map(k => {
      const m = ball(0.12, skin);
      m.scale.set(1, 0.62, 1.25);
      m.position.set(k * 0.17, 0.073, 0.09);
      return m;
    });
  who.add(body, ...feet);
  who.scale.setScalar(size / 1.07);
  who.pose = ({ look = [0, 0], shut = 0, squash = 0, lean = 0, hands: H = [0, 0] } = {}) => {
    const [x, y] = look;
    body.scale.set((1 - squash) ** -0.5, 1 - squash, (1 - squash) ** -0.5);
    body.rotation.z = lean;
    for (const { iris, lid } of eyes) {
      iris.rotation.set(-y * 0.5, x * 0.55, 0);
      lid.rotation.x = lerp(-0.95 + y * -0.25, 1.05, shut);
    }
    hands.forEach((m, i) => {
      const k = i ? 1 : -1,
        a = lerp(-0.5, 0.95, H[i]);
      m.position.set(k * (0.455 + 0.07 * Math.cos(a)), 0.4 + 0.22 * Math.sin(a), 0.12);
    });
    return who;
  };
  return who.pose();
}
/* How far the eyes are shut at time t: a blink every few seconds, never at the same rhythm. */
export const blink = (t, seed = 0) => {
  const n = Math.floor(t / 2.7),
    s = t - (n + 0.15 + 0.7 * rnd(n, seed)) * 2.7;
  return smooth(0, 0.07, s) * (1 - smooth(0.09, 0.23, s));
};

/* ---- Cameras ----
   Each returns what a room's camera(t) must return: { at, look, fov, roll, focus, lens }. p runs from 0 to 1 and is eased inside. */
const polar = ({ at, look }) => {
  const [x, y, z] = at.map((v, i) => v - look[i]),
    r = Math.hypot(x, y, z);
  return [r, Math.atan2(x, z) / TAU, Math.asin(y / r) / TAU];
};
const stand = (look, r, turn, lift) => {
  const a = turn * TAU,
    b = lift * TAU;
  return [look[0] + r * Math.cos(b) * Math.sin(a), look[1] + r * Math.sin(b), look[2] + r * Math.cos(b) * Math.cos(a)];
};
const mid = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/* How far the plane of focus is. focus may be a distance, a point, or left out for the point the camera looks at. */
const sharp = ({ at, look, focus }) => {
  const d = look.map((v, i) => v - at[i]),
    r = Math.hypot(...d);
  return Array.isArray(focus) ? focus.reduce((s, v, i) => s + ((v - at[i]) * d[i]) / r, 0) : (focus ?? r);
};
/* turn 0 is in front, 1 is once around. lift is the angle above the floor, in turns too. */
export const orbit = (turn, { look = [0, 0.7, 0], r = 7, lift = 0.03, ...o } = {}) => ({
  ...o,
  look,
  at: stand(look, r, turn, lift),
});
/* Closer, along the line of sight, until k of the distance is left. */
export const push = (p, cam, k = 0.65, ease = inOutS) => {
  const [r, turn, lift] = polar(cam);
  return { ...cam, at: stand(cam.look, r * ex(1, k, ease(p)), turn, lift) };
};
/* From camera a to camera b, around what they look at and not straight through it. */
export const arc = (p, a, b, ease = inOut) => {
  const u = ease(p),
    [r, turn, lift] = polar(a),
    [s, on, up] = polar(b),
    way = ((on - turn + 1.5) % 1) - 0.5,
    look = mid(a.look, b.look, u);
  return {
    look,
    at: stand(look, ex(r, s, u), turn + way * u, lerp(lift, up, u)),
    fov: ex(a.fov ?? 32, b.fov ?? 32, u),
    roll: lerp(a.roll ?? 0, b.roll ?? 0, u),
    lens: lerp(a.lens ?? 0, b.lens ?? 0, u),
    focus: 1 / lerp(1 / sharp(a), 1 / sharp(b), u),
  };
};
/* The focus goes from one thing to another. Both are points, or distances. */
export const pull = (p, cam, a, b, ease = inOut) => ({
  ...cam,
  focus: 1 / lerp(1 / sharp({ ...cam, focus: a }), 1 / sharp({ ...cam, focus: b }), ease(p)),
});
const sway = (t, k) =>
  0.62 * Math.sin(TAU * (0.31 * t + k * 0.37))
  + 0.28 * Math.sin(TAU * (0.73 * t + k * 0.61))
  + 0.1 * Math.sin(TAU * (1.9 * t + k * 0.83));
/* A camera held in the hand. k is how much it moves. */
export const drift = (t, cam, k = 1) => {
  const [r] = polar(cam),
    s = k * r * 0.006;
  return {
    ...cam,
    at: cam.at.map((v, i) => v + s * sway(t, i + 1)),
    look: cam.look.map((v, i) => v + s * 0.7 * sway(t * 0.9, i + 5)),
    roll: (cam.roll ?? 0) + 0.004 * k * sway(t * 0.8, 9),
    focus: cam.focus ?? r,
  };
};

/* ---- Rigs ----
   A rig is a plain object, or a function of time that returns one: { sky: { c, k }, lamps: [...], cards: [...], bg, wall }. k is how bright a white thing gets: 1 is full white. wall (0..1) is how much of the lamps the backdrop gets; 1 is as much as the floor.
   lamp: { at, to, c, k (at the point it looks at, wherever it stands), size (large is soft), angle (half its cone, in radians), soft (0..1, its rim), beam (light seen in the air) }.
   card: a sheet of light that only shows in shiny things: { at, to, w, h, c, k }. Keep the number of lamps the same at all times; k: 0 is off. */
/* A lamp that is switched on at 0: a flash, then steady. */
export const snap = t => (t <= 0 ? 0 : (1 - Math.exp(-t * 55)) * (1 + 0.45 * decay(t, 8)));
/* An old tube that is switched on at 0: it tries, fails, and catches. */
export const flicker = t =>
  keys(
    t,
    [
      [0, 0],
      [0.01, 0.7],
      [0.05, 0.5],
      [0.07, 0],
      [0.21, 0],
      [0.22, 0.45],
      [0.25, 0],
      [0.33, 0],
      [0.34, 0.9],
      [0.4, 0.65],
      [0.42, 0.08],
      [0.55, 0.05],
      [0.56, 0.8],
      [0.6, 0.35],
      [0.63, 0.9],
      [0.68, 0.7],
      [0.95, 1],
    ],
    x => x,
  );
const DAY = {
  sky: ["#cdd8ff", "#dfe9ff", "#f2f7ff", "#f9fafc", "#faf0e6", "#f4c3ac", "#b48be6", "#4054ab"],
  sun: ["#ffb27c", "#ffd0a0", "#ffebd0", "#fff5e6", "#ffe6bd", "#ff9a55", "#ff5f33", "#ff5a2a"],
};
export const ROOMS = {
  /* A bright studio with soft shadows. It does not change with t. */
  studio: (t = 0, { k = 1, c = "#fff0da", sky = "#f1f5ff" } = {}) => ({
    sky: { c: sky, k: 0.58 * k },
    wall: 1,
    lamps: [{ at: [36, 56, 38], c, k: 0.38 * k, size: 6.4, angle: 0.5, soft: 0.3 }],
    cards: [
      { at: [0, 6.5, 1], w: 7, h: 3, k: 1.9 * k },
      { at: [-6, 2, 2.5], w: 1.6, h: 5, k: 1.7 * k },
      { at: [6, 2, 1.5], w: 1.1, h: 5, k: 1.3 * k },
    ],
  }),
  /* One day: p 0 is dawn, 0.5 noon, 0.8 sunset, 1 night. */
  day: p => {
    const a = lerp(0.085, 0.93, p / 0.86) * Math.PI,
      sky = ramp(DAY.sky, p),
      k = keys(p, [
        [0, 0.4],
        [0.4, 0.58],
        [0.6, 0.56],
        [0.86, 0.36],
        [1, 0.13],
      ]);
    return {
      sky: { c: sky, k },
      wall: 1,
      lamps: [
        {
          at: [-60 * Math.cos(a), 58 * Math.sin(a), 26],
          c: ramp(DAY.sun, p),
          k: keys(p, [
            [0, 0.75],
            [0.4, 0.4],
            [0.6, 0.42],
            [0.8, 0.8],
            [0.9, 0],
          ]),
          size: 2.6,
          angle: 0.5,
          soft: 0.3,
        },
        { at: [-36, 52, 14], c: "#a9c2ff", k: 0.34 * smooth(0.8, 1, p), size: 2.2, angle: 0.5, soft: 0.3 },
      ],
      cards: [
        { at: [0, 6.5, 1], w: 7, h: 3, c: sky, k: k * 2.6 },
        { at: [-6, 2, 2.5], w: 1.6, h: 5, c: sky, k: k * 2 },
      ],
    };
  },
  /* A dark room and one lamp that is switched on at 0. */
  spot: (t, { c = "#fff0d8", at = [2.6, 6, 2.4], to = [0, 0.4, 0], beam = 1 } = {}) => {
    const k = snap(t);
    return {
      sky: { c: "#8fa6d8", k: 0.05 + 0.06 * k },
      lamps: [{ at, to, c, k: 1.1 * k, size: 0.22, angle: 0.3, soft: 0.5, beam }],
      cards: [
        { at: [0, 1.6, 8], w: 9, h: 5, c, k: 0.03 + 0.25 * k, soft: 0.7 },
        { at: [-5, 2, -1], w: 0.7, h: 4, c: "#9db7ff", k: 0.5 + 0.9 * k },
        { at: [5, 2, -1], w: 0.7, h: 4, c, k: 1.2 * k },
      ],
    };
  },
  /* Three coloured lamps that run around the set, each brightest when it is its turn. */
  chase: (t, { c = ["#ff2e63", "#ffb02e", "#2e6bff"], turn = 0.3 } = {}) => ({
    sky: { c: "#b9c4ff", k: 0.05 },
    lamps: c.map((q, i) => {
      const a = (t * turn + i / c.length) * TAU;
      return {
        at: [5 * Math.sin(a), 4.2, 5 * Math.cos(a) * 0.8 + 0.6],
        to: [0, 0.3, 0],
        c: q,
        k: 0.18 + 0.75 * (0.5 + 0.5 * Math.cos(a)) ** 2,
        size: 0.3,
        angle: 0.72,
        soft: 1,
        beam: 0.35,
      };
    }),
    cards: c.map((q, i) => {
      const a = (t * turn + i / c.length) * TAU;
      return { at: [6 * Math.sin(a), 2.4, 6 * Math.cos(a)], w: 1.6, h: 4, c: q, k: 1.6 };
    }),
  }),
  /* A long tube that catches at 0. Hang a lamp() of the same size at `at` and dim it with flicker(t). */
  tube: (t, { c = "#dfeaff", at = [0, 3.2, 0.6], w = 4 } = {}) => {
    const k = flicker(t);
    return {
      sky: { c: "#7f93c8", k: 0.04 + 0.08 * k },
      lamps: [{ at, to: [at[0], 0, at[2] * 0.4], c, k: 1.1 * k, size: w * 0.3, angle: 1.05 }],
      cards: [
        { at, to: [at[0], 0, at[2]], w, h: 0.16, c, k: 9 * k, soft: 0.2 },
        { at: [0, 1.5, 8], w: 9, h: 5, c, k: 0.04 + 0.3 * k, soft: 0.8 },
      ],
    };
  },
  /* A soft box that glides over shiny things in the dark, from one side to the other, once p goes from 0 to 1. */
  sweep: (p, { c = "#ffffff", back = "#5d7cff" } = {}) => {
    const x = lerp(-7, 7, inOutS(p));
    return {
      sky: { c: "#a9b6dd", k: 0.1 },
      wall: 0.5,
      lamps: [
        {
          at: [x * 0.8, 4.5, 4],
          to: [x * 0.12, 0.4, 0],
          c,
          k: 0.1 + 0.4 * Math.exp(-((x / 4) ** 2)),
          size: 0.9,
          angle: 0.5,
        },
      ],
      cards: [
        { at: [x, 2.6, 5.2], to: [x * 0.1, 0.6, 0], w: 1.5, h: 6, c, k: 2.4 },
        { at: [x * 0.7, 6, -1], w: 5, h: 0.8, c, k: 1.6 },
        { at: [-5, 1.6, -3.5], w: 0.6, h: 4, c: back, k: 2.4 },
        { at: [5, 1.6, -3.5], w: 0.6, h: 4, c: back, k: 2.4 },
        { at: [0, 1, 8], w: 15, h: 7, c, k: 0.42, soft: 0.8 },
      ],
    };
  },
  /* Two wide lamps of different colour that turn around the set, so every side goes slowly from one colour to the other. */
  wash: (t, { c = ["#ff5f8f", "#3f7bff"], turn = 0.12 } = {}) => {
    const a = t * turn * TAU,
      [A, B] = [a, a + Math.PI].map(q => [12 * Math.sin(q), 9, 12 * Math.cos(q)]);
    return {
      sky: { c: ramp([c[0], c[1], c[0]], (t * turn) % 1), k: 0.16 },
      wall: 0.38,
      lamps: [
        { at: A, to: [0, 0.4, 0], c: c[0], k: 0.8, size: 2.4, angle: 0.9 },
        { at: B, to: [0, 0.4, 0], c: c[1], k: 0.8, size: 2.4, angle: 0.9 },
      ],
      cards: [
        { at: A, w: 9, h: 9, c: c[0], k: 1.5, soft: 0.5 },
        { at: B, w: 9, h: 9, c: c[1], k: 1.5, soft: 0.5 },
      ],
    };
  },
};

/* ---- The room ---- */
/* Where a glowing thing gives off its light: u from 0 to 1 walks over its whole skin. */
const scatter = geometry => {
  const p = (geometry.index ? geometry.toNonIndexed() : geometry).attributes.position,
    [a, b, c] = [V3(), V3(), V3()],
    sum = [0];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    sum.push(sum.at(-1) + b.cross(c).length() / 2);
  }
  return {
    area: sum.at(-1),
    part: () => 1,
    at: (u, out) => {
      let i = 0,
        j = sum.length - 1;
      while (j - i > 1) {
        const k = (i + j) >> 1;
        if (sum[k] <= u * sum.at(-1)) i = k;
        else j = k;
      }
      return out.fromBufferAttribute(p, i * 3);
    },
  };
};
const MIRROR = `${WALK}
uniform sampler2D back, backZ, mist; uniform mat4 mm, mi; uniform vec4 mirror, tilt;
/* The ray leaves the floor in a slightly different direction at every instant and is followed to what it meets, so the picture is sharp where a thing stands on the floor and softer the higher it reaches. */
vec4 reflected( vec3 p, vec3 v ) {
	vec3 e = reflect( v, normalize( vec3( tilt.x, 1., tilt.y ) ) ); e.y = max( abs( e.y ), .001 ); float s = tilt.w, j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) + room[ 0 ].w );
	vec4 h = mm * vec4( p, 1. ), k = leaves( mm, h, e, s ); vec3 a = h.xyz / h.w * .5 + .5, b = k.xyz / k.w * .5 + .5; float u = meets( backZ, mi, a, b, j, 1e5 ), w = h.w * k.w / mix( k.w, h.w, u ); s *= u * h.w / mix( k.w, h.w, u );
	vec4 c = u < 1. || s > .99 * tilt.w ? textureLod( back, mix( a, b, u ).xy, log2( max( mirror.y * s / w * tilt.z, 1. ) ) ) : vec4( 0. ); return c + vec4( mirror.z > 0. ? textureLod( mist, a.xy, 0. ).rgb : vec3( 0. ), 0. );
}`;
/* Light in the air. A ray through the frame crosses the cone of each lamp; at every instant it looks at three other places inside, asks the shadow map whether light gets there, and adds it up. */
const AIR = `${NOISE}
uniform vec4 apex[ ${LAMPS} ], axis[ ${LAMPS} ], tone[ ${LAMPS} ], face[ ${LAMPS} ]; uniform mat4 onto[ ${LAMPS} ]; uniform sampler2D z, s0, s1, s2, s3; uniform vec4 spot; uniform float T;
/* 1 along the middle of a beam, 0 at its rim, gone before its end. */
float lit( int i, vec3 p ) {
	vec3 w = p - apex[ i ].xyz; float h = dot( w, axis[ i ].xyz ), x = ( h - face[ i ].x ) / tone[ i ].w; if ( x <= 0. || x >= 1. ) return 0.;
	float q = max( 1. - ( dot( w, w ) - h * h ) / ( h * h * apex[ i ].w * apex[ i ].w ), 0. ), e = 1. - x * x; return q * q * e * e * pow( face[ i ].x / h, 1.3 );
}
float open_( int i, vec3 p ) { vec4 c = onto[ i ] * vec4( p, 1. ); vec3 q = c.xyz / c.w; if ( c.w <= 0. || any( greaterThan( abs( q - .5 ), vec3( .5 ) ) ) ) return 1.; return step( q.z - .001, i == 0 ? textureLod( s0, q.xy, 0. ).r : i == 1 ? textureLod( s1, q.xy, 0. ).r : i == 2 ? textureLod( s2, q.xy, 0. ).r : textureLod( s3, q.xy, 0. ).r ); }`;
const HAZE = `varying vec2 v; uniform mat4 vi; uniform vec2 shift; uniform float turn, a_; ${AIR}
bool span( int i, vec3 o, vec3 r, inout vec2 s ) {
	vec3 n = axis[ i ].xyz, c = o - apex[ i ].xyz; float k = axis[ i ].w, u = dot( r, n ), w = dot( c, n ); if ( abs( u ) < 1e-4 ) u = 1e-4; float A = u * u - k, B = u * w - k * dot( r, c ), C = w * w - k * dot( c, c ); if ( abs( A ) < 1e-5 ) A = 1e-5; float D = B * B - A * C; if ( D < 0. ) return false;
	D = sqrt( D ); float a = min( ( - B - D ) / A, ( - B + D ) / A ), b = max( ( - B - D ) / A, ( - B + D ) / A ), e = ( face[ i ].x - w ) / u, f = ( face[ i ].x + tone[ i ].w - w ) / u;
	if ( A < 0. ) { if ( w + u * .5 * ( a + b ) < 0. ) return false; s = vec2( max( s.x, a ), min( s.y, b ) ); } else if ( u > 0. ) s.x = max( s.x, b ); else s.y = min( s.y, a );
	s = vec2( max( s.x, min( e, f ) ), min( s.y, max( e, f ) ) ); return s.y > s.x;
}
float smoke( vec3 p ) { vec3 q = ( p - spot.xyz ) / spot.w; return max( 1. + .55 * gn( q * 1.7 + T * vec3( .05, -.07, .04 ) ) + .3 * gn( q * 4.3 + T * vec3( -.09, -.12, .06 ) ), 0. ); }
void main() {
	vec2 w = v + shift, e = w * 2. - 1.; vec4 a = vi * vec4( e, -1., 1. ), b = vi * vec4( e, textureLod( z, w, 0. ).r * 2. - 1., 1. ); vec3 o = a.xyz / a.w, r = b.xyz / b.w - o, sum = vec3( 0. ); float far = length( r ), j = fract( h21( gl_FragCoord.xy ) + turn ); r /= max( far, 1e-6 );
	vec3 face_ = vec3( 0. ); for ( int i = 0; i < ${LAMPS}; i ++ ) {
		if ( tone[ i ].r + tone[ i ].g + tone[ i ].b <= 0. ) continue; vec2 s = vec2( 0., far ); float m = dot( r, axis[ i ].xyz );
		if ( span( i, o, r, s ) ) { float l = ( s.y - s.x ) / 3., q = 0.; for ( int k = 0; k < 3; k ++ ) { vec3 p = o + r * ( s.x + ( float( k ) + j ) * l ); q += lit( i, p ) * open_( i, p ) * smoke( p ); } sum += tone[ i ].rgb * q * l * 1.06 / pow( 1.04 + .4 * m, 1.5 ); }
		vec3 c = apex[ i ].xyz + axis[ i ].xyz * face[ i ].x - o; float t = dot( c, axis[ i ].xyz ) / min( m, -1e-3 ); if ( m < 0. && t > 0. && t < far ) face_ += tone[ i ].rgb * face[ i ].z * smoothstep( 1., .8, length( c - r * t ) / face[ i ].y ) * smoothstep( 0., .35, - m );
	}
	gl_FragColor = vec4( ( sum / ( 1. + .6 * max( sum.r, max( sum.g, sum.b ) ) ) + face_ ) * a_, 0. );
}`;
const MOTES = `attribute vec4 s; uniform mat4 V, Q; uniform vec4 eye; varying vec3 c; ${AIR}
void main() {
	float slow = .35 + s.w; vec3 q = fract( s.xyz + T * slow * vec3( .009, -.006, .005 ) ) * 2. - 1., h = smoothstep( vec3( 1. ), vec3( .8 ), abs( q ) ), p = spot.xyz + ( q + .02 * sin( T * slow * vec3( .9, .7, 1.1 ) + s.yzx * 40. ) ) * spot.w * vec3( 1.8, 1.3, 1.8 );
	c = vec3( 0. ); for ( int i = 0; i < ${LAMPS}; i ++ ) if ( tone[ i ].r + tone[ i ].g + tone[ i ].b > 0. ) c += tone[ i ].rgb * lit( i, p ) * open_( i, p );
	vec4 e = V * vec4( p, 1. ); gl_Position = Q * e; float w = max( - e.z, 1e-3 ), r = spot.w * ( .0013 + .006 * pow( s.w, 6. ) ) * eye.z / w, d = r + .3 * eye.x * abs( 1. / w - 1. / eye.y ) * eye.z + .35; vec3 n = gl_Position.xyz / gl_Position.w * .5 + .5;
	c *= h.x * h.y * h.z * eye.w * r * r / ( d * d ) * ( .55 + .45 * sin( T * slow * 2.3 + s.x * 90. ) ) * step( n.z, textureLod( z, n.xy, 0. ).r ); gl_PointSize = 2. * d + 2.;
}`;

const WIDER = 1.3;
/* Pictures and shadow maps are filled and used up within one draw, so all rooms of a film share them. */
const kept = {};
/* world(stage, { build, update, camera, light, floor, bg, dust }):
   build(scene, THREE) makes everything once and returns what update needs. update(t, parts, w) places it for time t.
   camera(t) returns { at, look, fov, roll, focus (a distance or a point; default: look), lens (radius of the opening; 0 keeps all sharp) }.
   light: a rig, or a function of t that returns one. Left out, it is ROOMS.studio().
   floor: a colour, or { c, y, mirror (0..1), rough, reach }, or null for none. bg: a colour or a function of t; null keeps what is already on the frame; left out, it is the colour the floor has far away, so there is no horizon.
   dust: how many motes float in the beams. */
export function world(stage, o) {
  const { pass, full } = stage.g,
    r = stage.renderer,
    W = o.w ?? stage.g.W,
    H = o.h ?? stage.g.H,
    scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(40, W / H, 0.05, 400),
    eye = new THREE.PerspectiveCamera(),
    blind = new THREE.OrthographicCamera(-1e-3, 1e-3, 1e-3, -1e-3, 0.1, 0.2);
  const target = (name, { mip = false, k = 1, deep = false, ...extra } = {}) =>
    (kept[`${name} ${W} ${H}`] ??= new THREE.WebGLRenderTarget(W * k, H * k, {
      type: THREE.HalfFloatType,
      generateMipmaps: mip,
      minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
      ...(deep && { depthTexture: new THREE.DepthTexture(W, H) }),
      ...extra,
    }));
  r.shadowMap.type = THREE.BasicShadowMap;
  r.shadowMap.autoUpdate = false;
  scene.matrixWorldAutoUpdate = false;
  blind.position.set(0, 1e4, 0);
  blind.updateMatrixWorld();
  blind.layers.enableAll();
  eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  const light = l => {
    l.layers.enableAll();
    scene.add(l);
    if (l.target) scene.add(l.target);
    return l;
  };
  const mapped = (l, name, s) => {
    l.castShadow = true;
    l.shadow.mapSize.set(s, s);
    l.shadow.bias = 0;
    l.shadow.map = kept[name] ??= new THREE.WebGLRenderTarget(s, s, {
      type: THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    return light(l);
  };
  const up = mapped(new THREE.DirectionalLight(), "up", 1024),
    down = mapped(new THREE.DirectionalLight(), "down", 1024),
    rig = t => (typeof o.light === "function" ? o.light(t) : (o.light ?? ROOMS.studio()));
  const lamps = (rig(0).lamps ?? []).map((_, i) => mapped(new THREE.SpotLight(), "lamp" + i, 2048));
  if (lamps.length > LAMPS) throw new Error(`a room can have ${LAMPS} lamps`);
  const F =
      o.floor === null ?
        null
      : {
          c: "#ffffff",
          y: 0,
          mirror: 0,
          rough: 0.05,
          reach: 30,
          ...(typeof o.floor === "object" ? o.floor
          : o.floor ? { c: o.floor }
          : {}),
        },
    floor = F ? color(F.c) : new THREE.Color(0, 0, 0);

  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { c: { value: new THREE.Color() }, fall: { value: 0 } },
      vertexShader:
        "varying vec3 r;void main(){vec2 v=(position.xy+vec2(projectionMatrix[2][0],projectionMatrix[2][1]))/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);r=vec3(v,-1.)*mat3(viewMatrix);gl_Position=vec4(position.xy,1.,1.);}",
      fragmentShader:
        "uniform vec3 c;uniform float fall;varying vec3 r;void main(){gl_FragColor=vec4(c*(1.-fall*smoothstep(0.,.8,normalize(r).y)),1.);}",
    }),
  );
  cloth.frustumCulled = false;
  cloth.renderOrder = -2;
  let plate, own;
  if (F) {
    plate = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshPhysicalMaterial({ color: floor, roughness: 1, specularIntensity: 0, transparent: true }),
    );
    plate.rotation.x = -Math.PI / 2;
    plate.scale.setScalar(F.reach * 8);
    plate.position.y = F.y;
    plate.receiveShadow = true;
    plate.renderOrder = -1;
    own = {
      back: { value: null },
      backZ: { value: null },
      mist: { value: null },
      mm: { value: new THREE.Matrix4() },
      mi: { value: new THREE.Matrix4() },
      mirror: { value: new THREE.Vector4() },
      tilt: { value: new THREE.Vector4() },
    };
    plate.material.customProgramCacheKey = () => (F.mirror ? "mirror" : "floor");
    plate.material.onBeforeCompile = s => {
      Object.assign(s.uniforms, own);
      s.fragmentShader = s.fragmentShader.replace("void main() {", `${F.mirror ? MIRROR : ""}\nvoid main() {`).replace(
        "#include <opaque_fragment>",
        `
	${F.mirror ? "vec3 eye = normalize( roomP - cameraPosition ); vec4 seen = reflected( roomP, eye ); outgoingLight = mix( outgoingLight, mix( FAR.rgb, seen.rgb / max( seen.a, 1e-3 ), seen.a ), mirror.x + ( 1. - mirror.x ) * pow( 1. - min( abs( eye.y ), 1. ), 5. ) );" : ""}
	{ float far = faraway( roomP ); outgoingLight = mix( outgoingLight, FAR.rgb, smoothstep( 0., .5, far ) ); diffuseColor.a = 1. - smoothstep( .5, 1., far ); }\n#include <opaque_fragment>`,
      );
    };
  }
  const parts = o.build?.(scene, THREE) ?? {},
    casters = [],
    fields = [],
    glass = [],
    shiners = [],
    metals = new Map();
  scene.traverse(m => {
    if (!m.isMesh) return;
    const all = [m.material].flat(),
      q = all[0],
      g = q.userData.glass;
    for (const x of all) x.shadowSide = THREE.DoubleSide;
    if (m.isInstancedMesh) fields.push(m);
    if (q.userData.glow) shiners.push(m);
    if (q.metalness > 0.9 && q.roughness < 0.35 && !m.isInstancedMesh && metals.size < 6)
      metals.set(q, [...(metals.get(q) ?? []), m]);
    if (m.castShadow) {
      casters.push(m);
      m.customDepthMaterial ??= casts(g ? g.shade : (q.color ?? new THREE.Color(0.5, 0.5, 0.5)));
    }
    if (g) {
      m.layers.set(Math.min(31, glass.push(m)));
      m.receiveShadow = false;
      m.userData.shades = m.castShadow;
    }
  });
  /* Polished metal also shows what stands around it. For that the set is drawn from its middle in all six directions, without the metal itself. */
  const around = [...metals].map(([q, own], i) => {
    const t = (kept["around" + i] ??= new THREE.WebGLCubeRenderTarget(256, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      })),
      six = new THREE.CubeCamera(0.02, 100, t),
      core = { value: new THREE.Vector4() },
      was = q.onBeforeCompile,
      key = q.customProgramCacheKey?.();
    six.coordinateSystem = r.coordinateSystem;
    six.updateCoordinateSystem();
    q.defines = { ...q.defines, AROUND: "" };
    q.onBeforeCompile = s => {
      was(s);
      s.uniforms.around = { value: t.texture };
      s.uniforms.core = core;
    };
    q.customProgramCacheKey = () => key + " around";
    return { t, six, core, own };
  });
  scene.add(cloth);
  if (plate) scene.add(plate);
  const bulbs = shiners.map(m => ({ m, l: light(new THREE.PointLight()), lit: m.userData.lit ?? scatter(m.geometry) }));
  const main = target("main", { mip: true, deep: true }),
    back = F?.mirror ? target("back", { mip: true, deep: true }) : null,
    mist = target("mist", { k: 0.5 }),
    twins = glass.length ? ["one", "two"].map(q => target(q, { mip: true })) : [],
    exit = glass.length ? target("exit", { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) : null,
    copy = full("varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}", { t: null }),
    over = full(
      "varying vec2 v;uniform sampler2D t;uniform vec2 shift;void main(){gl_FragColor=vec4(texture2D(t,v-shift).rgb,0.);}",
      { t: mist.texture, shift: new THREE.Vector2() },
      {
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        depthTest: false,
        depthWrite: false,
      },
    );

  const at = V3(),
    dir = V3(),
    top = V3(),
    right = V3(),
    p = V3(),
    box = new THREE.Box3(),
    set = new THREE.Sphere(),
    one = new THREE.Sphere(),
    M = new THREE.Matrix4();
  const shown = m => {
    for (let q = m; q; q = q.parent) if (!q.visible) return false;
    return true;
  };
  /* A ball around everything that casts a shadow, so the shadow maps waste nothing. */
  const fit = () => {
    box.makeEmpty();
    for (const m of casters)
      if (shown(m)) {
        const { center, radius } = round(m);
        for (const s of [1, -1]) box.expandByPoint(p.copy(center).addScalar(s * radius));
      }
    if (box.isEmpty()) box.set(V3(-1, 0, -1), V3(1, 1, 1));
    return box.getBoundingSphere(set);
  };
  const round = m => {
    const q = m.isInstancedMesh ? m : m.geometry;
    if (!q.boundingSphere) q.computeBoundingSphere();
    return one.copy(q.boundingSphere).applyMatrix4(m.matrixWorld);
  };
  const look = () => {
    for (const a of around) a.core.value.w = 0;
    const far = around.map(({ own, t, six, core }) => {
      const mine = own.filter(shown),
        others = [...casters, ...shiners].filter(m => !own.includes(m) && shown(m));
      if (!mine.length || !others.length) return 0;
      box.makeEmpty();
      for (const m of mine) {
        const { center: c, radius: q } = round(m);
        box.expandByPoint(p.copy(c).addScalar(q));
        box.expandByPoint(p.copy(c).addScalar(-q));
      }
      const c = box.getCenter(V3()),
        wide = box.getSize(p).x / 2;
      core.value.set(c.x, c.y, c.z, 0);
      six.position.copy(c);
      six.updateMatrixWorld(true);
      const near = Math.min(...others.map(m => round(m).center.distanceTo(c)));
      for (const m of mine) m.visible = false;
      six.children.forEach((e, k) => {
        t.texture.generateMipmaps = k === 5;
        r.setRenderTarget(t, k);
        r.setClearColor(0, 0);
        r.clear();
        r.render(scene, e);
      });
      for (const m of mine) m.visible = true;
      return Math.max(near, wide * 1.3);
    });
    around.forEach((a, i) => (a.core.value.w = far[i]));
  };
  /* Turns the camera and shears its picture so that the plane of focus stays where it is while the eye moves inside the lens. Returns how far that plane is. */
  const aim = (c, sub) => {
    cam.fov = c.fov ?? 32;
    at.set(...c.at);
    dir
      .set(...c.look)
      .sub(at)
      .normalize();
    const far = sharp(c),
      [lx, ly] = sub.lens,
      R = c.lens ?? 0;
    right.crossVectors(dir, top.set(0, 1, 0)).normalize();
    top.crossVectors(right, dir);
    if (c.roll) {
      top.applyAxisAngle(dir, c.roll);
      right.applyAxisAngle(dir, c.roll);
    }
    cam.position
      .copy(at)
      .addScaledVector(right, lx * R)
      .addScaledVector(top, ly * R);
    cam.up.copy(top);
    cam.lookAt(p.copy(cam.position).add(dir));
    cam.updateProjectionMatrix();
    const e = cam.projectionMatrix.elements;
    e[8] += (sub.px[0] * 2) / W - (lx * R * e[0]) / far;
    e[9] += (sub.px[1] * 2) / H - (ly * R * e[5]) / far;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    return far;
  };
  /* The same lens seen from under the floor, a little wider than the frame for the rays that leave it. Its near plane is the floor itself, and x is turned around so that faces keep their front. */
  const under = y => {
    eye.matrixWorld.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1).multiply(cam.matrixWorld);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    const P = eye.projectionMatrix.makeScale(-1 / WIDER, 1 / WIDER, 1).multiply(cam.projectionMatrix);
    const c = new THREE.Vector4(0, 1, 0, 0.0005 * set.radius - y).applyMatrix4(M.copy(eye.matrixWorld).transpose()),
      I = P.clone().invert(),
      k = c.clone().applyMatrix4(I.clone().transpose()),
      q = new THREE.Vector4(Math.sign(k.x), Math.sign(k.y), 1, 1).applyMatrix4(I),
      e = P.elements;
    c.multiplyScalar(2 / c.dot(q));
    e[2] = c.x - e[3];
    e[6] = c.y - e[7];
    e[10] = c.z - e[11];
    e[14] = c.w - e[15];
    eye.projectionMatrixInverse.copy(P).invert();
  };
  const air = {
    apex: { value: new Float32Array(LAMPS * 4) },
    axis: { value: new Float32Array(LAMPS * 4) },
    tone: { value: new Float32Array(LAMPS * 4) },
    face: { value: new Float32Array(LAMPS * 4) },
    onto: { value: Array.from({ length: LAMPS }, () => new THREE.Matrix4()) },
    z: { value: null },
    spot: { value: new THREE.Vector4() },
    T: { value: 0 },
    vi: { value: M.clone() },
    turn: { value: 0 },
    V: { value: cam.matrixWorldInverse },
    Q: { value: cam.projectionMatrix },
    eye: { value: new THREE.Vector4() },
    a_: { value: 1 },
    shift: { value: new THREE.Vector2() },
    ...Object.fromEntries([0, 1, 2, 3].map(i => ["s" + i, { value: lamps[i]?.shadow.map.texture ?? null }])),
  };
  const plus = {
      uniforms: air,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      depthTest: false,
      depthWrite: false,
    },
    haze = new THREE.ShaderMaterial({
      ...plus,
      vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: HAZE,
    });
  const n = o.dust ?? 2600,
    specks = new THREE.BufferGeometry();
  specks.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  specks.setAttribute(
    "s",
    new THREE.BufferAttribute(
      Float32Array.from({ length: n * 4 }, (_, i) => rnd(i >> 2, i & 3)),
      4,
    ),
  );
  const motes = new THREE.Points(
      specks,
      new THREE.ShaderMaterial({
        ...plus,
        vertexShader: MOTES,
        fragmentShader:
          "varying vec3 c;uniform float a_;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*a_*exp(-4.5*d*d)*smoothstep(1.,.8,d),0.);}",
      }),
    ),
    dust = new THREE.Scene();
  motes.frustumCulled = false;
  dust.add(motes);

  /* Puts every light where it is at this instant. Returns the colour of the floor far away and whether any light can be seen in the air. */
  const lights = (L, sub, bg) => {
    const { center: C, radius: R } = fit(),
      i = sub.i,
      sc = color(L.sky?.c ?? "#ffffff"),
      k = L.sky?.k ?? 0,
      u = toward(even(i, UP), i * Math.E),
      d = toward(-even(i, DOWN), i * 0.7548776662466927),
      O = share.orb.value,
      K = share.card.value,
      [gx, gy] = bell(sub.mirror);
    let hazy = false;
    for (const [l, v] of [
      [up, u],
      [down, d],
    ]) {
      l.target.position.copy(C);
      l.position.copy(C).addScaledVector(v, R * 2);
      const c = l.shadow.camera;
      c.left = c.bottom = -R;
      c.right = c.top = R;
      c.near = R;
      c.far = R * 3;
      c.updateProjectionMatrix();
    }
    up.color.copy(sc);
    up.intensity = TAU * k * (0.4 + 0.9 * u.y);
    down.intensity = 1;
    lamps.forEach((l, j) => {
      const q = { size: 0.4, angle: 0.5, soft: 1, k: 0, c: "#ffffff", to: [C.x, F?.y ?? 0, C.z], ...L.lamps[j] },
        a = V3(...q.at),
        b = V3(...q.to),
        n = V3().subVectors(b, a),
        far = n.length(),
        c = toLinear(q.c),
        beam = q.k * (q.beam ?? 0),
        h = q.size / Math.tan(q.angle);
      n.normalize();
      right.crossVectors(n, Math.abs(n.y) > 0.99 ? V3(1, 0, 0) : V3(0, 1, 0)).normalize();
      top.crossVectors(right, n);
      l.color.setRGB(...c, THREE.LinearSRGBColorSpace);
      l.intensity = Math.PI * far * far * q.k;
      l.angle = q.angle;
      l.penumbra = q.soft;
      l.target.position.copy(b);
      l.position
        .copy(a)
        .addScaledVector(right, sub.light[0] * q.size)
        .addScaledVector(top, sub.light[1] * q.size);
      const to = V3().subVectors(C, l.position),
        g = to.length(),
        e = l.shadow.camera;
      l.shadow.focus = Math.min(1, (g > R ? to.angleTo(p.subVectors(b, l.position)) + Math.asin(R / g) : 9) / l.angle);
      e.near = Math.max(g - R, 0.05 * g);
      e.far = g + R;
      e.updateProjectionMatrix();
      l.shadow.normalBias = R * 0.0025;
      O.set(
        [
          a.x,
          a.y,
          a.z,
          q.k > 0 ? q.size : 0,
          ...c.map(v => (v * q.k * far * far) / (q.size * q.size)),
          0,
          n.x,
          n.y,
          n.z,
          Math.cos(q.angle),
        ],
        j * 12,
      );
      hazy ||= beam > 0;
      air.apex.value.set([a.x - n.x * h, a.y - n.y * h, a.z - n.z * h, Math.tan(q.angle)], j * 4);
      air.axis.value.set([n.x, n.y, n.z, Math.cos(q.angle) ** 2], j * 4);
      air.tone.value.set([...c.map(v => (v * beam * 0.75) / q.size), far * 1.4], j * 4);
      air.face.value.set([h, q.size, (10 * q.size) / Math.max(1e-6, q.beam ?? 0), 0], j * 4);
    });
    for (let j = lamps.length; j < LAMPS; j++) O[j * 12 + 3] = 0;
    for (const { m, l, lit } of bulbs) {
      const v = m.material.uniforms;
      lit.at(even(i, UP), l.position).applyMatrix4(m.matrixWorld);
      l.color.copy(v.c.value);
      l.intensity = shown(m) ? (v.k.value * lit.area * lit.part() * m.matrixWorld.getMaxScaleOnAxis() ** 2) / 4 : 0;
    }
    K.fill(0);
    (L.cards ?? []).slice(0, CARDS).forEach((q, j) => {
      const a = V3(...q.at),
        n = V3(...(q.to ?? [0, 0.5, 0]))
          .sub(a)
          .normalize(),
        x = V3()
          .crossVectors(n, Math.abs(n.y) > 0.99 ? V3(0, 0, -1) : V3(0, 1, 0))
          .normalize(),
        y = V3().crossVectors(x, n);
      x.multiplyScalar(2 / q.w);
      y.multiplyScalar(2 / q.h);
      K.set(
        [
          a.x,
          a.y,
          a.z,
          q.soft ?? 0.12,
          x.x,
          x.y,
          x.z,
          0,
          y.x,
          y.y,
          y.z,
          0,
          ...toLinear(q.c ?? "#ffffff").map(v => v * (q.k ?? 1)),
          1,
        ],
        j * 16,
      );
    });
    const base = [sc.r * k, sc.g * k, sc.b * k],
      wall = base.map(
        (v, j) =>
          v
          + (L.wall ?? 0)
            * (L.lamps ?? []).reduce(
              (n, q, m) => n + toLinear(q.c ?? "#ffffff")[j] * q.k * -Math.min(0, O[m * 12 + 9]),
              0,
            ),
      ),
      far = [floor.r * wall[0], floor.g * wall[1], floor.b * wall[2]],
      tone = (c, v, plus) => (c ? toLinear(c) : base.map(x => x * v + plus));
    share.room.value.set([
      ...tone(L.high, 0.16, 0.004),
      (i * 0.6180339887) % 1,
      ...(L.low ? toLinear(L.low)
      : bg ? [bg.r, bg.g, bg.b]
      : far),
      0,
      floor.r,
      floor.g,
      floor.b,
      F?.y ?? -1e3,
      ...far,
      F?.reach ?? 1,
      u.x,
      u.y,
      u.z,
      0.45,
      d.x,
      d.y,
      d.z,
      R * 0.0025,
      C.x,
      C.y,
      C.z,
      R,
      ...tone(L.near, 0.1, 0.003),
      0,
      dir.x,
      dir.z,
      gx,
      gy,
    ]);
    air.spot.value.set(C.x, C.y, C.z, R);
    air.turn.value = (i * 0.6180339887) % 1;
    BENT.tip.value.set(gx, gy, cam.projectionMatrix.elements[5] * H * 0.15, 0);
    {
      const w = even(i, WAVE),
        q = Math.cos(Math.PI * w);
      BENT.wave.value.set(1 + q, 1 - Math.cos(TAU * w), 1 - q, 2 * w - 1);
    }
    for (const l of [up, down, ...lamps, ...bulbs.map(q => q.l)]) {
      l.updateMatrixWorld();
      l.target?.updateMatrixWorld();
    }
    for (const m of glass) m.castShadow = m.userData.shades && i % 2 === 1;
    return { far, hazy };
  };
  const clear = (to, c, a) => {
    r.setRenderTarget(to);
    r.setClearColor(c, a);
    r.clear();
  };
  /* Everything solid first; then each thing of glass, the farthest first, so that it bends all that stands behind it. */
  const view = (into, e) => {
    e.layers.set(0);
    clear(into, 0, 0);
    into.texture.generateMipmaps = into === back || glass.length > 0;
    r.render(scene, e);
    let now = into;
    if (!glass.length) return now.texture;
    BENT.seenZ.value = into.depthTexture;
    BENT.exit.value = exit.texture;
    BENT.vp.value.multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse);
    BENT.vi.value.copy(BENT.vp.value).invert();
    const eyeAt = V3().setFromMatrixPosition(e.matrixWorld),
      depth = m => p.setFromMatrixPosition(m.matrixWorld).distanceTo(eyeAt);
    for (const m of glass.filter(shown).sort((a, b) => depth(b) - depth(a))) {
      const next = twins[now === twins[0] ? 1 : 0],
        own = m.material;
      next.texture.generateMipmaps = false;
      copy.uniforms.t.value = now.texture;
      pass(copy, next);
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      BENT.tip.value.w = 2 * m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis();
      e.layers.mask = m.layers.mask;
      m.material = farSide;
      clear(exit, 0, 0);
      r.render(scene, e);
      m.material = own;
      BENT.seen.value = now.texture;
      next.texture.generateMipmaps = true;
      r.setRenderTarget(next);
      r.clearDepth();
      r.render(scene, e);
      now = next;
    }
    e.layers.set(0);
    return now.texture;
  };
  const self = {
    scene,
    cam,
    parts,
    /* Draws the room into the frame at the current layer. */
    draw(g, t, { a = 1, add = 0 } = {}) {
      g.flush();
      o.update?.(t, parts, self);
      scene.updateMatrixWorld();
      const sub = g.sub,
        L = rig(t),
        asked = typeof o.bg === "function" ? o.bg(t) : (o.bg ?? L.bg),
        c = o.camera?.(t) ?? { at: [0, 1, 7], look: [0, 0.7, 0] };
      if (!sub.i) for (const m of fields) m.computeBoundingSphere();
      const focus = aim(c, sub),
        bg =
          o.bg === null ? null
          : asked ? color(asked)
          : new THREE.Color(),
        { far, hazy } = lights(L, sub, asked ? bg : null);
      if (bg && !asked) bg.setRGB(...far, THREE.LinearSRGBColorSpace);
      air.T.value = t;
      air.a_.value = a;
      r.shadowMap.needsUpdate = true;
      if (glass.length) {
        r.setRenderTarget(exit);
        r.render(scene, blind);
      }
      if (around.length && sub.i % 8 === 0) {
        cloth.visible = false;
        if (plate) plate.visible = false;
        look();
        if (plate) plate.visible = true;
      }
      cloth.visible = !!bg;
      if (bg) cloth.material.uniforms.c.value.copy(bg);
      cloth.material.uniforms.fall.value = asked ? 0 : 0.2;
      if (back) {
        under(F.y);
        plate.visible = false;
        own.back.value = view(back, eye);
        plate.visible = true;
        own.backZ.value = back.depthTexture;
        own.mm.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
        own.mi.value.copy(own.mm.value).invert();
        const [x, y] = bell(sub.mirror);
        own.mirror.value.set(F.mirror, F.rough, hazy ? 1 : 0, 0);
        own.tilt.value.set(x * F.rough, y * F.rough, (cam.projectionMatrix.elements[5] * H * 0.4) / WIDER, F.reach * 2);
        if (hazy) {
          lamps.forEach((l, j) => air.onto.value[j].copy(l.shadow.matrix));
          air.z.value = back.depthTexture;
          air.vi.value.copy(own.mi.value);
          air.a_.value = 1;
          clear(mist, 0, 0);
          pass(haze, mist);
          own.mist.value = mist.texture;
          air.a_.value = a;
        }
      }
      g.lay(view(main, cam), { a, add });
      if (!hazy) return;
      lamps.forEach((l, j) => air.onto.value[j].copy(l.shadow.matrix));
      air.z.value = main.depthTexture;
      air.vi.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
      air.eye.value.set(
        c.lens ?? 0,
        focus,
        (cam.projectionMatrix.elements[5] * H) / 2,
        20,
      ); /* The haze is drawn at half size; its grid lies elsewhere at every instant, so no step of it is left in the average. */
      over.uniforms.shift.value.copy(air.shift.value.set(sub.light[0] / W, sub.light[1] / H));
      clear(mist, 0, 0);
      pass(haze, mist);
      air.shift.value.set(0, 0);
      pass(over, g.here.a);
      if (n) r.render(dust, cam);
    },
    /* Where a point of the room lands on the frame, in pixels from the middle. */
    project(x, y, z) {
      const v = V3(x, y, z).project(cam);
      return [(v.x * W) / 2, (-v.y * H) / 2];
    },
  };
  o.ready?.(self);
  return self;
}
