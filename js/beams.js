// What the lamps of a car do to the road: two pools of light ahead, a red glow behind when it brakes. One flat patch per car, added to the asphalt.
import * as THREE from 'three'; import { U, overlay } from './shade.js';
const MAX = 90, AHEAD = 24, BEHIND = 5, SIDE = 5;
export class Beams {
  constructor() {
    const g = new THREE.PlaneGeometry(2 * SIDE, AHEAD + BEHIND).rotateX(-Math.PI / 2); g.translate(0, 0, (AHEAD - BEHIND) / 2); this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iLamp', this.info);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, uniforms: { uDay: U.uDay, uWet: U.uWet, uFogD: U.uFogD }, vertexShader: 'attribute vec4 iLamp; varying vec4 vL; varying vec3 vP; varying float vD; void main() { vL = iLamp; vP = position; vec4 v = modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); vD = - v.z; gl_Position = projectionMatrix * v; }',
      // iLamp: half the length of the car, how far apart the lamps are, headlights, brake lights
      fragmentShader: `uniform float uDay, uWet, uFogD; varying vec4 vL; varying vec3 vP; varying float vD;
void main() { float z = vP.z - vL.x, w = 0.28 + 0.105 * max( z, 0.0 ), a = ( abs( vP.x ) - vL.y ) / w, b = ( abs( vP.x ) + vL.y ) / w; float pool = ( exp( - a * a ) + exp( - b * b ) ) * smoothstep( 0.1, 3.0, z ) * exp( - max( z - 4.0, 0.0 ) * 0.21 ) * smoothstep( ${AHEAD.toFixed(1)}, ${(AHEAD - 9).toFixed(1)}, vP.z );
	vec2 q = vec2( vP.x * 0.8, min( vP.z + vL.x, 0.0 ) ); float red = exp( - dot( q, q ) * 0.42 ) * step( vP.z, - vL.x + 0.2 ) * smoothstep( - ${BEHIND.toFixed(1)}, - ${BEHIND.toFixed(1)} + 1.5, vP.z ) * smoothstep( ${SIDE.toFixed(1)}, ${(SIDE - 1.5).toFixed(1)}, abs( vP.x ) );
	vec3 c = ( vec3( 1.0, 0.90, 0.74 ) * pool * vL.z * 0.17 + vec3( 1.0, 0.03, 0.015 ) * red * vL.w * 0.16 ) * mix( 1.0, 0.55, uWet ) * pow( 1.0 - uDay, 3.0 ) * exp( - uFogD * vD ) * smoothstep( 170.0, 110.0, vD ); if ( c.r < 0.0008 ) discard; gl_FragColor = vec4( c, 1.0 ); }` });
    this.mesh = new THREE.InstancedMesh(g, overlay(m), MAX); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 24; this.mesh.name = 'headlight pools'; this.n = 0;
  }
  begin() { this.n = 0; }
  add(x, z, yaw, len, side, head, brake) { if (this.n >= MAX) return; const M = this.mesh.instanceMatrix.array, o = this.n * 16, c = Math.cos(yaw), s = Math.sin(yaw); M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = s; M[o + 9] = 0; M[o + 10] = c; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = 0.02; M[o + 14] = z; M[o + 15] = 1; this.info.array.set([len, side, head, brake], this.n * 4); this.n++; }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0 && U.uDay.value < 0.7; this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = true; }
}
