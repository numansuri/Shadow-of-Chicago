// Soft shadows where things meet: under cars, at the foot of a wall, in doorways, between legs.
// At every second pixel the depth picture is searched along a few lines for anything that stands between the surface and the sky
// ("Practical Realtime Strategies for Accurate Indirect Occlusion", Jimenez et al. 2016), then smoothed without crossing edges.
// Only sky light is darkened, never the sun, lamps or lit windows: solid materials leave the share of sky light in the alpha channel (shade.js).
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
// 1 / distance for every second pixel. On a flat surface it changes evenly across the picture, which makes edges easy to tell from slopes
// (to the right of it: the nearest thing within every 4 x 4 pixels, and above that within every 16 x 16, so that mirrored rays can skip empty space)
const NEAR = `uniform highp sampler2D tDepth; uniform vec2 uZ; uniform ivec2 uFull, uHalf; void main() { ivec2 p = ivec2( gl_FragCoord.xy ); float d = 1.0; if ( p.x < uHalf.x ) d = texelFetch( tDepth, min( p * 2, uFull - 1 ), 0 ).r;
	else { ivec2 q = p - ivec2( uHalf.x, 0 ); int k = 4, y = ( uHalf.y + 3 ) / 4; if ( q.y >= y ) { q.y -= y; k = 16; } ivec2 o = q * k; if ( o.x < uHalf.x && o.y < uHalf.y ) for ( int j = 0; j < k; j ++ ) for ( int i = 0; i < k; i ++ ) d = min( d, texelFetch( tDepth, min( ( o + ivec2( i, j ) ) * 2, uFull - 1 ), 0 ).r ); }
	gl_FragColor = vec4( uZ.x - uZ.y * d, 0.0, 0.0, 1.0 ); }`;
const SEARCH = `uniform highp sampler2D tNear; uniform ivec2 uHalf; uniform vec2 uPix, uTan; uniform float uPerM, uRadius, uPower, uReach, uSpan; const float HP = 1.5707963; const vec3 THIN = vec3( 1.0, 1.0, 1.7 );
float iz( ivec2 p ) { return texelFetch( tNear, clamp( p, ivec2( 0 ), uHalf - 1 ), 0 ).r; }
vec3 pos( ivec2 p ) { return vec3( ( ( vec2( p ) * 2.0 + 0.5 ) * uPix - 1.0 ) * uTan, 1.0 ) / iz( p ); }
void main() { ivec2 p = ivec2( gl_FragCoord.xy ), X = ivec2( 1, 0 ), Y = ivec2( 0, 1 ); float c = iz( p ), px = uRadius * uPerM * c; if ( c * uReach < 1.0 || px < 1.5 ) { gl_FragColor = vec4( 1.0, c, 0.0, 1.0 ); return; }
	vec3 P = pos( p ), V = - normalize( P ); vec4 a = vec4( iz( p - X ), iz( p + X ), iz( p - Y ), iz( p + Y ) ), b = vec4( iz( p - 2 * X ), iz( p + 2 * X ), iz( p - 2 * Y ), iz( p + 2 * Y ) ), e = abs( 2.0 * a - b - c ); vec3 dx = e.x < e.y ? P - pos( p - X ) : pos( p + X ) - P, dy = e.z < e.w ? P - pos( p - Y ) : pos( p + Y ) - P, N = normalize( cross( dx, dy ) ); if ( dot( N, V ) < 0.0 ) N = - N;
	px = min( px, float( uHalf.y ) * uSpan ); float n1 = float( ( ( ( p.x + p.y ) & 3 ) << 2 ) + ( p.x & 3 ) ) / 16.0, n2 = float( ( p.y - p.x ) & 3 ) / 4.0, R = uRadius, sum = 0.0;
	for ( int s = 0; s < LINES; s ++ ) { float t = ( float( s ) + n1 ) * 2.0 * HP / float( LINES ); vec2 w = vec2( cos( t ), sin( t ) ); vec3 D = vec3( w, 0.0 ), O = D - dot( D, V ) * V, A = normalize( cross( O, V ) ), Q = N - A * dot( N, A ); float ql = max( length( Q ), 1e-4 ), cn = clamp( dot( Q, V ) / ql, 0.0, 1.0 ), n = ( dot( O, Q ) < 0.0 ? - 1.0 : 1.0 ) * acos( cn ); vec2 low = vec2( cos( n + HP ), cos( n - HP ) ), h = low;
		for ( int k = 0; k < STEPS; k ++ ) { float r = ( float( k ) + n2 + 0.125 ) / float( STEPS ); ivec2 o = ivec2( round( w * max( r * r * px, 1.0 + float( k ) ) ) ); vec3 S = pos( p + o ) - P; float l = length( S ); h.x = max( h.x, mix( low.x, dot( S, V ) / l, clamp( ( R - length( S * THIN ) ) / ( 0.615 * R ), 0.0, 1.0 ) ) ); S = pos( p - o ) - P; l = length( S ); h.y = max( h.y, mix( low.y, dot( S, V ) / l, clamp( ( R - length( S * THIN ) ) / ( 0.615 * R ), 0.0, 1.0 ) ) ); }
		float h0 = - acos( clamp( h.y, - 1.0, 1.0 ) ), h1 = acos( clamp( h.x, - 1.0, 1.0 ) ), sn = sin( n ); sum += mix( ql, 1.0, 0.05 ) * ( 2.0 * cn + 2.0 * ( h0 + h1 ) * sn - cos( 2.0 * h0 - n ) - cos( 2.0 * h1 - n ) ) * 0.25; }
	float ao = pow( clamp( sum / float( LINES ), 0.03, 1.0 ), uPower ); gl_FragColor = vec4( mix( ao, 1.0, smoothstep( 0.55, 1.0, 1.0 / ( c * uReach ) ) ), c, 0.0, 1.0 ); }`;
// the search pattern repeats every 4 pixels, so weights 1 2 2 2 1 cancel it completely on any flat surface
const SMOOTH = `uniform highp sampler2D tAO; uniform ivec2 uHalf, uGo; vec2 g( int i ) { return texelFetch( tAO, clamp( ivec2( gl_FragCoord.xy ) + uGo * i, ivec2( 0 ), uHalf - 1 ), 0 ).rg; }
void main() { vec2 c = g( 0 ), a = g( - 1 ), b = g( 1 ), a2 = g( - 2 ), b2 = g( 2 ); float da = c.y - a.y, db = b.y - c.y, d = abs( da ) < abs( db ) ? da : db, t = 1.0 / ( 0.012 * c.y + 0.35 * abs( d ) ); vec4 w = vec4( 0.5, 1.0, 1.0, 0.5 ) * clamp( 1.5 - t * abs( vec4( a2.y, a.y, b.y, b2.y ) - c.y - d * vec4( - 2.0, - 1.0, 1.0, 2.0 ) ), 0.0, 1.0 ); gl_FragColor = vec4( ( c.x + dot( w, vec4( a2.x, a.x, b.x, b2.x ) ) ) / ( 1.0 + w.x + w.y + w.z + w.w ), c.y, 0.0, 1.0 ); }`;
// for the final picture: full resolution from the half-size result, taking the neighbours that lie at the same distance
export const CORNER_GLSL = `uniform highp sampler2D tDepth, tAO; uniform vec2 uZ; uniform ivec2 uHalf; uniform float uCorner;
float corner() { ivec2 p = ivec2( gl_FragCoord.xy ), h = p >> 1, o = p & 1; float c = uZ.x - uZ.y * texelFetch( tDepth, p, 0 ).r, s = 0.0, k = 0.0; for ( int j = 0; j <= o.y; j ++ ) for ( int i = 0; i <= o.x; i ++ ) { vec2 g = texelFetch( tAO, min( h + ivec2( i, j ), uHalf - 1 ), 0 ).rg; float w = 1.0 / ( 0.002 + abs( g.y - c ) / c ); s += g.x * w; k += w; } return mix( 1.0, s / k, uCorner ); }`;
export class Corners {
  constructor(lines = 4, steps = 4) {
    const rt = (type, format) => new THREE.WebGLRenderTarget(4, 4, { type, format, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), v = (value) => ({ value }); this.near = rt(THREE.FloatType, THREE.RedFormat); this.a = rt(THREE.HalfFloatType, THREE.RGFormat); this.b = rt(THREE.HalfFloatType, THREE.RGFormat);
    this.u = { tDepth: v(null), tNear: v(this.near.texture), tAO: v(null), uZ: v(new THREE.Vector2()), uFull: v(new THREE.Vector2(4, 4)), uHalf: v(new THREE.Vector2(2, 2)), uPix: v(new THREE.Vector2()), uTan: v(new THREE.Vector2()), uPerM: v(1), uRadius: v(1.5), uPower: v(1.45), uReach: v(190), uSpan: v(0.24), uGo: v(new THREE.Vector2()) };
    const mat = (fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); this.m = { near: mat(NEAR), search: mat(SEARCH, { LINES: lines, STEPS: steps }), smooth: mat(SMOOTH) }; this.quad = new FullScreenQuad(this.m.near); this.final = { tDepth: this.u.tDepth, tAO: v(this.a.texture), uZ: this.u.uZ, uHalf: this.u.uHalf, uCorner: v(1) };
  }
  resize(w, h) { const W = (w + 1) >> 1, H = (h + 1) >> 1; this.near.setSize(W + ((W + 3) >> 2), H); for (const t of [this.a, this.b]) t.setSize(W, H); this.u.uFull.value.set(w, h); this.u.uHalf.value.set(W, H); this.u.uPix.value.set(2 / w, 2 / h); }
  render(r, depth, cam) {
    const u = this.u, t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom, pass = (m, to) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r); }; u.tDepth.value = depth; u.uZ.value.set(1 / cam.near, 1 / cam.near - 1 / cam.far); u.uTan.value.set(t * cam.aspect, t); u.uPerM.value = u.uHalf.value.y / (2 * t); 
    pass(this.m.near, this.near); if (!this.final.uCorner.value) return; pass(this.m.search, this.a); u.tAO.value = this.a.texture; u.uGo.value.set(1, 0); pass(this.m.smooth, this.b); u.tAO.value = this.b.texture; u.uGo.value.set(0, 1); pass(this.m.smooth, this.a);
  }
}
