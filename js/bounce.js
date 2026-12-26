// Light that arrives indirectly: from the open part of the sky, from walls and pavements in the sun, at night from lamps and shop windows.
// A grid of points covers downtown, 6 m apart and in 10 layers that get wider with height. From each point rays go out over a map of the
// building heights; where one lands, the sun shadow map tells whether that wall is lit. What comes back is stored per point as an average
// colour and a direction (the first two bands of spherical harmonics), so a wall facing a sunny facade gets its warm light and one that
// faces away does not. Light that has bounced is itself part of the grid, so later rounds add the second and third bounce.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const CELL = 6, LAYERS = 10, AREA = { x0: -1100, z0: -1220, w: 397, d: 352 }, TILES = 8, SETTLED = 10;
export const BOUNCE = { uGI: { value: null }, uGIA: { value: new THREE.Vector4(AREA.x0, AREA.z0, 1 / (AREA.w * CELL), 1 / (AREA.d * CELL)) }, uGIOn: { value: 0 } };
// layer k lies 5.26 * ( exp( 0.451 k ) - 1 ) + 1.5 metres up: 1.5, 4.5, 9, 17, 28, 46, 75, 120, 190, 300
export const BOUNCE_GLSL = `uniform highp sampler3D uGI; uniform vec4 uGIA; uniform float uGIOn;
// light falling on a surface at p that faces n
vec3 bounced( vec3 p, vec3 n ) { vec3 q = p + n * vec3( 3.0, 1.2, 3.0 ); float k = log( max( q.y - 1.5, 0.0 ) / 5.26 + 1.0 ) / 0.451, w = ( min( k, ${LAYERS - 1}.0 ) + 0.5 ) / ${LAYERS * 3}.0; vec2 u = ( q.xz - uGIA.xy ) * uGIA.zw; vec4 m = vec4( 1.0, 2.0 * n );
	vec3 c = vec3( dot( textureLod( uGI, vec3( u, w ), 0.0 ), m ), dot( textureLod( uGI, vec3( u, w + 1.0 / 3.0 ), 0.0 ), m ), dot( textureLod( uGI, vec3( u, w + 2.0 / 3.0 ), 0.0 ), m ) ); return 3.14159265 * max( c, vec3( 0.0 ) ); }
// 1 inside the grid, 0 outside
float inGrid( vec3 p ) { vec2 q = ( p.xz - uGIA.xy ) * uGIA.zw, e = smoothstep( vec2( 0.0 ), vec2( 0.03 ), min( q, 1.0 - q ) ); return uGIOn * e.x * e.y; }
`;
const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const TRACE = `precision highp float; precision highp sampler3D; layout( location = 0 ) out vec4 oR; layout( location = 1 ) out vec4 oG; layout( location = 2 ) out vec4 oB;
uniform sampler2D tTall, tPaint, tSky, tFields, tFar, tClouds; uniform vec4 uTallR, uClouds; uniform vec2 uCloudsGo; uniform mat4 uFarM; uniform mat3 uSpin; uniform vec3 uSun, uSunC, uLampC, uShop; uniform float uY, uSkyK, uSkyTurn, uWin, uCell; uniform vec2 uOrigin;
${BOUNCE_GLSL}
#include <packing>
float tall( vec2 p, float l ) { return textureLod( tTall, ( p - uTallR.xy ) * uTallR.zw, l ).r; } vec4 field( vec2 p ) { return textureLod( tFields, ( p - uTallR.xy ) * uTallR.zw, 0.0 ); }
vec3 sky( vec3 d ) { return textureLod( tSky, vec2( ( atan( d.z, d.x ) + uSkyTurn ) / 6.2831853 + 0.5, asin( clamp( d.y, - 1.0, 1.0 ) ) / 3.14159265 + 0.5 ), 0.0 ).rgb * uSkyK; }
float sunny( vec3 p ) { vec4 c = uFarM * vec4( p, 1.0 ); vec3 q = c.xyz / c.w; if ( min( q.x, q.y ) < 0.0 || max( q.x, q.y ) > 1.0 ) return 1.0; float s = step( q.z - 0.0003, unpackRGBAToDepth( textureLod( tFar, q.xy, 0.0 ) ) ); return uClouds.z > 0.0 ? s * mix( 1.0, textureLod( tClouds, ( p.xz * 0.001 - uClouds.xy * p.y - uCloudsGo ) / 9.0 + 0.5, 0.0 ).r, uClouds.z ) : s; }
// what the surface at p sends back
vec3 glow( vec3 p, vec3 n, bool wall ) { vec4 a = textureLod( tPaint, ( p.xz - n.xz * 1.6 - uTallR.xy ) * uTallR.zw, 0.0 ), f = field( p.xz + n.xz ); vec3 e = uSunC * max( dot( n, uSun ), 0.0 ) * sunny( p + n * 0.9 ) + bounced( p, n ) * inGrid( p ) + uLampC * f.r * 1.5 * exp( - max( p.y - 6.4, 0.0 ) * 0.45 ) * ( 0.62 + 0.38 * n.y ); vec3 c = a.rgb * e / 3.14159265;
	if ( wall ) { if ( p.y < 4.4 ) c += uShop * a.a; else c += vec3( 0.62, 0.52, 0.38 ) * uWin; } return c; }
void main() { vec3 P = vec3( uOrigin.x + gl_FragCoord.x * uCell, uY, uOrigin.y + gl_FragCoord.y * uCell );
	// points inside a building move out to the street beside it, or onto its roof
	float h = tall( P.xz, 0.0 ); if ( h > P.y - 0.4 ) { vec2 best = vec2( 0.0 ); bool ok = false; for ( int r = 1; r <= 4 && ! ok; r ++ ) for ( int i = 0; i < 12; i ++ ) { float a = float( i ) * 0.5235988 + float( r ); vec2 o = vec2( cos( a ), sin( a ) ) * float( r ) * 2.3; if ( tall( P.xz + o, 0.0 ) < P.y - 0.4 ) { best = o * ( 1.0 + 0.5 / ( float( r ) * 2.3 ) ); ok = true; break; } } if ( ok ) P.xz += best; else P.y = h + 1.5; }
	vec4 R = vec4( 0.0 ), G = vec4( 0.0 ), B = vec4( 0.0 );
	for ( int i = 0; i < RAYS; i ++ ) { float z = 1.0 - ( 2.0 * float( i ) + 1.0 ) / float( RAYS ), a = float( i ) * 2.3999632, s = sqrt( 1.0 - z * z ); vec3 d = uSpin * vec3( s * cos( a ), z, s * sin( a ) ), c; float end = d.y < - 1e-3 ? P.y / - d.y : 900.0, t0 = 0.0, t = 1.6; bool hit = false;
		for ( int k = 0; k < 20; k ++ ) { float q = min( t, end ); vec3 p = P + d * q; if ( p.y > 445.0 ) break; if ( p.y < tall( p.xz, max( log2( q * 0.12 ), 0.0 ) ) ) { hit = true; t = q; break; } t0 = q; if ( t >= end ) break; t *= 1.33; }
		if ( hit ) { for ( int k = 0; k < 4; k ++ ) { float m = ( t0 + t ) * 0.5; vec3 p = P + d * m; if ( p.y < tall( p.xz, 0.0 ) ) t = m; else t0 = m; } vec3 p = P + d * t0; float e = tall( p.xz + d.xz * 1.5, 0.0 );
			// from above onto a roof, or sideways into a wall. Walls face away from where the distance to them grows
			if ( d.y < 0.0 && p.y > e - 1.0 ) c = glow( vec3( p.x, e, p.z ), vec3( 0.0, 1.0, 0.0 ), false ); else { vec2 g = vec2( field( p.xz + vec2( 1.5, 0.0 ) ).b - field( p.xz - vec2( 1.5, 0.0 ) ).b, field( p.xz + vec2( 0.0, 1.5 ) ).b - field( p.xz - vec2( 0.0, 1.5 ) ).b ); float l = length( g ); vec3 n = l > 1e-3 ? vec3( g.x, 0.0, g.y ) / l : normalize( vec3( - d.x, 0.0, - d.z ) ); if ( dot( n, d ) > 0.0 ) n = normalize( vec3( - d.x, 0.0, - d.z ) ); c = glow( p, n, true ); } }
		else if ( d.y < - 1e-3 && t >= end ) c = glow( vec3( P.xz + d.xz * end, 0.0 ).xzy, vec3( 0.0, 1.0, 0.0 ), false ); else c = sky( d );
		c = min( c, vec3( 12.0 ) ); vec4 m = vec4( 1.0, d ); R += c.r * m; G += c.g * m; B += c.b * m; }
	float k = 1.0 / float( RAYS ); oR = R * k; oG = G * k; oB = B * k; }`;
const PUT = 'uniform sampler2D tNew; uniform vec2 uSize; void main() { gl_FragColor = texture2D( tNew, gl_FragCoord.xy / uSize ); }';
// the sky as a small picture, every pixel a true average, so that no ray happens to hit the sun disc
const SOFT = 'uniform sampler2D tBig; varying vec2 vUv; void main() { vec3 c = vec3( 0.0 ); for ( int j = 0; j < 8; j ++ ) for ( int i = 0; i < 8; i ++ ) c += min( textureLod( tBig, vUv + ( vec2( float( i ), float( j ) ) - 3.5 ) / 8.0 / vec2( 64.0, 32.0 ), 0.0 ).rgb, vec3( 14.0 ) ); gl_FragColor = vec4( c / 64.0, 1.0 ); }';
// building heights (1 m) and average colours (2 m) as pictures seen from above
function maps(world, styles) {
  const W = world.fw, H = world.fh, tall = new Uint16Array(W * H), w = W >> 1, h = H >> 1, paint = new Uint8Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, ox = world.fx - 0.5, oz = world.fz - 0.5, enc = (v) => Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
  const road = [0.07, 0.071, 0.074].map(enc), walk = [0.3, 0.285, 0.26].map(enc), lawn = [0.075, 0.1, 0.034].map(enc), deep = [0.02, 0.035, 0.035].map(enc); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (j * 2) * W + i * 2, c = world.water[o] < 0 && world.low[o] <= 0 ? deep : world.grass[o] > 128 ? lawn : world.curb[o] > 0 ? walk : road, q = (j * w + i) * 4; paint[q] = c[0]; paint[q + 1] = c[1]; paint[q + 2] = c[2]; }
  // fill a shape with holes, row by row
  const fill = (rings, s, nx, nz, put) => { let z0 = 1e9, z1 = -1e9; for (let i = 1; i < rings[0].length; i += 2) { z0 = Math.min(z0, rings[0][i]); z1 = Math.max(z1, rings[0][i]); } const X = []; for (let j = Math.max(0, Math.ceil((z0 - oz) / s - 0.5)); j < nz && (j + 0.5) * s + oz <= z1; j++) { const z = (j + 0.5) * s + oz; X.length = 0; for (const r of rings) for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if (r[i + 1] > z !== r[k + 1] > z) X.push(r[i] + ((z - r[i + 1]) * (r[k] - r[i])) / (r[k + 1] - r[i + 1])); X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - ox) / s - 0.5)); i < nx && (i + 0.5) * s + ox <= X[k + 1]; i++) put(j * nx + i); } };
  for (const p of world.prisms.slice().sort((a, b) => a.y0 - b.y0)) { const y = half(p.y1), base = p.y0 > 3 ? half(p.y0 - 1.5) : -1; fill(p.rings, 1, W, H, (o) => { if (tall[o] < y && tall[o] >= base) tall[o] = y; }); if (p.tag !== 'building' || p.y0 > 3) continue;
    const S = styles.subarray(p.style * 32, p.style * 32 + 32), open = S[4] * S[5], glass = 0.05 + 0.24 * S[15], brick = S[11] < 2.5 ? 0.42 : 1, c = [0, 1, 2].map((q) => enc((S[8 + q] * (1 - S[7]) + S[12 + q] * S[7]) * brick * (1 - open) + glass * open)), shop = S[23] < 0.5 ? 0 : S[23] < 1.5 ? 255 : 170; fill(p.rings, 2, w, h, (o) => { paint[o * 4] = c[0]; paint[o * 4 + 1] = c[1]; paint[o * 4 + 2] = c[2]; paint[o * 4 + 3] = shop; }); }
  const tex = (d, a, b, f, t) => { const x = new THREE.DataTexture(d, a, b, f, t); x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.needsUpdate = true; return x; }; const P = tex(paint, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); P.colorSpace = THREE.SRGBColorSpace; return { tall: tex(tall, W, H, THREE.RedFormat, THREE.HalfFloatType), paint: P };
}
export class Bounce {
  constructor(renderer, U, rays = 32) {
    this.r = renderer; this.U = U; const F = { type: THREE.HalfFloatType, depthBuffer: false }, v = (value) => ({ value }), M = (o) => new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...o });
    this.grid = new THREE.WebGL3DRenderTarget(AREA.w, AREA.d, LAYERS * 3, F); const t = this.grid.texture; t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; U.uGI.value = t; this.fresh = new THREE.WebGLRenderTarget(AREA.w, AREA.d, { ...F, count: 3, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.soft = new THREE.WebGLRenderTarget(64, 32, { ...F, wrapS: THREE.RepeatWrapping });
    this.u = { tTall: v(null), tPaint: v(null), tSky: v(this.soft.texture), tFields: U.uCity, tFar: v(null), tClouds: U.uShade, uTallR: U.uRect, uClouds: U.uShadeK, uCloudsGo: U.uShadeGo, uFarM: v(new THREE.Matrix4()), uSpin: v(new THREE.Matrix3()), uSun: v(new THREE.Vector3(0, 1, 0)), uSunC: v(new THREE.Color(0, 0, 0)), uLampC: U.uLamp, uShop: v(new THREE.Color(0, 0, 0)), uWin: v(0), uY: v(0), uSkyK: v(1), uSkyTurn: v(0), uCell: v(CELL), uOrigin: v(new THREE.Vector2(AREA.x0, AREA.z0)), uGI: v(t), uGIA: U.uGIA, uGIOn: v(1) };
    this.trace = M({ glslVersion: THREE.GLSL3, uniforms: this.u, fragmentShader: TRACE, defines: { RAYS: rays } }); this.put = M({ uniforms: { tNew: v(null), uSize: v(new THREE.Vector2(AREA.w, AREA.d)) }, fragmentShader: PUT, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1 }); this.small = M({ uniforms: { tBig: v(null) }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: SOFT });
    this.quad = new FullScreenQuad(this.trace); this.at = 0; this.round = 0; this.spin = 1; this.e = new THREE.Euler(); this.q = new THREE.Matrix4(); this.on = true;
  }
  build(world, styles) { const m = maps(world, styles); this.u.tTall.value = m.tall; this.u.tPaint.value = m.paint; this.ready = true; }
  _pass(material, target, layer = 0) { this.quad.material = material; this.r.setRenderTarget(target, layer); this.quad.render(this.r); }
  // light: { sky, turn, gain: the sky as a full-sphere picture, far: the city-wide sun light }. hard: forget the old light at once
  light(l, hard = false) { const r = this.r, old = r.getRenderTarget(); this.sources = l; this.small.uniforms.tBig.value = l.sky; this._pass(this.small, this.soft); r.setRenderTarget(old); this.u.uSkyTurn.value = l.turn; if (hard) { this.round = 0; this.at = 0; } else this.round = Math.min(this.round, 3); }
  _sources() { const u = this.u, l = this.sources, f = l.far, g = Math.max(0, Math.min(1, this.U.uGlow.value)), day = this.U.uDay.value; u.uSkyK.value = l.gain(); u.tFar.value = f.shadow.map?.texture ?? null; u.uFarM.value.copy(f.shadow.matrix); u.uSun.value.copy(l.sun()); u.uSunC.value.copy(f.color).multiplyScalar(f.intensity); u.uShop.value.setRGB(0.5, 0.4, 0.28).multiplyScalar((0.12 + 0.48 * g) * 0.62); u.uWin.value = (0.15 + 0.85 * g) * 0.1 * (1 - 0.6 * day); }
  // trace n parts of the grid (there are LAYERS * TILES). Once the light has settled there is nothing left to do
  step(n = 1) {
    if (!this.ready || !this.on || !this.sources || !this.sources.far.shadow.map || this.round >= SETTLED) return; const r = this.r, old = r.getRenderTarget(), auto = r.autoClear, T = this.fresh, G = this.grid; r.autoClear = false; this._sources();
    for (; n > 0; n--) { if (this.at === 0) { const s = () => { this.spin = (this.spin * 16807) % 2147483647; return this.spin / 2147483647; }; this.u.uSpin.value.setFromMatrix4(this.q.makeRotationFromEuler(this.e.set(s() * 6.283, s() * 6.283, s() * 6.283))); } const layer = Math.floor(this.at / TILES), k = this.at % TILES, y0 = Math.floor((AREA.d * k) / TILES), y1 = Math.floor((AREA.d * (k + 1)) / TILES); this.u.uY.value = 5.26 * (Math.exp(0.451 * layer) - 1) + 1.5; T.scissorTest = G.scissorTest = true; T.scissor.set(0, y0, AREA.w, y1 - y0); G.scissor.set(0, y0, AREA.w, y1 - y0); this._pass(this.trace, T); this.put.blendAlpha = 1 / (this.round + 1); for (let c = 0; c < 3; c++) { this.put.uniforms.tNew.value = T.textures[c]; this._pass(this.put, G, layer + LAYERS * c); } if (++this.at >= LAYERS * TILES) { this.at = 0; this.round++; } }
    r.setRenderTarget(old); r.autoClear = auto; this.U.uGIOn.value = this.on ? 1 : 0;
  }
  // everything at once, for the first picture and after a change of scene
  settle(rounds = 3) { this.step(LAYERS * TILES * rounds); }
}
