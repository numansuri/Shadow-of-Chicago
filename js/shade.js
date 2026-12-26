// Lighting shared by everything in the city. Extends three.js' standard material with:
//  - two sun shadow maps: a sharp one around the player and one that covers the whole city
//  - street lamp light and sky visibility read from a map of the city
//  - haze that is brighter toward the sun and thins out with height
import * as THREE from 'three'; import { MIRROR, MIRROR_GLSL } from './mirror.js'; import { BOUNCE, BOUNCE_GLSL } from './bounce.js';
export const U = { uCity: { value: null }, uRect: { value: new THREE.Vector4() }, uLamp: { value: new THREE.Color(0, 0, 0) }, uFogA: { value: new THREE.Color('#8899aa') }, uFogB: { value: new THREE.Color('#ffcc99') }, uSunW: { value: new THREE.Vector3(0, 1, 0) }, uFogD: { value: 0.0004 }, uGlow: { value: 0 }, uDay: { value: 1 }, uWet: { value: 0 }, uTime: { value: 0 }, uEnvLo: { value: null }, uEnvHi: { value: null }, uBounce: { value: new THREE.Color(0, 0, 0) },
  // weather: snow lying on things, cloud shadows (map, slope of the light, how far the clouds have moved since), lightning
  uSnow: { value: 0 }, uGrain: { value: null }, uShade: { value: null }, uShadeK: { value: new THREE.Vector4() }, uShadeGo: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uFogH: { value: 260 }, uWind: { value: 1 },
  // the sharp sun shadows: depth picture, and metres per pixel of it, depth range in metres, 1 / size
  uSunD: { value: null }, uSunN: { value: new THREE.Vector3(0.06, 1400, 1 / 2048) }, ...MIRROR, ...BOUNCE };
// The sun is a disc half a degree wide, so the edge of a shadow gets wider with the distance to whatever casts it: first look how far away
// that is (close by first, so that thin things are not missed), then average over a spot of the right size. packed: distances of the blockers, uSunD: the same picture compared by the graphics chip
const SUN_GLSL = `uniform highp sampler2DShadow uSunD; uniform vec3 uSunN;
float sunShade( sampler2D packed, vec3 c ) {
	if ( min( c.x, c.y ) < 0.0 || max( max( c.x, c.y ), c.z ) > 1.0 ) return 1.0; const mat2 TURN = mat2( - 0.737369, - 0.675490, 0.675490, - 0.737369 );
	float t = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), wide = 0.85 / uSunN.x, sum = 0.0, n = 0.0; vec2 o = vec2( cos( t ), sin( t ) );
	for ( int i = 0; i < 9; i ++ ) { float q = float( i ) / 8.0, d = unpackRGBAToDepth( textureLod( packed, c.xy + o * q * q * wide * uSunN.z, 0.0 ) ); if ( d < c.z ) { sum += d; n += 1.0; } o = TURN * o; }
	if ( n < 0.5 ) return 1.0; if ( n > 8.5 && ( c.z - sum / n ) * uSunN.y < 40.0 ) return 0.0;
	float r = clamp( ( c.z - sum / n ) * uSunN.y * 0.0085 / uSunN.x, 1.0, wide ) * uSunN.z, lit = 0.0;
	for ( int i = 0; i < 14; i ++ ) { lit += textureGrad( uSunD, vec3( c.xy + o * sqrt( ( float( i ) + 0.5 ) / 14.0 ) * r, c.z ), vec2( 0.0 ), vec2( 0.0 ) ); o = TURN * o; }
	return lit / 14.0; }\n`;
const C = THREE.ShaderChunk; let done = false;
export function install() {
  if (done) return; done = true;
  C.fog_pars_fragment = `#ifdef USE_CITY_LIGHT
uniform sampler2D uCity, uEnvLo, uEnvHi; uniform vec3 uBounce; uniform vec4 uRect; uniform vec3 uLamp, uFogA, uFogB, uSunW; uniform float uFogD, uFogH, uGlow, uDay, uWet, uTime, uSnow, uFlash; uniform sampler2D uShade, uGrain; uniform vec4 uShadeK; uniform vec2 uShadeGo;
vec3 cityPos( vec3 v ) { return cameraPosition + transpose( mat3( viewMatrix ) ) * v; }
float cloudSun( vec3 p ) { return uShadeK.z > 0.0 ? mix( 1.0, texture2D( uShade, ( p.xz * 0.001 - uShadeK.xy * p.y - uShadeGo ) / 9.0 + 0.5 ).r, uShadeK.z ) : 1.0; }
vec4 cityMap( vec2 p ) { vec2 q = ( p - uRect.xy ) * uRect.zw, e = smoothstep( vec2( 0.0 ), vec2( 0.03 ), min( q, 1.0 - q ) ); return mix( vec4( 0.0, 1.0, 1.0, 0.0 ), texture2D( uCity, q ), e.x * e.y ); }
${BOUNCE_GLSL}
// CITY_MIRROR: how strongly a flat surface shows real reflections (mirror.js), 0 to 1. CITY_CALM: how much of the bumps they ignore
#endif
` + C.fog_pars_fragment;
  C.fog_fragment = `float cityHaze = 0.0;
#ifdef USE_FOG
#ifdef USE_CITY_LIGHT
{ vec3 fp = cityPos( - vViewPosition ), fd = fp - cameraPosition; float fl = length( fd ); fd /= max( fl, 1e-3 ); float a = clamp( cameraPosition.y / uFogH, -0.1, 4.0 ), b = clamp( fp.y / uFogH, -0.1, 4.0 ), k = b - a; float od = uFogD * fl * ( abs( k ) > 1e-3 ? ( exp( - a ) - exp( - b ) ) / k : exp( - a ) ); { float far = smoothstep( 3200.0, 7900.0, fl ); od += far * far * 5.5; }
vec3 fc = mix( uFogA, uFogB, pow( max( dot( fd, uSunW ), 0.0 ), 5.0 ) ); cityHaze = 1.0 - exp( - od ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fc, cityHaze ); }
#else
float fogFactor = 1.0 - exp( - fogDensity * vFogDepth ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
#endif
// one overflowing pixel would flood the whole picture through the bloom
gl_FragColor.rgb = gl_FragColor.r + gl_FragColor.g + gl_FragColor.b >= 0.0 ? clamp( gl_FragColor.rgb, 0.0, 24.0 ) : vec3( 0.0 );
// how much of this colour is sky light: the only part that soft corner shadows may darken (corners.js)
#ifdef OPAQUE
#if defined( STANDARD ) && defined( USE_CITY_LIGHT )
gl_FragColor.a = clamp( dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular * material.roughness, vec3( 0.3, 0.59, 0.11 ) ) * ( 1.0 - cityHaze ) / max( dot( gl_FragColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 1e-5 ), 0.0, 1.0 );
#else
gl_FragColor.a = 0.0;
#endif
#endif`;
  const a = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'); if (a < 0 || b < 0) throw new Error('unexpected three.js version');
  C.shadowmap_pars_fragment += `\n#if defined( USE_SHADOWMAP ) && defined( USE_CITY_LIGHT ) && NUM_DIR_LIGHT_SHADOWS > 1\n${SUN_GLSL}#endif\n`;
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow dls;
	#endif
	directionalLight = directionalLights[ 0 ]; getDirectionalLightInfo( directionalLight, directLight );
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
	if ( directLight.visible && receiveShadow ) {
		vec2 e2 = abs( vDirectionalShadowCoord[ 0 ].xy * 2.0 - 1.0 ); float wf = smoothstep( 0.8, 0.97, max( e2.x, e2.y ) ), s0 = 1.0, s1 = 1.0;
		if ( wf < 1.0 ) { dls = directionalLightShadows[ 0 ];
		#ifdef CITY_LEAVES
		s0 = textureGrad( uSunD, vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w + vec3( 0.0, 0.0, dls.shadowBias ), vec2( 0.0 ), vec2( 0.0 ) );
		#elif defined( USE_CITY_LIGHT )
		s0 = sunShade( directionalShadowMap[ 0 ], vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w + vec3( 0.0, 0.0, dls.shadowBias ) );
		#else
		s0 = getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] );
		#endif
		}
		if ( wf > 0.0 ) { dls = directionalLightShadows[ 1 ]; s1 = getShadow( directionalShadowMap[ 1 ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 1 ] ); }
		directLight.color *= mix( s0, s1, wf );
	}
	#elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	dls = directionalLightShadows[ 0 ]; directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.0;
	#endif
	#ifdef USE_CITY_LIGHT
	directLight.color *= cloudSun( cityPos( geometryPosition ) );
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + C.lights_fragment_begin.slice(b);
  // snow settles on whatever faces up. CITY_SNOW: how much a surface keeps (cars shake it off, streets are cleared)
  C.lights_physical_fragment += `
#if defined( USE_CITY_LIGHT ) && ! defined( NO_SNOW )
if ( uSnow > 0.002 ) { vec3 sp = cityPos( - vViewPosition ), sn = transpose( mat3( viewMatrix ) ) * normal; vec4 sg = texture2D( uGrain, sp.xz * 0.11 ); float sk = sg.g * 0.6 + clamp( texture2D( uGrain, sp.zx * 0.47 + 0.37 ).g * 2.2 - 0.6, 0.0, 1.0 ) * 0.4, lie = smoothstep( 0.40, 0.76, sn.y + ( sk - 0.5 ) * 0.3 );
#ifdef CITY_SNOW
float keep = clamp( CITY_SNOW, 0.0, 1.0 );
#else
float keep = 1.0;
#endif
lie *= smoothstep( 0.0, 0.28, uSnow * 1.5 * keep - sk * ( 1.0 - uSnow * keep * 0.8 ) ) * smoothstep( 0.0, 0.25, keep );
material.diffuseColor = mix( material.diffuseColor, vec3( 0.80, 0.83, 0.88 ) * ( 0.90 + 0.14 * sg.r ), lie ); material.roughness = mix( material.roughness, 0.8, lie ); material.specularColor = mix( material.specularColor, vec3( 0.03 ), lie ); totalEmissiveRadiance *= 1.0 - lie; normal = normalize( mix( normal, ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz, lie * 0.55 ) ); }
#endif`;
  C.lights_fragment_maps = '#ifndef USE_CITY_LIGHT\n' + C.lights_fragment_maps + '\n#endif\n' + `
#if defined( USE_CITY_LIGHT ) && defined( RE_IndirectDiffuse )
{ vec3 cw = cityPos( geometryPosition ); vec3 cn = transpose( mat3( viewMatrix ) ) * geometryNormal; vec4 cm = cityMap( cw.xz + cn.xz * 2.2 ); float up = max( cw.y, 0.0 );
float sv = 1.0 - ( 1.0 - cm.g ) * exp( - up / 48.0 ) * 0.92; if ( cw.y < -1.0 ) sv *= 0.8;
float contact = cw.y < 2.5 ? mix( 0.62, 1.0, smoothstep( 0.0, 3.4, cm.b * 12.75 + abs( cw.y - 0.15 ) * 1.3 ) ) : 1.0;
// soft light: from the grid downtown (bounce.js), further out the plain sky and a rough guess of what bounces
float ig = inGrid( cw ); vec3 soft = vec3( 0.0 ); if ( ig > 0.0 ) soft = bounced( cw, cn ) * ig;
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
if ( ig < 1.0 ) soft += ( PI * textureCubeUV( uEnvHi, cn, 1.0 ).rgb * sv + uBounce * ( 1.0 - sv ) * ( 0.7 + 0.3 * ( 1.0 - abs( cn.y ) ) ) ) * ( 1.0 - ig );
#endif
soft += vec3( 0.75, 0.85, 1.2 ) * uFlash * sv * 3.0;
#ifdef CITY_AO
soft *= CITY_AO;
#endif
iblIrradiance = soft * contact;
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectSpecular ) && ! defined( CITY_LEAVES )
{ vec3 rv = reflect( - geometryViewDir, geometryNormal ); rv = normalize( mix( rv, geometryNormal, material.roughness * material.roughness ) ); rv = inverseTransformDirection( rv, viewMatrix ); if ( cn.y > 0.6 ) rv.y = abs( rv.y ); float ew = clamp( smoothstep( 14.0, 130.0, up ) + smoothstep( 0.62, 0.95, cm.g ) * 0.85, 0.0, 1.0 ); vec3 er = vec3( 0.0 ); if ( ew < 1.0 ) er += textureCubeUV( uEnvLo, rv, material.roughness ).rgb * ( 1.0 - ew ); if ( ew > 0.0 ) er += textureCubeUV( uEnvHi, rv, material.roughness ).rgb * ew; radiance = er * mix( 0.55, 1.0, contact );
#ifdef CITY_MIRROR
if ( uMirOn > 0.5 && CITY_MIRROR > 0.01 ) { vec4 mir = mirrored( cw, normalize( mix( cn, vec3( 0.0, 1.0, 0.0 ), CITY_CALM ) ), material.roughness ); radiance = mix( radiance, mir.rgb, mir.a * CITY_MIRROR ); }
#endif
#ifdef CITY_AO
radiance *= mix( CITY_AO, 1.0, 0.4 );
#endif
}
#endif
float lh = up < 6.4 ? 1.0 : exp( - ( up - 6.4 ) * 0.45 ); irradiance += uLamp * cm.r * 1.5 * lh * ( 0.62 + 0.38 * cn.y ) * mix( 0.45, 1.0, smoothstep( 6.6, 2.0, up ) ); }
#endif`;
}
// Give a standard material the shared city lighting. extra(shader) may add more code; key names the variant.
export function enhance(m, extra = null, key = '') {
  if (!m || m.userData.city) return m; m.userData.city = true; m.defines = { ...(m.defines || {}), USE_CITY_LIGHT: '', ...(m.userData.noSnow ? { NO_SNOW: '' } : {}) }; const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { Object.assign(s.uniforms, U); prev?.call(m, s, r); extra?.(s, r); if (s.fragmentShader.includes('#define CITY_MIRROR')) s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + MIRROR_GLSL); }; m.customProgramCacheKey = () => 'city' + key; return m;
}
export const enhanceAll = (root, dry = false) => root.traverse((o) => { if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.isMeshStandardMaterial) enhance(dry ? noSnow(m) : m); });
// see-through things must not overwrite the stored share of sky light behind them; those with their own light thin it out
export const overlay = (m, own = false) => Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: m.blending === THREE.AdditiveBlending ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: own ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor });
// for people, water and glass
export const noSnow = (m) => { m.userData.noSnow = true; return m; };
// one texture holding lamp light, open sky, distance to walls and grass for the whole city
export function cityTexture(world) { const n = world.fw * world.fh, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = world.lamp[i]; d[i * 4 + 1] = world.sky[i]; d[i * 4 + 2] = world.wall[i]; d[i * 4 + 3] = world.grass[i]; } const t = new THREE.DataTexture(d, world.fw, world.fh); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uCity.value = t; U.uRect.value.set(world.fx - 0.5, world.fz - 0.5, 1 / world.fw, 1 / world.fh); return t; }
export function coverTexture(world) { const n = world.fw * world.fh, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = world.grass[i]; d[i * 4 + 1] = world.plaza[i]; d[i * 4 + 2] = world.alley[i]; d[i * 4 + 3] = Math.max(0, Math.min(255, world.curb[i] + 128)); } const t = new THREE.DataTexture(d, world.fw, world.fh); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
