// Brings bright and dark parts of the picture together the way the eye does: the frame is judged at three exposures, and each area takes most
// from the one that shows it best ("Exposure Fusion", Mertens et al. 2007, at low resolution as suggested by Bart Wronski). Blending from coarse
// to fine detail avoids halos. The result is how much to brighten or darken each spot; the final picture reads it along its own edges.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', LEVELS = 6;
// the film curve of the final picture for grey, and its reverse
const CURVE = `float curve( float x ) { float v = x / 0.6; return clamp( ( v * ( v + 0.0245786 ) - 0.000090537 ) / ( v * ( 0.983729 * v + 0.4329510 ) + 0.238081 ), 0.0, 1.0 ); }
float uncurve( float y ) { y = min( y, 0.985 ); float a = 0.983729 * y - 1.0, b = 0.4329510 * y - 0.0245786, c = 0.238081 * y + 0.000090537; return 0.6 * ( - b - sqrt( max( b * b - 4.0 * a * c, 0.0 ) ) ) / ( 2.0 * a ); }`;
const SPLIT = `precision highp float; layout( location = 0 ) out vec4 oShown; layout( location = 1 ) out vec4 oWeight; in vec2 vUv; uniform sampler2D tPic; uniform float uExposure, uLift, uHold; ${CURVE}
void main() { float l = max( dot( textureLod( tPic, vUv, 1.0 ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * uExposure, 1e-4 ); vec3 s = sqrt( vec3( curve( l * exp2( - uHold ) ), curve( l ), curve( l * exp2( uLift ) ) ) ), d = ( s - 0.5 ) * 3.1, w = exp( - d * d ) + 1e-4; w /= w.x + w.y + w.z; oShown = vec4( s, log2( l ) ); oWeight = vec4( w, 1.0 ); }`;
const FUSE = `varying vec2 vUv; uniform sampler2D tShown, tWeight; ${CURVE}
void main() { vec4 up = textureLod( tShown, vUv, float( ${LEVELS} ) ), here = up; float f = dot( up.rgb, textureLod( tWeight, vUv, float( ${LEVELS} ) ).rgb ); for ( int i = ${LEVELS} - 1; i >= 0; i -- ) { vec4 s = textureLod( tShown, vUv, float( i ) ); f += dot( s.rgb - up.rgb, textureLod( tWeight, vUv, float( i ) ).rgb ); up = s; if ( i == 0 ) here = s; }
	f = clamp( f, 0.0, 0.99 ); gl_FragColor = vec4( here.a, clamp( log2( max( uncurve( f * f ), 1e-5 ) ) - here.a, - 2.0, 3.0 ), 0.0, 1.0 ); }`;
// for the final picture: l is the brightness of the pixel (after exposure), the answer is a factor for it
export const TONE_GLSL = `uniform sampler2D tTone; uniform vec2 uTonePx; uniform float uTone;
float toneGain( vec2 uv, float l ) { float x = log2( max( l, 1e-4 ) ), n = 0.0; vec4 m = vec4( 0.0 ); for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) { vec2 o = vec2( float( i ), float( j ) ), v = textureLod( tTone, uv + o * uTonePx, 0.0 ).rg; float w = exp( - 0.5 * dot( o, o ) ); m += vec4( v, v.x * v.x, v.x * v.y ) * w; n += w; } m /= n;
	float a = ( m.w - m.x * m.y ) / ( max( m.z - m.x * m.x, 0.0 ) + 0.02 ); return exp2( uTone * clamp( m.y + a * ( x - m.x ), - 2.0, 3.0 ) * smoothstep( - 11.0, - 6.5, x ) ); }`;
export class Tone {
  constructor(picture) {
    const v = (value) => ({ value }), F = { type: THREE.HalfFloatType, depthBuffer: false }, M = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...o });
    this.split = new THREE.WebGLRenderTarget(4, 4, { ...F, count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.out = new THREE.WebGLRenderTarget(4, 4, { ...F, format: THREE.RGFormat });
    this.a = M(SPLIT, { tPic: v(picture), uExposure: v(1), uLift: v(1.6), uHold: v(1.1) }, { glslVersion: THREE.GLSL3 }); this.b = M(FUSE, { tShown: v(this.split.textures[0]), tWeight: v(this.split.textures[1]) }); this.quad = new FullScreenQuad(this.a); this.final = { tTone: v(this.out.texture), uTonePx: v(new THREE.Vector2()), uTone: v(0.62) };
  }
  resize(w, h) { const W = Math.max(8, w >> 2), H = Math.max(8, h >> 2); this.split.setSize(W, H); this.out.setSize(W, H); this.final.uTonePx.value.set(1 / W, 1 / H); }
  // day: 0 at night, when the dark should stay dark
  render(r, exposure, day) { if (!this.final.uTone.value) return; const u = this.a.uniforms; u.uExposure.value = exposure; u.uLift.value = 0.9 + 0.9 * day; u.uHold.value = 0.8 + 0.5 * day; this.quad.material = this.a; r.setRenderTarget(this.split); this.quad.render(r); this.quad.material = this.b; r.setRenderTarget(this.out); this.quad.render(r); }
}
