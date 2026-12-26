// Light that is visible in the air itself: beams of sun between towers and through the 'L' tracks, and the glow around street lamps in fog,
// rain and snow. For every fourth pixel a few points along the line of sight are tested against the sun shadow maps, then smoothed without
// crossing edges. The even part of the haze is in shade.js; this adds what the sun and the lamps do to it.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const MARCH = `precision highp sampler2DShadow; uniform highp sampler2D tNear; uniform highp sampler2DShadow uSunD; uniform sampler2D tFar, uCity, uShade; uniform vec4 uRect, uShadeK; uniform vec2 uShadeGo, uSize, uTan; uniform ivec2 uHalf; uniform mat4 uNearM, uFarM; uniform mat3 uTurn; uniform vec3 uEye, uSun, uSunC, uLamp; uniform float uFogD, uFogH, uBeams, uMist;
#include <packing>
float hg( float c, float g ) { float k = 1.0 + g * g - 2.0 * g * c; return ( 1.0 - g * g ) / ( 12.566 * k * sqrt( k ) ); }
float sunny( vec3 p ) { float s = 1.0; vec3 q = ( uNearM * vec4( p, 1.0 ) ).xyz; if ( min( q.x, q.y ) > 0.01 && max( q.x, q.y ) < 0.99 && q.z < 1.0 ) s = textureGrad( uSunD, vec3( q.xy, q.z - 0.0002 ), vec2( 0.0 ), vec2( 0.0 ) ); else { q = ( uFarM * vec4( p, 1.0 ) ).xyz; if ( min( q.x, q.y ) > 0.0 && max( q.x, q.y ) < 1.0 ) s = step( q.z - 0.0003, unpackRGBAToDepth( textureLod( tFar, q.xy, 0.0 ) ) ); } return s; }
void main() { ivec2 p = ivec2( gl_FragCoord.xy ); float k = texelFetch( tNear, min( p * 2, uHalf - 1 ), 0 ).r; vec3 v = vec3( ( gl_FragCoord.xy * 2.0 / uSize - 1.0 ) * uTan, - 1.0 ); float len = length( v ), end = min( 1.0 / max( k, 1e-4 ), 900.0 ) * len; vec3 d = uTurn * ( v / len ); float c = dot( d, uSun ), phase = hg( c, 0.74 ) * 0.8 + hg( c, 0.25 ) * 0.2;
	float n = ( float( ( ( ( p.x + p.y ) & 3 ) << 2 ) + ( p.x & 3 ) ) + 0.5 ) / 16.0, sum = 0.0, lamps = 0.0, t0 = 0.0; const float N = 16.0;
	for ( float i = 0.0; i < N; i ++ ) { float q = ( i + 1.0 ) / N, t1 = end * q * q, t = mix( t0, t1, n ), dt = t1 - t0; vec3 x = uEye + d * t; float thick = exp( - max( x.y, 0.0 ) / uFogH ) * exp( - uFogD * t ) * dt; sum += sunny( x ) * thick; if ( uMist > 0.0 && t < 160.0 && x.y < 14.0 ) { vec2 u = ( x.xz - uRect.xy ) * uRect.zw; if ( min( u.x, u.y ) > 0.0 && max( u.x, u.y ) < 1.0 ) lamps += textureLod( uCity, u, 0.0 ).r * smoothstep( 13.0, 5.5, x.y ) * dt * exp( - uFogD * t ); } t0 = t1; }
	float cloud = uShadeK.z > 0.0 ? mix( 1.0, textureLod( uShade, ( ( uEye.xz + d.xz * end * 0.4 ) * 0.001 - uShadeGo ) / 9.0 + 0.5, 0.0 ).r, uShadeK.z ) : 1.0;
	gl_FragColor = vec4( min( uSunC * phase * uFogD * sum * uBeams * cloud + uLamp * lamps * uMist, vec3( 8.0 ) ), k ); }`;
const SMOOTH = `uniform highp sampler2D tAir; uniform ivec2 uQuarter, uGo; vec4 g( int i ) { return texelFetch( tAir, clamp( ivec2( gl_FragCoord.xy ) + uGo * i, ivec2( 0 ), uQuarter - 1 ), 0 ); }
void main() { vec4 c = g( 0 ), s = c * 1.0; float n = 1.0; for ( int i = - 2; i <= 2; i ++ ) { if ( i == 0 ) continue; vec4 q = g( i ); float w = ( abs( i ) == 2 ? 0.5 : 1.0 ) * clamp( 1.6 - abs( q.a - c.a ) / ( 0.10 * c.a + 1e-4 ), 0.0, 1.0 ); s += q * w; n += w; } gl_FragColor = vec4( s.rgb / n, c.a ); }`;
// for the final picture: the four nearest results, those at the same distance count most
export const AIR_GLSL = `uniform highp sampler2D tAir; uniform ivec2 uQuarter; uniform float uAir;
vec3 airLight( float k ) { vec2 q = gl_FragCoord.xy * 0.25 - 0.5, f = fract( q ); ivec2 b = ivec2( floor( q ) ); vec3 s = vec3( 0.0 ); float n = 0.0; for ( int j = 0; j < 2; j ++ ) for ( int i = 0; i < 2; i ++ ) { vec4 a = texelFetch( tAir, clamp( b + ivec2( i, j ), ivec2( 0 ), uQuarter - 1 ), 0 ); float w = ( i == 0 ? 1.0 - f.x : f.x ) * ( j == 0 ? 1.0 - f.y : f.y ) / ( 0.02 + abs( a.a - k ) / ( k + 1e-4 ) ) + 1e-5; s += a.rgb * w; n += w; } return uAir * s / n; }`;
export class Air {
  constructor(U, near) {
    const v = (value) => ({ value }), rt = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), M = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending }); this.a = rt(); this.b = rt(); this.U = U;
    this.u = { tNear: v(near.texture), uSunD: U.uSunD, tFar: v(null), uCity: U.uCity, uShade: U.uShade, uRect: U.uRect, uShadeK: U.uShadeK, uShadeGo: U.uShadeGo, uLamp: U.uLamp, uFogD: U.uFogD, uFogH: U.uFogH, uSize: v(new THREE.Vector2()), uTan: v(new THREE.Vector2()), uHalf: v(new THREE.Vector2()), uNearM: v(new THREE.Matrix4()), uFarM: v(new THREE.Matrix4()), uTurn: v(new THREE.Matrix3()), uEye: v(new THREE.Vector3()), uSun: v(new THREE.Vector3()), uSunC: v(new THREE.Color()), uBeams: v(1), uMist: v(0) };
    this.march = M(MARCH, this.u); this.smooth = M(SMOOTH, { tAir: v(null), uQuarter: v(new THREE.Vector2()), uGo: v(new THREE.Vector2()) }); this.quad = new FullScreenQuad(this.march); this.final = { tAir: v(this.a.texture), uQuarter: this.smooth.uniforms.uQuarter, uAir: v(1) };
  }
  resize(w, h) { const W = (w + 3) >> 2, H = (h + 3) >> 2; this.a.setSize(W, H); this.b.setSize(W, H); this.final.uQuarter.value.set(W, H); this.u.uSize.value.set(w / 2, h / 2); this.u.uHalf.value.set((w + 1) >> 1, (h + 1) >> 1); }
  // beams: strength of the sun's part, mist: how much the lamps light up the air
  render(r, cam, sun, far, dir, beams, mist) {
    if (!this.final.uAir.value || !sun.shadow.map || !far.shadow.map) return; const u = this.u, t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom, pass = (m, to) => { this.quad.material = m; r.setRenderTarget(to); this.quad.render(r); }, s = this.smooth.uniforms;
    u.uTan.value.set(t * cam.aspect, t); u.uTurn.value.setFromMatrix4(cam.matrixWorld); u.uEye.value.setFromMatrixPosition(cam.matrixWorld); u.tFar.value = far.shadow.map.texture; u.uNearM.value.copy(sun.shadow.matrix); u.uFarM.value.copy(far.shadow.matrix); u.uSun.value.copy(dir); u.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); u.uBeams.value = beams; u.uMist.value = mist;
    pass(this.march, this.a); s.tAir.value = this.a.texture; s.uGo.value.set(1, 0); pass(this.smooth, this.b); s.tAir.value = this.b.texture; s.uGo.value.set(0, 1); pass(this.smooth, this.a);
  }
}
