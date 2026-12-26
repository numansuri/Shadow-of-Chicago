// Reflections of what is really there in wet streets and the river. All of these surfaces lie flat, so one small extra picture is enough:
// at every second pixel that shows such a surface the mirrored ray is followed through the depth picture until it meets something.
// The next frame's streets and water only have to look their reflection up, sharp for puddles, streaked for rough wet asphalt.
// 1 / distance changes evenly along a ray on the screen, just like in the depth picture, so both can be compared step by step.
// Where the ray leaves the screen, the photographs of the city (atmosphere.js) take over.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export const MIRROR = { uMirT: { value: null }, uMirF: { value: null }, uMirVP: { value: new THREE.Matrix4() }, uMirOn: { value: 0 } };
// what a surface at p with the normal n mirrors, and how much of it is known. Bumps shift the picture, the more the further away the mirrored thing is
export const MIRROR_GLSL = `uniform sampler2D uMirT, uMirF; uniform highp mat4 uMirVP; uniform float uMirOn;
vec4 mirrored( vec3 p, vec3 n, float rough ) {
	vec4 q = uMirVP * vec4( p, 1.0 ); if ( q.w < 0.05 ) return vec4( 0.0 ); vec2 u = q.xy / q.w * 0.5 + 0.5, o = vec2( 0.0 ); vec3 v = reflect( normalize( p - cameraPosition ), n ); vec4 e = uMirVP * vec4( v.x, - max( v.y, 0.012 ), v.z, 0.0 ); if ( e.w > 0.02 ) o = e.xy / e.w * 0.5 + 0.5 - u;
	vec4 s = textureLod( uMirT, u, 1.0 ); o *= s.a; s = textureLod( uMirT, u + o, 0.6 ); vec4 f = textureLod( uMirF, u + o, 0.0 ); if ( f.a < 0.02 ) return vec4( 0.0 ); vec3 c = f.rgb / f.a; c = mix( c, s.a > 0.02 ? s.rgb / s.a : c, smoothstep( 0.20, 0.05, rough ) );
	vec2 b = smoothstep( vec2( - 0.05 ), vec2( 0.0 ), u ) * smoothstep( vec2( - 0.05 ), vec2( 0.0 ), 1.0 - u ); return vec4( c, b.x * b.y * smoothstep( 0.02, 0.3, f.a ) ); }`;
const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const COPY = 'uniform sampler2D tFull; uniform vec2 uPx; void main() { vec3 c = texture2D( tFull, gl_FragCoord.xy * uPx ).rgb; gl_FragColor = vec4( min( c, vec3( 24.0 ) ), 1.0 ); }';
// colour times weight, weight. The weight is the share of the way that lies behind the surface: near 0 where a tyre touches the street, 1 for the sky.
// It tells how far the reflection blurs, and keeps sharp things from bleeding into blurred ones. Nothing flat here: 0
const TRACE = `#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH 0.00130208333
#define CUBEUV_TEXEL_HEIGHT 0.0009765625
#define CUBEUV_MAX_MIP 8.0
#include <cube_uv_reflection_fragment>
uniform sampler2D tPic, uEnvLo, uEnvHi, uCity; uniform highp sampler2D tNear; uniform highp mat4 uVP, uCam; uniform highp vec2 uPix, uTan, uHalf; uniform vec4 uRect; uniform float uTop;
float mirZ( vec2 q, int k ) { ivec2 h = ivec2( uHalf ), p = clamp( ivec2( q ), ivec2( 0 ), h - 1 ); return texelFetch( tNear, k == 1 ? p : k == 4 ? p / 4 + ivec2( h.x, 0 ) : p / 16 + ivec2( h.x, ( h.y + 3 ) / 4 ), 0 ).r; }
// pixels from y to the next tile border in direction g
float mirGo( float y, float g, float k ) { float f = mod( y, k ); return max( g > 0.0 ? k - f : f, 0.0 ) + 0.02; }
vec3 at( vec2 p ) { float z = 1.0 / max( mirZ( p, 1 ), 1e-6 ); vec2 s = ( ( floor( p ) * 2.0 + 0.5 ) * uPix - 1.0 ) * uTan; return ( uCam * vec4( s * z, - z, 1.0 ) ).xyz; }
// from p along r. own: change of 1 / distance across one pixel of the surface itself
vec4 follow( vec3 p, vec3 r, float own ) {
	float sky = smoothstep( 0.62, 0.95, texture2D( uCity, ( p.xz - uRect.xy ) * uRect.zw ).g ) * 0.85; vec3 far = mix( textureCubeUV( uEnvLo, r, 0.1 ).rgb, textureCubeUV( uEnvHi, r, 0.1 ).rgb, sky ) * 0.9;
	vec4 a = uVP * vec4( p, 1.0 ), b = uVP * vec4( r, 0.0 ); if ( b.w < - 0.6 ) return vec4( far, 1.0 ); vec3 s0 = vec3( a.xy / a.w * 0.5 + 0.5, 1.0 / a.w ), s1;
	// far end: the vanishing point of the ray, or a spot before the eye if it comes this way
	float tk; if ( b.w > 1e-3 ) { s1 = vec3( b.xy / b.w * 0.5 + 0.5, 0.0 ); tk = 1.0 / b.w; } else { float T = min( 0.92 * a.w / max( - b.w, 1e-3 ), 300.0 ); vec4 e = a + b * T; s1 = vec3( e.xy / e.w * 0.5 + 0.5, 1.0 / e.w ); tk = T * s1.z; }
	vec3 d = s1 - s0; vec2 g = ( step( vec2( 0.0 ), d.xy ) - s0.xy ) / ( d.xy + ( step( vec2( 0.0 ), d.xy ) * 2.0 - 1.0 ) * 1e-6 ); float m = min( 1.0, min( g.x, g.y ) );
	// from here on in pixels, one step per pixel along the longer side
	vec3 S = vec3( s0.xy * uHalf, s0.z ), D = vec3( d.xy * uHalf, d.z ) * m; bool up = abs( D.y ) > abs( D.x ); float L = up ? abs( D.y ) : abs( D.x ); if ( L < 2.0 ) return vec4( far, 1.0 ); D /= L; float y0 = up ? S.y : S.x, dy = up ? D.y : D.x, n = 1.0, hit = - 1.0, hid = 0.0, since = 0.0;
	// hid: 1 / distance of a thing the ray is passing behind, since: where that began. If it comes out from behind something small and is behind the next surface already, it must have hit that one unseen
	for ( int i = 0; i < 48; i ++ ) { if ( n >= L ) break; float n2 = min( L, n + mirGo( y0 + dy * n, dy, 16.0 ) );
		if ( S.z + D.z * ( D.z < 0.0 ? n2 : n ) < mirZ( S.xy + D.xy * ( n + n2 ) * 0.5, 16 ) - own ) for ( int j = 0; j < 5; j ++ ) { if ( n >= n2 ) break; float n3 = min( n2, n + mirGo( y0 + dy * n, dy, 4.0 ) );
			if ( S.z + D.z * ( D.z < 0.0 ? n3 : n ) < mirZ( S.xy + D.xy * ( n + n3 ) * 0.5, 4 ) - own ) for ( int q = 0; q < 5; q ++ ) { float n4 = min( n3, n + 1.0 ); vec3 c = S + D * n4; float ks = mirZ( c.xy, 1 );
				if ( c.z < ks * 0.998 - own ) { float z = 1.0 / max( c.z, 1e-5 ); if ( z - 1.0 / ks < 0.35 + 0.03 / ks + ( z - 1.0 / ( c.z - D.z ) ) * 1.5 || hid > ks * 1.15 && since > 12.0 && n4 - since < 16.0 && z - 1.0 / ks < 0.4 * z ) { hit = n4; break; } if ( hid == 0.0 ) since = n4; hid = max( hid, ks ); } else hid = 0.0; n = n4; if ( n >= n3 ) break; }
			if ( hit >= 0.0 ) break; n = n3; }
		if ( hit >= 0.0 ) break; n = n2; }
	// nothing met: what shows at the vanishing point, or beyond the edge of the screen half the photographs, half whatever is at the edge
	vec2 end = s0.xy + d.xy * m, in2 = smoothstep( vec2( 0.0 ), vec2( 0.06, 0.1 ), min( s1.xy, 1.0 - s1.xy ) ); float seen = b.w > 1e-3 ? in2.x * in2.y : 0.0; vec4 o = vec4( mix( far, textureLod( tPic, clamp( end, 0.03, 0.97 ), 5.0 ).rgb, hid > 0.0 ? 0.8 : 0.4 ), 1.0 ); if ( seen > 0.0 ) o.rgb = mix( o.rgb, textureLod( tPic, s1.xy, hid > 0.0 ? 3.0 : 1.0 ).rgb, seen ); if ( hit < 0.0 ) return o;
	// between which two pixels exactly
	float e0 = S.z + D.z * ( hit - 1.0 ) - mirZ( S.xy + D.xy * ( hit - 1.0 ), 1 ) * 0.998 + own, e1 = S.z + D.z * hit - mirZ( S.xy + D.xy * hit, 1 ) * 0.998 + own; if ( e0 > 0.0 && e1 < 0.0 ) hit -= 1.0 - e0 / ( e0 - e1 );
	vec3 h = vec3( ( S.xy + D.xy * hit ) / uHalf, S.z + D.z * hit ); float t = hit * m / L * tk / max( h.z, 1e-5 ); vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.05, 0.02 ), h.xy ) * smoothstep( vec2( 0.0 ), vec2( 0.05, 0.12 ), 1.0 - h.xy );
	return mix( o, vec4( textureLod( tPic, h.xy, 0.0 ).rgb, clamp( t / ( t + a.w ), 0.03, 1.0 ) ), e.x * e.y * ( 1.0 - smoothstep( 0.25, 0.6, - b.w ) ) ); }
void main() { gl_FragColor = vec4( 0.0 ); vec2 q = floor( gl_FragCoord.xy ) + 0.5, X = vec2( 1.0, 0.0 ), Y = vec2( 0.0, 1.0 ); float c = mirZ( q, 1 ); if ( c < 3e-4 ) return; vec3 P = at( q ); if ( P.y > uTop ) return;
	vec4 k = abs( vec4( mirZ( q - X, 1 ), mirZ( q + X, 1 ), mirZ( q - Y, 1 ), mirZ( q + Y, 1 ) ) - c ); vec3 dx = k.x < k.y ? P - at( q - X ) : at( q + X ) - P, dy = k.z < k.w ? P - at( q - Y ) : at( q + Y ) - P, N = normalize( cross( dx, dy ) ); if ( abs( N.y ) < 0.9 ) return;
	vec3 r = normalize( P - uCam[ 3 ].xyz ); if ( r.y > - 0.002 ) return; r.y = - r.y; vec4 o = follow( P, r, 1.5 * max( min( k.x, k.y ), min( k.z, k.w ) ) ); gl_FragColor = vec4( min( o.rgb, vec3( 24.0 ) ) * o.a, o.a ); }`;
// rough wet asphalt: far more blur along the ray than across it, growing with the distance behind the surface
const FILM = `uniform sampler2D tT; uniform vec2 uHalf; uniform float uPer; void main() { vec2 u = gl_FragCoord.xy / uHalf; float k = textureLod( tT, u, 0.0 ).a; if ( k < 0.02 ) { k = textureLod( tT, u, 4.0 ).a; if ( k < 0.002 ) { gl_FragColor = vec4( 0.0 ); return; } k = 0.1; }
	float R = clamp( 0.15 * k * uPer, 1.5, 80.0 ), lod = log2( max( R * 0.25, 1.0 ) ); vec4 s = vec4( 0.0 ); for ( int i = - 4; i <= 4; i ++ ) { float f = float( i ) * 0.25; s += exp( - 2.2 * f * f ) * textureLod( tT, u + vec2( 0.0, f * R / uHalf.y ), lod ); } gl_FragColor = s.a > 1e-4 ? vec4( s.rgb / s.a, 1.0 ) : vec4( 0.0 ); }`;
export class Mirror {
  // corners: owns the depth picture. shared: the uniforms every material of the city knows
  constructor(corners, shared) {
    const rt = (mips) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter }), v = (value) => ({ value }), mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending }), c = corners.u;
    this.c = rt(true); this.t = rt(true); this.f = rt(false); this.shared = shared; this.copy = mat(COPY, { tFull: v(null), uPx: v(new THREE.Vector2()) }); this.per = v(1); this.top = v(1);
    this.trace = mat(TRACE, { tPic: v(this.c.texture), tNear: v(corners.near.texture), uEnvLo: shared.uEnvLo, uEnvHi: shared.uEnvHi, uCity: shared.uCity, uRect: shared.uRect, uVP: MIRROR.uMirVP, uCam: v(new THREE.Matrix4()), uPix: c.uPix, uTan: c.uTan, uHalf: c.uHalf, uTop: this.top }); this.film = mat(FILM, { tT: v(this.t.texture), uHalf: c.uHalf, uPer: this.per });
    this.quad = new FullScreenQuad(this.copy); this.ready = false; this.wanted = true; MIRROR.uMirT.value = this.t.texture; MIRROR.uMirF.value = this.f.texture;
  }
  resize(w, h) { const W = (w + 1) >> 1, H = (h + 1) >> 1; for (const t of [this.c, this.t, this.f]) t.setSize(W, H); this.copy.uniforms.uPx.value.set(2 / w, 2 / h); this.ready = false; }
  // only the player's own view may look things up, not the cameras that photograph the city
  begin() { MIRROR.uMirOn.value = this.ready && this.wanted ? 1 : 0; }
  // after the picture is drawn: keep a copy with softer and softer versions, then work out the reflections for the next one
  keep(r, color, cam) {
    const pass = (m, to) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r); }; MIRROR.uMirOn.value = 0; this.copy.uniforms.tFull.value = color; pass(this.copy, this.c); if (!this.wanted || !this.shared.uEnvLo.value) return;
    MIRROR.uMirVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.trace.uniforms.uCam.value.copy(cam.matrixWorld); this.per.value = (this.c.height / 2 / Math.tan((cam.fov * Math.PI) / 360)) * cam.zoom; this.top.value = this.shared.uWet.value > 0.15 || this.shared.uSnow.value > 0.002 ? 0.6 : -5.2; pass(this.trace, this.t); pass(this.film, this.f); this.ready = true;
  }
}
