import * as THREE from 'three';
import { overlay } from './shade.js';

// Smooth easing utilities for authentic Anticipation -> Explosive Snap -> Zanshin Follow-Through
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutQuart = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};
// Fast whip curve: holds slightly at start, explodes through mid-arc, settles cleanly at end
const whipEase = (t) => {
  const x = clamp01(t);
  return x < 0.35
    ? 0.14 * Math.pow(x / 0.35, 2.2)
    : 0.14 + 0.86 * (1 - Math.pow(1 - (x - 0.35) / 0.65, 3.4));
};

// Sculpted curved Japanese Uchigatana (slight authentic sori curve, golden tsuba, diamond-wrapped crimson tsuka)
// Shape of the blade at u (0 = guard, 1 = tip): the cutting edge faces +Z, the spine bends back a little
const BLADE = { len: 1.04, segs: 16 };
function bladeAt(u) {
  const curveZ = -0.045 * u * u;
  const width = u < 0.88 ? THREE.MathUtils.lerp(0.044, 0.034, u / 0.88) : THREE.MathUtils.lerp(0.034, 0.002, (u - 0.88) / 0.12);
  return { y: 0.12 + u * BLADE.len, curveZ, width, halfThick: THREE.MathUtils.lerp(0.007, 0.0024, u), spineZ: curveZ - width * 0.45, edgeZ: curveZ + width * 0.55 };
}
// a glow that hugs the whole blade
export function bladeGlow(rim = 0.004) {
  const pos = [], idx = [];
  for (let i = 0; i <= BLADE.segs; i++) {
    const b = bladeAt(i / BLADE.segs), y = b.y + (i === BLADE.segs ? rim * 2 : 0);
    pos.push(0, y, b.spineZ - rim, -b.halfThick - rim * 0.5, y, b.curveZ, 0, y, b.edgeZ + rim, b.halfThick + rim * 0.5, y, b.curveZ);
    if (i < BLADE.segs) for (let k = 0; k < 4; k++) { const p = i * 4 + k, q = i * 4 + ((k + 1) % 4); idx.push(p, q, q + 4, p, q + 4, p + 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function buildCurvedKatana() {
  const group = new THREE.Group();

  const tsukaMat = new THREE.MeshStandardMaterial({
    color: '#8e1520', roughness: 0.74, metalness: 0.12
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: '#181b22', roughness: 0.85, metalness: 0.1
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e6b850', roughness: 0.24, metalness: 0.92, envMapIntensity: 1.4
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#e8f0fa', roughness: 0.10, metalness: 0.98, envMapIntensity: 2.2
  });
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#dfe6ee', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

  // Tsuka (handle): R_Hand grips around y = 0.0, L_Hand grips lower hilt around y = -0.15
  const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.0155, 0.29, 10), tsukaMat);
  tsuka.position.y = -0.065;
  group.add(tsuka);

  // Subtle dark cord rings along hilt for close-up detail
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0165, 0.0032, 6, 10), wrapMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.17 + i * 0.052;
    group.add(ring);
  }

  // Kashira pommel cap
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.018, 0.022, 10), goldMat);
  pommel.position.y = -0.215;
  group.add(pommel);

  // Tsuba ornate oval guard & Habaki brass collar
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 16), goldMat);
  tsuba.scale.set(0.84, 1, 1.12);
  tsuba.position.y = 0.085;
  group.add(tsuba);

  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.042), goldMat);
  habaki.position.set(0, 0.108, 0.002);
  group.add(habaki);

  // Curved katana blade built from smoothly curving segments (cutting edge faces +Z!)
  const segs = BLADE.segs;
  const bladePos = [];
  const bladeIdx = [];
  const edgePos = [];
  const edgeIdx = [];

  for (let i = 0; i <= segs; i++) {
    // 4 cross-section points: spine(-Z), left(-X), right(+X), razor edge(+Z)
    const { y, curveZ, width, halfThick, spineZ, edgeZ } = bladeAt(i / segs);
    bladePos.push(
      0, y, spineZ,
      -halfThick, y, curveZ,
      halfThick, y, curveZ,
      0, y, edgeZ
    );

    // Razor-bright hamon edge strip, lying on both bevels
    const back = Math.min(0.008, width * 0.3), side = halfThick * (back / (width * 0.55)) + 0.0003;
    edgePos.push(-side, y, edgeZ - back, 0, y, edgeZ + 0.0006, side, y, edgeZ - back);

    if (i < segs) {
      const a = i * 4;
      const b = a + 4;
      // Left bevel & right bevel (spine -> side -> edge)
      bladeIdx.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
      bladeIdx.push(a + 1, a + 3, b + 3, a + 1, b + 3, b + 1);
      bladeIdx.push(a + 0, b + 2, a + 2, a + 0, b + 0, b + 2);
      bladeIdx.push(a + 2, b + 3, a + 3, a + 2, b + 2, b + 3);

      const e0 = i * 3;
      for (const e of [e0, e0 + 1]) edgeIdx.push(e, e + 1, e + 4, e, e + 4, e + 3);
    }
  }

  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
  bladeGeo.setIndex(bladeIdx);
  bladeGeo.computeVertexNormals();
  const bladeMesh = new THREE.Mesh(bladeGeo, steelMat);
  bladeMesh.castShadow = true;
  group.add(bladeMesh);

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
  edgeGeo.setIndex(edgeIdx);
  const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
  group.add(edgeMesh);

  // Trail anchor nodes cleanly positioned at habaki base and kissaki blade tip
  const hiltAnchor = new THREE.Object3D();
  hiltAnchor.position.set(0, 0.22, 0.01);
  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0, 0.12 + BLADE.len, -0.036);
  group.add(hiltAnchor, tipAnchor);

  return { group, hiltAnchor, tipAnchor };
}

// AAA Catmull-Rom Spline + Custom GLSL Shader Weapon Trail (Ghost of Tsushima / Sekiro style)
export class CatmullRomWeaponTrail {
  constructor(scene, maxRawSamples = 18, splineSegments = 36) {
    this.maxRawSamples = maxRawSamples;
    this.splineSegments = splineSegments;
    this.samples = [];
    this.lastTip = null;
    this.lastHilt = null;

    const vertCount = (splineSegments + 1) * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.uvs = new Float32Array(vertCount * 2);
    const indices = [];

    for (let i = 0; i <= splineSegments; i++) {
      const v = i / splineSegments; // 0 = oldest tail, 1 = leading blade
      this.uvs[i * 4 + 0] = 0;
      this.uvs[i * 4 + 1] = v;
      this.uvs[i * 4 + 2] = 1;
      this.uvs[i * 4 + 3] = v;
      if (i < splineSegments) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geometry.setIndex(indices);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uCoreColor: { value: new THREE.Color('#ffffff') },
        uGlowColor: { value: new THREE.Color('#ffb85c') },
        uOpacity: { value: 0.95 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform vec3 uCoreColor;
        uniform vec3 uGlowColor;
        uniform float uOpacity;

        void main() {
          // vUv.y: 0 (tail) -> 1 (leading blade edge)
          // vUv.x: 0 (hilt) -> 1 (blade tip)
          float tailFade = pow(clamp(vUv.y, 0.0, 1.0), 1.65);
          float headSoft = smoothstep(1.0, 0.92, vUv.y);
          float along = tailFade * (0.35 + 0.65 * headSoft);

          // Razor-sharp white-hot steel rim near blade tip + luminous wash fading softly toward hilt
          float bladeGrad = smoothstep(0.04, 0.98, vUv.x);
          float razorRim = pow(smoothstep(0.62, 1.0, vUv.x), 2.2);
          float streak = 0.85 + 0.15 * sin(vUv.x * 26.0 - vUv.y * 8.0);

          vec3 col = mix(uGlowColor, uCoreColor, clamp(razorRim * 0.9 + 0.15 * tailFade, 0.0, 1.0));
          float alpha = along * (bladeGrad * 0.62 + razorRim * 0.58) * streak * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * (1.15 + razorRim * 0.85), alpha);
        }
      `,
      side: THREE.DoubleSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    overlay(this.material);

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  clear() {
    this.samples.length = 0;
    this.lastTip = null;
    this.lastHilt = null;
    this.mesh.visible = false;
  }

  setStyle(comboStep) {
    // Strike 0: Silver-Steel | Strike 1: Golden Amber | Strike 2: Crimson Spin | Strike 3: Blazing Vermilion Finisher | 4: Cyan Aerial
    const styles = [
      { core: '#ffffff', glow: '#a8d8ff' },
      { core: '#fff9e6', glow: '#ffaa44' },
      { core: '#ffe8e0', glow: '#ff2e38' },
      { core: '#fff4d2', glow: '#ff4218' },
      { core: '#f0ffff', glow: '#58d4ff' }
    ];
    const s = styles[comboStep % styles.length];
    this.material.uniforms.uCoreColor.value.set(s.core);
    this.material.uniforms.uGlowColor.value.set(s.glow);
  }

  update(hiltWorld, tipWorld, emitting, comboStep = 0, carryDelta = null) {
    this.setStyle(comboStep);

    // Carry 68% of the ninja's forward lunge velocity into existing samples (Ghost of Tsushima / DMC trick!):
    // prevents forward lunges from stretching a curved slash arc into a straight line!
    if (carryDelta && this.samples.length > 0) {
      const dx = carryDelta.x * 0.68;
      const dy = carryDelta.y * 0.68;
      const dz = carryDelta.z * 0.68;
      for (let i = 0; i < this.samples.length; i++) {
        this.samples[i].h.x += dx;
        this.samples[i].h.y += dy;
        this.samples[i].h.z += dz;
        this.samples[i].t.x += dx;
        this.samples[i].t.y += dy;
        this.samples[i].t.z += dz;
      }
      if (this.lastHilt) this.lastHilt.x += dx, this.lastHilt.y += dy, this.lastHilt.z += dz;
      if (this.lastTip) this.lastTip.x += dx, this.lastTip.y += dy, this.lastTip.z += dz;
    }

    if (emitting) {
      const moved = !this.lastTip || this.lastTip.distanceToSquared(tipWorld) > 0.0009;
      if (moved) {
        // Sub-step midpoint if blade swept rapidly between frames (eliminates polygon facet corners!)
        if (this.lastTip && this.lastTip.distanceTo(tipWorld) > 0.20) {
          const midH = this.lastHilt.clone().lerp(hiltWorld, 0.5);
          const midT = this.lastTip.clone().lerp(tipWorld, 0.5);
          // Push midpoint slightly outward along blade direction to preserve curved circular arc
          const bDir = midT.clone().sub(midH).normalize();
          midT.addScaledVector(bDir, 0.06);
          this.samples.push({ h: midH, t: midT });
        }
        this.samples.push({ h: hiltWorld.clone(), t: tipWorld.clone() });
        this.lastHilt = hiltWorld.clone();
        this.lastTip = tipWorld.clone();
        while (this.samples.length > this.maxRawSamples) this.samples.shift();
      }
    } else {
      this.lastTip = null;
      this.lastHilt = null;
      if (this.samples.length > 0) this.samples.shift();
      if (this.samples.length > 0) this.samples.shift();
    }

    if (this.samples.length < 3) {
      this.mesh.visible = false;
      return;
    }

    this.mesh.visible = true;
    const hiltPts = this.samples.map((s) => s.h);
    const tipPts = this.samples.map((s) => s.t);
    const hiltCurve = new THREE.CatmullRomCurve3(hiltPts, false, 'centripetal', 0.5);
    const tipCurve = new THREE.CatmullRomCurve3(tipPts, false, 'centripetal', 0.5);

    const posAttr = this.geometry.attributes.position;
    const pH = new THREE.Vector3();
    const pT = new THREE.Vector3();
    for (let i = 0; i <= this.splineSegments; i++) {
      const u = i / this.splineSegments;
      hiltCurve.getPoint(u, pH);
      tipCurve.getPoint(u, pT);
      // Taper slightly at the oldest tail so it fades to a razor needle tip
      const taper = smoothstep(0.0, 0.22, u);
      pH.lerp(pT, (1 - taper) * 0.55);

      const idx = i * 2;
      posAttr.setXYZ(idx, pH.x, pH.y, pH.z);
      posAttr.setXYZ(idx + 1, pT.x, pT.y, pT.z);
    }
    posAttr.needsUpdate = true;
  }
}

// Evaluate a 3-keyframe curved arc (windup -> mid-cut apex -> follow-through) with smooth Bezier curvature
function sampleArcVec3(out, p0, p1, p2, t) {
  const u = clamp01(t);
  const inv = 1 - u;
  out.set(
    inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
    inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
    inv * inv * p0.z + 2 * inv * u * p1.z + u * u * p2.z
  );
  return out;
}

// Move specs in Character-Chest Space:
// +X = Ninja Left | -X = Ninja Right | +Y = Up (0 = shoulder height) | +Z = Forward
// Every cut sweeps a broad camera-readable crescent arc (22-30 deg tilt, NOT edge-on to camera!)
const COMBO_MOVES = [
  // 0: KESAGIRI I — Wide Sweeping Right-to-Left Diagonal Crescent Cut (two-handed!)
  {
    name: 'KESAGIRI I',
    duration: 0.44,
    cancelAt: 0.54,
    hitAt: 0.40,
    trailStart: 0.20,
    trailEnd: 0.66,
    lunge: 7.4,
    twoHanded: true,
    spin: false,
    hopHeight: 0.0,
    pose(p, out) {
      if (p < 0.22) {
        // Anticipation: coil hips & shoulders deep right, chamber katana wide-high-right
        const w = easeOutCubic(p / 0.22);
        out.torsoYaw = THREE.MathUtils.lerp(-0.18, -0.78, w);
        out.torsoPitch = THREE.MathUtils.lerp(0.06, -0.06, w);
        out.torsoRoll = THREE.MathUtils.lerp(0, -0.14, w);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(-0.14, -0.44, w),
          THREE.MathUtils.lerp(-0.14, 0.14, w),
          THREE.MathUtils.lerp(0.42, 0.14, w)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(0.32, -0.94, w),
          THREE.MathUtils.lerp(0.56, 0.32, w),
          THREE.MathUtils.lerp(0.76, -0.10, w)
        ).normalize();
        out.edgeDir.set(0.35, -0.30, 0.89).normalize();
      } else if (p < 0.66) {
        // Active Cut: explosive 170-deg horizontal-diagonal crescent sweeping wide right -> front -> low-left!
        const u = whipEase((p - 0.22) / 0.44);
        out.torsoYaw = THREE.MathUtils.lerp(-0.78, 0.78, u);
        out.torsoPitch = THREE.MathUtils.lerp(-0.06, 0.20, u);
        out.torsoRoll = THREE.MathUtils.lerp(-0.14, 0.16, u);
        out.hipDrop = 0;
        // Sweep hand cleanly around a broad forward semicircle tilted ~22 deg down-left
        const ang = THREE.MathUtils.lerp(-Math.PI * 0.56, Math.PI * 0.56, u);
        const yHand = THREE.MathUtils.lerp(0.14, -0.34, u);
        out.rHand.set(Math.sin(ang) * 0.44, yHand, 0.12 + Math.cos(ang) * 0.44);
        // Blade points radially outward along the sweeping crescent (always wide & curved to the camera!)
        const bAng = THREE.MathUtils.lerp(-Math.PI * 0.62, Math.PI * 0.62, u);
        const bY = THREE.MathUtils.lerp(0.32, -0.36, u);
        out.bladeDir.set(Math.sin(bAng), bY, Math.cos(bAng)).normalize();
        // Cutting edge leads tangent to the sweeping arc!
        out.edgeDir.set(Math.cos(bAng), -0.32, -Math.sin(bAng)).normalize();
      } else {
        // Zanshin follow-through: crisp settle at low-left guard
        const r = smoothstep(0.66, 1.0, p);
        out.torsoYaw = THREE.MathUtils.lerp(0.78, 0.48, r);
        out.torsoPitch = THREE.MathUtils.lerp(0.20, 0.10, r);
        out.torsoRoll = THREE.MathUtils.lerp(0.16, 0.06, r);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(0.43, 0.30, r),
          THREE.MathUtils.lerp(-0.34, -0.26, r),
          THREE.MathUtils.lerp(0.04, 0.26, r)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(0.92, 0.66, r),
          THREE.MathUtils.lerp(-0.34, -0.20, r),
          THREE.MathUtils.lerp(-0.18, 0.72, r)
        ).normalize();
        out.edgeDir.set(0.50, -0.40, 0.76).normalize();
      }
    }
  },

  // 1: GYAKU-KESAGIRI II — Wide Sweeping Left-to-Right Rising Diagonal Crescent Cut!
  {
    name: 'GYAKU-KESAGIRI II',
    duration: 0.42,
    cancelAt: 0.54,
    hitAt: 0.38,
    trailStart: 0.20,
    trailEnd: 0.66,
    lunge: 8.2,
    twoHanded: true,
    spin: false,
    hopHeight: 0.0,
    pose(p, out) {
      if (p < 0.20) {
        // Coil deep left-low, chamber blade wide-left ready to whip back right-up
        const w = easeOutCubic(p / 0.20);
        out.torsoYaw = THREE.MathUtils.lerp(0.48, 0.80, w);
        out.torsoPitch = THREE.MathUtils.lerp(0.10, 0.22, w);
        out.torsoRoll = THREE.MathUtils.lerp(0.06, 0.16, w);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(0.30, 0.44, w),
          THREE.MathUtils.lerp(-0.26, -0.34, w),
          THREE.MathUtils.lerp(0.26, 0.06, w)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(0.66, 0.94, w),
          THREE.MathUtils.lerp(-0.20, -0.34, w),
          THREE.MathUtils.lerp(0.72, -0.14, w)
        ).normalize();
        out.edgeDir.set(-0.35, 0.32, 0.88).normalize();
      } else if (p < 0.66) {
        // Explosive 170-deg reverse rising crescent sweeping wide left-low -> front -> high-right!
        const u = whipEase((p - 0.20) / 0.46);
        out.torsoYaw = THREE.MathUtils.lerp(0.80, -0.78, u);
        out.torsoPitch = THREE.MathUtils.lerp(0.22, -0.08, u);
        out.torsoRoll = THREE.MathUtils.lerp(0.16, -0.16, u);
        out.hipDrop = 0;
        const ang = THREE.MathUtils.lerp(Math.PI * 0.56, -Math.PI * 0.56, u);
        const yHand = THREE.MathUtils.lerp(-0.34, 0.18, u);
        out.rHand.set(Math.sin(ang) * 0.44, yHand, 0.12 + Math.cos(ang) * 0.44);
        const bAng = THREE.MathUtils.lerp(Math.PI * 0.62, -Math.PI * 0.62, u);
        const bY = THREE.MathUtils.lerp(-0.34, 0.38, u);
        out.bladeDir.set(Math.sin(bAng), bY, Math.cos(bAng)).normalize();
        out.edgeDir.set(-Math.cos(bAng), 0.34, Math.sin(bAng)).normalize();
      } else {
        const r = smoothstep(0.66, 1.0, p);
        out.torsoYaw = THREE.MathUtils.lerp(-0.78, -0.44, r);
        out.torsoPitch = THREE.MathUtils.lerp(-0.08, 0.02, r);
        out.torsoRoll = THREE.MathUtils.lerp(-0.16, -0.06, r);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(-0.43, -0.28, r),
          THREE.MathUtils.lerp(0.18, 0.08, r),
          THREE.MathUtils.lerp(0.04, 0.28, r)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(-0.90, -0.58, r),
          THREE.MathUtils.lerp(0.38, 0.32, r),
          THREE.MathUtils.lerp(-0.18, 0.74, r)
        ).normalize();
        out.edgeDir.set(-0.50, 0.42, 0.76).normalize();
      }
    }
  },

  // 2: SENPU-GIRI III — Full 360° Spinning Horizontal Shinobi Slash (one-handed wide extension!)
  {
    name: 'SENPU-GIRI III',
    duration: 0.54,
    cancelAt: 0.62,
    hitAt: 0.44,
    trailStart: 0.16,
    trailEnd: 0.74,
    lunge: 9.8,
    twoHanded: false,
    spin: true,
    hopHeight: 0.08,
    pose(p, out) {
      if (p < 0.16) {
        const w = easeOutCubic(p / 0.16);
        out.bodySpinY = -0.36 * w;
        out.torsoYaw = -0.38 * w;
        out.torsoPitch = 0.14 * w;
        out.torsoRoll = -0.10 * w;
        out.hipDrop = 0;
        out.rHand.set(-0.36, -0.16, 0.20);
        out.bladeDir.set(-0.90, -0.04, -0.44).normalize();
        out.edgeDir.set(0.44, 0.06, -0.90).normalize();
      } else if (p < 0.74) {
        const u = easeInOutQuart((p - 0.16) / 0.58);
        out.bodySpinY = THREE.MathUtils.lerp(-0.36, Math.PI * 2 + 0.14, u);
        out.torsoYaw = THREE.MathUtils.lerp(-0.38, 0.45, u);
        out.torsoPitch = 0.18;
        out.torsoRoll = 0.12 * Math.sin(u * Math.PI);
        out.hipDrop = 0.08 * Math.sin(u * Math.PI);
        out.rHand.set(
          THREE.MathUtils.lerp(-0.38, -0.22, u),
          -0.16,
          THREE.MathUtils.lerp(0.24, 0.48, Math.sin(u * Math.PI))
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(-0.90, -0.38, u),
          -0.04,
          THREE.MathUtils.lerp(0.44, 0.92, u)
        ).normalize();
        out.edgeDir.set(0.92, 0.0, 0.38).normalize();
      } else {
        const r = smoothstep(0.74, 1.0, p);
        out.bodySpinY = THREE.MathUtils.lerp(Math.PI * 2 + 0.14, Math.PI * 2, r);
        out.torsoYaw = THREE.MathUtils.lerp(0.45, 0.14, r);
        out.torsoPitch = THREE.MathUtils.lerp(0.18, 0.06, r);
        out.torsoRoll = THREE.MathUtils.lerp(0.06, 0, r);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(-0.22, -0.14, r),
          -0.18,
          THREE.MathUtils.lerp(0.44, 0.40, r)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(-0.38, 0.32, r),
          THREE.MathUtils.lerp(-0.04, 0.46, r),
          THREE.MathUtils.lerp(0.92, 0.82, r)
        ).normalize();
        out.edgeDir.set(0.3, -0.7, 0.65).normalize();
      }
      out.lHand.set(0.28, -0.18, 0.24);
    }
  },

  // 3: KABUTO-WARI IV — Leaping Overhead Two-Handed Helm-Splitter Finisher (angled 22 deg for huge camera-readable crescent!)
  {
    name: 'KABUTO-WARI IV',
    duration: 0.60,
    cancelAt: 0.72,
    hitAt: 0.48,
    trailStart: 0.28,
    trailEnd: 0.64,
    lunge: 10.6,
    twoHanded: true,
    spin: false,
    hopHeight: 0.34,
    pose(p, out) {
      if (p < 0.30) {
        // Vault upward & hoist katana high overhead-right (Jodan-no-Kamae!)
        const w = easeOutCubic(p / 0.30);
        out.torsoYaw = THREE.MathUtils.lerp(0.12, -0.32, w);
        out.torsoPitch = THREE.MathUtils.lerp(0.06, -0.22, w);
        out.torsoRoll = -0.08 * w;
        out.hipDrop = 0.34 * Math.sin(w * Math.PI * 0.5);
        out.rHand.set(
          THREE.MathUtils.lerp(-0.08, -0.18, w),
          THREE.MathUtils.lerp(-0.12, 0.42, w),
          THREE.MathUtils.lerp(0.38, 0.08, w)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(0.2, -0.38, w),
          THREE.MathUtils.lerp(0.55, 0.78, w),
          THREE.MathUtils.lerp(0.82, -0.49, w)
        ).normalize();
        out.edgeDir.set(0.34, -0.58, 0.74).normalize();
      } else if (p < 0.60) {
        // Devastating angled-overhead cleave sweeping high-right -> wide-front -> low-left slam!
        const u = whipEase((p - 0.30) / 0.30);
        out.torsoYaw = THREE.MathUtils.lerp(-0.32, 0.44, u);
        out.torsoPitch = THREE.MathUtils.lerp(-0.22, 0.34, u);
        out.torsoRoll = THREE.MathUtils.lerp(-0.08, 0.14, u);
        out.hipDrop = THREE.MathUtils.lerp(0.34, 0, u);
        sampleArcVec3(
          out.rHand,
          new THREE.Vector3(-0.18, 0.42, 0.08),
          new THREE.Vector3(-0.26, 0.14, 0.56),
          new THREE.Vector3(0.24, -0.40, 0.38),
          u
        );
        sampleArcVec3(
          out.bladeDir,
          new THREE.Vector3(-0.38, 0.78, -0.49),
          new THREE.Vector3(-0.46, 0.16, 0.87),
          new THREE.Vector3(0.42, -0.68, 0.60),
          u
        ).normalize();
        out.edgeDir.set(0.42, -0.76, 0.50).normalize();
      } else {
        // Heavy Zanshin recovery rising smoothly into combat stance
        const r = smoothstep(0.60, 1.0, p);
        out.torsoYaw = THREE.MathUtils.lerp(0.44, -0.22, r);
        out.torsoPitch = THREE.MathUtils.lerp(0.34, 0.08, r);
        out.torsoRoll = THREE.MathUtils.lerp(0.14, 0, r);
        out.hipDrop = 0;
        out.rHand.set(
          THREE.MathUtils.lerp(0.24, -0.14, r),
          THREE.MathUtils.lerp(-0.40, -0.14, r),
          THREE.MathUtils.lerp(0.38, 0.44, r)
        );
        out.bladeDir.set(
          THREE.MathUtils.lerp(0.42, 0.34, r),
          THREE.MathUtils.lerp(-0.68, 0.52, r),
          THREE.MathUtils.lerp(0.60, 0.78, r)
        ).normalize();
        out.edgeDir.set(0.24, -0.60, 0.76).normalize();
      }
    }
  },

  // 4: AERIAL CRESCENT — Snappy mid-air wide diagonal shinobi cleave
  {
    name: 'AERIAL SLASH',
    duration: 0.40,
    cancelAt: 0.62,
    hitAt: 0.36,
    trailStart: 0.16,
    trailEnd: 0.68,
    lunge: 6.2,
    twoHanded: false,
    spin: false,
    hopHeight: 0.0,
    pose(p, out) {
      const u = whipEase(smoothstep(0.10, 0.68, p));
      out.torsoYaw = THREE.MathUtils.lerp(-0.74, 0.78, u);
      out.torsoPitch = 0.22;
      out.torsoRoll = THREE.MathUtils.lerp(-0.18, 0.22, u);
      out.hipDrop = 0;
      const ang = THREE.MathUtils.lerp(-Math.PI * 0.58, Math.PI * 0.58, u);
      out.rHand.set(Math.sin(ang) * 0.44, THREE.MathUtils.lerp(0.16, -0.26, u), 0.12 + Math.cos(ang) * 0.44);
      const bAng = THREE.MathUtils.lerp(-Math.PI * 0.64, Math.PI * 0.64, u);
      out.bladeDir.set(Math.sin(bAng), THREE.MathUtils.lerp(0.26, -0.28, u), Math.cos(bAng)).normalize();
      out.edgeDir.set(Math.cos(bAng), -0.32, -Math.sin(bAng)).normalize();
      out.lHand.set(0.34, -0.12, -0.14);
    }
  }
];

export class KatanaCombatRig {
  constructor(scene) {
    this.scene = scene;
    this.bones = {};
    this.bound = false;

    const built = buildCurvedKatana();
    this.katanaGroup = built.group;
    this.hiltAnchor = built.hiltAnchor;
    this.tipAnchor = built.tipAnchor;
    this.katanaGroup.visible = false;

    this.trail = new CatmullRomWeaponTrail(scene, 18, 36);

    // State
    this.activeMoveIndex = -1;
    this.moveTime = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.combatDrawTimer = 0;
    this.queuedNext = false;
    this.hitTriggered = false;
    this.combatBlend = 0;
    this.bodySpinY = 0;
    this.hipDropOffset = 0;

    // Reusable scratch vectors/quaternions (zero per-frame GC churn)
    this._v1 = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._v4 = new THREE.Vector3();
    this._v5 = new THREE.Vector3();
    this._v6 = new THREE.Vector3();
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._q3 = new THREE.Quaternion();
    this._m4 = new THREE.Matrix4();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._pose = {
      torsoYaw: 0,
      torsoPitch: 0,
      torsoRoll: 0,
      bodySpinY: 0,
      hipDrop: 0,
      rHand: new THREE.Vector3(),
      lHand: new THREE.Vector3(),
      bladeDir: new THREE.Vector3(0, 0.4, 0.9),
      edgeDir: new THREE.Vector3(0, -0.5, 0.85)
    };
    this._hiltWorld = new THREE.Vector3();
    this._tipWorld = new THREE.Vector3();
  }

  bindSkeleton(model, bodyPivot) {
    this.bodyPivot = bodyPivot;
    const names = [
      'Waist', 'Spine01', 'Spine02', 'Head',
      'R_Clavicle', 'R_Upperarm', 'R_Forearm', 'R_Hand',
      'L_Clavicle', 'L_Upperarm', 'L_Forearm', 'L_Hand'
    ];
    this.bones = {};
    model.traverse((o) => {
      if (o.isBone && names.includes(o.name)) {
        this.bones[o.name] = o;
      }
    });
    // Attach katana directly to bodyPivot so its world transform is driven with exact mathematical precision
    // right inside R_Hand's palm with zero twisted-bone roll artifacts!
    bodyPivot.add(this.katanaGroup);
    this.bound = !!(this.bones.R_Upperarm && this.bones.R_Forearm && this.bones.R_Hand && this.bones.Spine02);
  }

  get isAttacking() {
    return this.activeMoveIndex >= 0;
  }

  get isDrawn() {
    return this.combatDrawTimer > 0 || this.activeMoveIndex >= 0;
  }

  get activeMoveName() {
    if (this.activeMoveIndex >= 0) return COMBO_MOVES[this.activeMoveIndex].name;
    return this.combatDrawTimer > 0 ? 'CHUDAN STANCE' : null;
  }

  cancelAttack() {
    this.activeMoveIndex = -1;
    this.queuedNext = false;
    this.bodySpinY = 0;
    this.hipDropOffset = 0;
    this.trail.clear();
  }

  // Trigger or buffer a katana strike; returns move metadata if launched immediately, else null
  requestSlash(grounded) {
    // If mid-swing before cancel window, buffer the input so chaining feels ultra-responsive!
    if (this.activeMoveIndex >= 0) {
      const cur = COMBO_MOVES[this.activeMoveIndex];
      const norm = this.moveTime / cur.duration;
      if (norm < cur.cancelAt) {
        if (norm > 0.16) this.queuedNext = true;
        return null;
      }
      // Inside cancel window -> launch next combo step right away!
      return this._launchNext(grounded);
    }
    return this._launchNext(grounded);
  }

  _launchNext(grounded) {
    const wasSheathed = this.combatDrawTimer <= 0 && this.activeMoveIndex < 0;
    if (!grounded) {
      this.activeMoveIndex = 4; // Aerial Crescent Slash
    } else {
      if (this.comboResetTimer > 0) {
        this.comboStep = (this.comboStep + 1) % 4;
      } else {
        this.comboStep = 0;
      }
      this.activeMoveIndex = this.comboStep;
    }

    const move = COMBO_MOVES[this.activeMoveIndex];
    this.moveTime = 0;
    this.comboResetTimer = 1.45;
    this.combatDrawTimer = 3.2;
    this.queuedNext = false;
    this.hitTriggered = false;
    this.trail.clear();
    return { move, moveIndex: this.activeMoveIndex, wasSheathed };
  }

  // Advance timers & fire buffered combos; returns { hitEvent, autoLaunch } if triggered this frame
  stepTimers(dt, grounded) {
    let hitEvent = null;
    let autoLaunch = null;

    if (this.comboResetTimer > 0) this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.combatDrawTimer > 0 && this.activeMoveIndex < 0) {
      this.combatDrawTimer = Math.max(0, this.combatDrawTimer - dt);
    }

    if (this.activeMoveIndex >= 0) {
      const move = COMBO_MOVES[this.activeMoveIndex];
      this.moveTime += dt;
      const p = this.moveTime / move.duration;

      if (!this.hitTriggered && p >= move.hitAt) {
        this.hitTriggered = true;
        hitEvent = { moveIndex: this.activeMoveIndex, isFinisher: this.activeMoveIndex === 3 };
      }

      if (this.queuedNext && p >= move.cancelAt) {
        autoLaunch = this._launchNext(grounded);
      } else if (this.moveTime >= move.duration) {
        this.activeMoveIndex = -1;
        this.bodySpinY = 0;
        this.hipDropOffset = 0;
      }
    }

    // Smooth blend weight for upper-body combat stance
    const wantBlend = this.activeMoveIndex >= 0 ? 1.0 : this.combatDrawTimer > 0 ? 1.0 : 0.0;
    const speed = wantBlend > this.combatBlend ? 16 : 6.5;
    this.combatBlend = THREE.MathUtils.lerp(this.combatBlend, wantBlend, Math.min(1, dt * speed));

    return { hitEvent, autoLaunch };
  }

  // Rotate a bone by a delta quaternion expressed in WORLD space (immune to arbitrary Tripo bone roll axes!)
  _rotateBoneWorldDelta(bone, deltaWorldQuat) {
    if (!bone || !bone.parent) return;
    bone.parent.updateMatrixWorld(true);
    const pQ = bone.parent.getWorldQuaternion(this._q1);
    const curW = bone.getWorldQuaternion(this._q2);
    const targetW = this._q3.copy(deltaWorldQuat).multiply(curW);
    bone.quaternion.copy(pQ.invert().multiply(targetW));
    bone.updateMatrixWorld(true);
  }

  // Exact analytical 2-bone arm IK solver with anatomical elbow pole vector
  _solveTwoBoneIK(upperBone, lowerBone, endBone, targetWorld, poleWorld, weight) {
    if (!upperBone || !lowerBone || !endBone || weight < 0.001) return;
    upperBone.parent.updateMatrixWorld(true);
    const A = upperBone.getWorldPosition(this._v1);
    const B = lowerBone.getWorldPosition(this._v2);
    const C = endBone.getWorldPosition(this._v3);
    const len1 = A.distanceTo(B);
    const len2 = B.distanceTo(C);
    if (len1 < 0.01 || len2 < 0.01) return;

    const dirT = this._v4.subVectors(targetWorld, A);
    let dist = dirT.length();
    if (dist < 1e-5) return;
    dirT.divideScalar(dist);
    const maxReach = (len1 + len2) * 0.985;
    const minReach = Math.abs(len1 - len2) + 0.05;
    dist = THREE.MathUtils.clamp(dist, minReach, maxReach);

    const cosA = THREE.MathUtils.clamp((len1 * len1 + dist * dist - len2 * len2) / (2 * len1 * dist), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    // Orthogonalize elbow pole direction against shoulder->target axis
    const bendDir = this._v5.subVectors(poleWorld, A);
    bendDir.addScaledVector(dirT, -bendDir.dot(dirT));
    if (bendDir.lengthSq() < 1e-6) bendDir.set(0, -1, 0);
    bendDir.normalize();

    const desiredUpperDir = this._v6.copy(dirT).multiplyScalar(cosA).addScaledVector(bendDir, sinA).normalize();
    const curUpperDir = B.clone().sub(A).normalize();
    const qUpper = new THREE.Quaternion().setFromUnitVectors(curUpperDir, desiredUpperDir);
    if (weight < 0.999) qUpper.slerp(new THREE.Quaternion(), 1 - weight);
    this._rotateBoneWorldDelta(upperBone, qUpper);

    // Second segment: forearm -> hand
    const B2 = lowerBone.getWorldPosition(this._v2);
    const C2 = endBone.getWorldPosition(this._v3);
    const desiredEnd = A.clone().addScaledVector(dirT, dist);
    const desiredLowerDir = desiredEnd.sub(B2).normalize();
    const curLowerDir = C2.clone().sub(B2).normalize();
    const qLower = new THREE.Quaternion().setFromUnitVectors(curLowerDir, desiredLowerDir);
    if (weight < 0.999) qLower.slerp(new THREE.Quaternion(), 1 - weight);
    this._rotateBoneWorldDelta(lowerBone, qLower);
  }

  // Must be called strictly AFTER AnimationMixer.update(dt) & root transform update!
  applyAfterMixer(root, horizSpeed, grounded, idleClock, carryDelta = null) {
    if (!this.bound) return;

    if (this.combatBlend < 0.01) {
      this.katanaGroup.visible = false;
      this.bodySpinY = 0;
      this.hipDropOffset = 0;
      this.trail.update(this._hiltWorld, this._tipWorld, false, this.comboStep, carryDelta);
      return;
    }

    const pOut = this._pose;
    pOut.bodySpinY = 0;
    pOut.hipDrop = 0;

    let twoHanded = true;
    let emittingTrail = false;
    let trailStyle = this.comboStep;

    if (this.activeMoveIndex >= 0) {
      const move = COMBO_MOVES[this.activeMoveIndex];
      const p = clamp01(this.moveTime / move.duration);
      move.pose(p, pOut);
      twoHanded = move.twoHanded;
      emittingTrail = p >= move.trailStart && p <= move.trailEnd;
      trailStyle = this.activeMoveIndex;
    } else if (horizSpeed > 1.8 && grounded) {
      // Drawn-blade Shinobi Sprint / Run Guard (katana swept cleanly back-right at side like Ghost of Tsushima / Sekiro!)
      const bob = Math.sin(idleClock * 11) * 0.03;
      pOut.torsoYaw = -0.14;
      pOut.torsoPitch = 0.08;
      pOut.torsoRoll = 0;
      pOut.rHand.set(-0.34, -0.34 + bob, 0.04);
      pOut.bladeDir.set(-0.22, -0.16, -0.96).normalize();
      pOut.edgeDir.set(0, -0.98, 0.18).normalize();
      twoHanded = false;
    } else {
      // Iconic Stone-Stance Chudan Guard: bold forward-diagonal silhouette with natural wide elbows!
      const breath = Math.sin(idleClock * 2.6) * 0.014;
      pOut.torsoYaw = -0.26;
      pOut.torsoPitch = 0.07;
      pOut.torsoRoll = 0;
      pOut.rHand.set(-0.14, -0.14 + breath, 0.44);
      pOut.bladeDir.set(0.36, 0.56, 0.74).normalize();
      pOut.edgeDir.set(0.24, -0.64, 0.73).normalize();
      twoHanded = true;
    }

    this.bodySpinY = pOut.bodySpinY * this.combatBlend;
    this.hipDropOffset = pOut.hipDrop * this.combatBlend;
    this.bodyPivot.rotation.y = this.bodySpinY;
    root.updateMatrixWorld(true);

    // Character world basis (includes root facingYaw AND bodyPivot spin!)
    const charQuat = this.bodyPivot.getWorldQuaternion(new THREE.Quaternion());
    const w = this.combatBlend;

    // 1. Distribute kinetic-chain torso twist cleanly up Waist -> Spine01 -> Spine02
    const spineParts = [
      { bone: this.bones.Waist, frac: 0.25 },
      { bone: this.bones.Spine01, frac: 0.35 },
      { bone: this.bones.Spine02, frac: 0.40 }
    ];
    for (const sp of spineParts) {
      if (!sp.bone) continue;
      this._euler.set(pOut.torsoPitch * sp.frac * w, pOut.torsoYaw * sp.frac * w, pOut.torsoRoll * sp.frac * w, 'YXZ');
      const localDelta = new THREE.Quaternion().setFromEuler(this._euler);
      // Convert character-space delta quaternion to world-space delta: charQuat * localDelta * charQuat^-1
      const worldDelta = charQuat.clone().multiply(localDelta).multiply(charQuat.clone().invert());
      this._rotateBoneWorldDelta(sp.bone, worldDelta);
    }

    // 2. Counter-rotate Head so ninja's gaze stays locked straight ahead on target!
    if (this.bones.Head) {
      this._euler.set(-pOut.torsoPitch * 0.55 * w, -pOut.torsoYaw * 0.72 * w, -pOut.torsoRoll * 0.5 * w, 'YXZ');
      const headLocal = new THREE.Quaternion().setFromEuler(this._euler);
      const headWorld = charQuat.clone().multiply(headLocal).multiply(charQuat.clone().invert());
      this._rotateBoneWorldDelta(this.bones.Head, headWorld);
    }

    // 3. Compute live shoulder midpoint in world space as anchor for all character-space hand targets!
    const rSh = this.bones.R_Upperarm.getWorldPosition(new THREE.Vector3());
    const lSh = this.bones.L_Upperarm ? this.bones.L_Upperarm.getWorldPosition(new THREE.Vector3()) : rSh.clone();
    const chestCenter = rSh.clone().add(lSh).multiplyScalar(0.5);

    const toWorld = (localVec) => localVec.clone().applyQuaternion(charQuat).add(chestCenter);
    const dirToWorld = (localDir) => localDir.clone().applyQuaternion(charQuat).normalize();

    const rTargetWorld = toWorld(pOut.rHand);
    const bladeDirWorld = dirToWorld(pOut.bladeDir);
    const edgeDirWorld = dirToWorld(pOut.edgeDir);

    // Right elbow pole: naturally outward-right, slightly down & back
    const rPoleWorld = toWorld(new THREE.Vector3(-0.68, -0.35, -0.18));
    this._solveTwoBoneIK(this.bones.R_Upperarm, this.bones.R_Forearm, this.bones.R_Hand, rTargetWorld, rPoleWorld, w);

    // Left arm IK: either locked cleanly onto lower tsuka hilt (two-handed kenjutsu!) or athletic shinobi counterbalance
    const runningOneHand = this.activeMoveIndex < 0 && !twoHanded;
    if (!runningOneHand && this.bones.L_Upperarm && this.bones.L_Forearm && this.bones.L_Hand) {
      const lTargetWorld = twoHanded
        ? this.bones.R_Hand.getWorldPosition(new THREE.Vector3()).addScaledVector(bladeDirWorld, -0.145)
        : toWorld(pOut.lHand);
      const lPoleWorld = toWorld(new THREE.Vector3(0.68, -0.36, -0.15));
      this._solveTwoBoneIK(this.bones.L_Upperarm, this.bones.L_Forearm, this.bones.L_Hand, lTargetWorld, lPoleWorld, w);
    }

    // 4. Mount & orient the curved steel katana cleanly in R_Hand's live palm with exact cutting-edge alignment (hasuji)!
    this.katanaGroup.visible = true;
    const rHandWorld = this.bones.R_Hand.getWorldPosition(new THREE.Vector3());
    // Convert world palm position into bodyPivot local space
    const localPalm = this.bodyPivot.worldToLocal(rHandWorld.clone());
    this.katanaGroup.position.copy(localPalm);

    // Construct orthonormal katana basis in world space: +Y = bladeDir, +Z = cutting edge, +X = Y x Z
    const bY = bladeDirWorld.clone().normalize();
    const bZ = edgeDirWorld.clone().addScaledVector(bY, -edgeDirWorld.dot(bY));
    if (bZ.lengthSq() < 1e-5) bZ.set(0, 0, 1);
    bZ.normalize();
    const bX = new THREE.Vector3().crossVectors(bY, bZ).normalize();
    bZ.crossVectors(bX, bY).normalize();

    this._m4.makeBasis(bX, bY, bZ);
    const bladeWorldQuat = new THREE.Quaternion().setFromRotationMatrix(this._m4);
    const pivotWorldQuat = this.bodyPivot.getWorldQuaternion(new THREE.Quaternion());
    this.katanaGroup.quaternion.copy(pivotWorldQuat.invert().multiply(bladeWorldQuat));
    this.katanaGroup.updateMatrixWorld(true);

    // 5. Update AAA Catmull-Rom spline shader ribbon trail (with character-motion carry for razor-tight crescent arcs!)
    this.hiltAnchor.getWorldPosition(this._hiltWorld);
    this.tipAnchor.getWorldPosition(this._tipWorld);
    this.trail.update(this._hiltWorld, this._tipWorld, emittingTrail, trailStyle, carryDelta);
  }
}
