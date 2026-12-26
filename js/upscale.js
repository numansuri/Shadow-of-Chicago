// Shows the finished picture at the full resolution of the screen although the game draws fewer pixels: first it is enlarged
// along its edges (EASU), then sharpened (RCAS). GLSL version of AMD FidelityFX Super Resolution 1.0, used under this licence:
//
// Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files
// (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge,
// publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
// subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or
// substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
// BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE,
// ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
// 12 pixels around the spot, weighted by a kernel that is stretched along the edge running through them
const EASU = `uniform sampler2D tIn; uniform vec2 uIn, uOut; ivec2 M;
vec3 px( ivec2 p ) { return texelFetch( tIn, clamp( p, ivec2( 0 ), M ), 0 ).rgb; }
float L( vec3 c ) { return c.b * 0.5 + ( c.r * 0.5 + c.g ); }
void edge( inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e ) {
	float dx = d - b, lx = max( abs( d - c ), abs( c - b ) ); dir.x += dx * w; lx = lx > 0.0 ? clamp( abs( dx ) / lx, 0.0, 1.0 ) : 0.0; len += lx * lx * w;
	float dy = e - a, ly = max( abs( e - c ), abs( c - a ) ); dir.y += dy * w; ly = ly > 0.0 ? clamp( abs( dy ) / ly, 0.0, 1.0 ) : 0.0; len += ly * ly * w; }
void tap( inout vec3 ac, inout float aw, vec2 o, vec2 dir, vec2 l2, float lob, float clp, vec3 c ) {
	vec2 v = vec2( dot( o, dir ), dot( o, vec2( - dir.y, dir.x ) ) ) * l2; float d2 = min( dot( v, v ), clp ), b = 0.4 * d2 - 1.0, a = lob * d2 - 1.0;
	b = 1.5625 * b * b - 0.5625; float w = b * a * a; ac += c * w; aw += w; }
void main() { M = ivec2( uIn ) - 1; vec2 pp = gl_FragCoord.xy * uIn / uOut - 0.5, fp = floor( pp ); pp -= fp; ivec2 i = ivec2( fp );
	vec3 b = px( i + ivec2( 0, - 1 ) ), c = px( i + ivec2( 1, - 1 ) ), e = px( i + ivec2( - 1, 0 ) ), f = px( i ), g = px( i + ivec2( 1, 0 ) ), h = px( i + ivec2( 2, 0 ) );
	vec3 q = px( i + ivec2( - 1, 1 ) ), j = px( i + ivec2( 0, 1 ) ), k = px( i + ivec2( 1, 1 ) ), l = px( i + ivec2( 2, 1 ) ), n = px( i + ivec2( 0, 2 ) ), o = px( i + ivec2( 1, 2 ) );
	float bL = L( b ), cL = L( c ), eL = L( e ), fL = L( f ), gL = L( g ), hL = L( h ), qL = L( q ), jL = L( j ), kL = L( k ), lL = L( l ), nL = L( n ), oL = L( o );
	vec2 dir = vec2( 0.0 ); float len = 0.0;
	edge( dir, len, ( 1.0 - pp.x ) * ( 1.0 - pp.y ), bL, eL, fL, gL, jL ); edge( dir, len, pp.x * ( 1.0 - pp.y ), cL, fL, gL, hL, kL );
	edge( dir, len, ( 1.0 - pp.x ) * pp.y, fL, qL, jL, kL, nL ); edge( dir, len, pp.x * pp.y, gL, jL, kL, lL, oL );
	float dr = dot( dir, dir ); dir = dr < 1.0 / 32768.0 ? vec2( 1.0, 0.0 ) : dir / sqrt( dr ); len = len * 0.5; len *= len;
	float st = dot( dir, dir ) / max( abs( dir.x ), abs( dir.y ) ); vec2 l2 = vec2( 1.0 + ( st - 1.0 ) * len, 1.0 - 0.5 * len ); float lob = 0.5 + ( 0.21 - 0.5 ) * len, clp = 1.0 / lob;
	vec3 mn = min( min( f, g ), min( j, k ) ), mx = max( max( f, g ), max( j, k ) ), ac = vec3( 0.0 ); float aw = 0.0;
	tap( ac, aw, vec2( 0, - 1 ) - pp, dir, l2, lob, clp, b ); tap( ac, aw, vec2( 1, - 1 ) - pp, dir, l2, lob, clp, c ); tap( ac, aw, vec2( - 1, 1 ) - pp, dir, l2, lob, clp, q );
	tap( ac, aw, vec2( 0, 1 ) - pp, dir, l2, lob, clp, j ); tap( ac, aw, - pp, dir, l2, lob, clp, f ); tap( ac, aw, vec2( - 1, 0 ) - pp, dir, l2, lob, clp, e );
	tap( ac, aw, vec2( 1, 1 ) - pp, dir, l2, lob, clp, k ); tap( ac, aw, vec2( 2, 1 ) - pp, dir, l2, lob, clp, l ); tap( ac, aw, vec2( 2, 0 ) - pp, dir, l2, lob, clp, h );
	tap( ac, aw, vec2( 1, 0 ) - pp, dir, l2, lob, clp, g ); tap( ac, aw, vec2( 1, 2 ) - pp, dir, l2, lob, clp, o ); tap( ac, aw, vec2( 0, 2 ) - pp, dir, l2, lob, clp, n );
	gl_FragColor = vec4( clamp( ac / aw, mn, mx ), 1.0 ); }`;
// lifts the contrast of each pixel against its four neighbours as far as it goes without clipping
const RCAS = `uniform sampler2D tIn; uniform float uKeen; vec3 at( ivec2 p ) { return texelFetch( tIn, clamp( p, ivec2( 0 ), textureSize( tIn, 0 ) - 1 ), 0 ).rgb; }
void main() { ivec2 p = ivec2( gl_FragCoord.xy ); vec3 e = at( p ), b = at( p + ivec2( 0, - 1 ) ), d = at( p + ivec2( - 1, 0 ) ), f = at( p + ivec2( 1, 0 ) ), h = at( p + ivec2( 0, 1 ) );
	vec3 mn = min( min( b, d ), min( f, h ) ), mx = max( max( b, d ), max( f, h ) ), hi = min( mn, e ) / max( 4.0 * mx, 1e-4 ), ha = ( 1.0 - max( mx, e ) ) / min( 4.0 * mn - 4.0, - 1e-4 ), lo = max( - hi, ha );
	float lobe = max( - 0.1875, min( max( lo.r, max( lo.g, lo.b ) ), 0.0 ) ) * uKeen; gl_FragColor = vec4( ( lobe * ( b + d + h + f ) + e ) / ( 4.0 * lobe + 1.0 ), 1.0 ); }`;
export class Upscaler {
  constructor() {
    const rt = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), v = (value) => ({ value }), mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.small = rt(); this.big = rt(); this.easu = mat(EASU, { tIn: v(this.small.texture), uIn: v(new THREE.Vector2()), uOut: v(new THREE.Vector2()) }); this.rcas = mat(RCAS, { tIn: v(this.big.texture), uKeen: v(0.8) }); this.quad = new FullScreenQuad(this.easu); this.on = false;
  }
  // w h: the size the game draws, W H: the size of the screen
  resize(w, h, W, H) { this.on = W > w * 1.02; if (!this.on) return; this.small.setSize(w, h); this.big.setSize(W, H); this.easu.uniforms.uIn.value.set(w, h); this.easu.uniforms.uOut.value.set(W, H); }
  render(r) { this.quad.material = this.easu; r.setRenderTarget(this.big); this.quad.render(r); this.quad.material = this.rcas; r.setRenderTarget(null); this.quad.render(r); }
}
