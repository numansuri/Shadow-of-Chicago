import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finishTex(canvas, { repeatX = 1, repeatY = 1, srgb = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Convert a grayscale height canvas into a true tangent-space RGB normal map (Sobel filter)
function heightToNormalCanvas(heightCanvas, strength = 2.4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outC = makeCanvas(w, h);
  const outCtx = outC.getContext('2d');
  const dstImg = outCtx.createImageData(w, h);
  const dst = dstImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(dstImg, 0, 0);
  return outC;
}

function generateFacadeSet({
  seed = 1,
  cols = 10,
  rows = 16,
  frameColor = '#25303c',
  frameAccent = '#324152',
  glassTop = '#1c3348',
  glassBot = '#0f1b28',
  spandrelColor = '#17202a',
  litChance = 0.34,
  warmBias = 0.72,
  brick = false,
  artDeco = false,
  marina = false,
  glassRoughness = 0.08,
  frameRoughness = 0.62,
  normalStrength = 2.6
}) {
  const W = 1024;
  const H = 1024;
  const rand = mulberry32(seed);

  const albedoC = makeCanvas(W, H);
  const roughC = makeCanvas(W, H);
  const emisC = makeCanvas(W, H);
  const heightC = makeCanvas(W, H);

  const aCtx = albedoC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const eCtx = emisC.getContext('2d');
  const hCtx = heightC.getContext('2d');

  // Base facade cladding
  aCtx.fillStyle = frameColor;
  aCtx.fillRect(0, 0, W, H);
  const fGray = Math.round(frameRoughness * 255);
  rCtx.fillStyle = `rgb(${fGray},${fGray},${fGray})`;
  rCtx.fillRect(0, 0, W, H);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = '#d0d0d0';
  hCtx.fillRect(0, 0, W, H);

  if (brick) {
    // Rich weathered Chicago red-brown masonry brick with mortar joints & soot streaks
    const bh = 10;
    const bw = 24;
    aCtx.fillStyle = '#47423e'; // mortar
    aCtx.fillRect(0, 0, W, H);
    hCtx.fillStyle = '#606060';
    hCtx.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += bh) {
      const off = ((y / bh) % 2) * (bw * 0.5);
      for (let x = -bw; x < W + bw; x += bw) {
        const v = (rand() - 0.5) * 32;
        const r = Math.min(255, Math.max(20, 114 + v));
        const g = Math.min(255, Math.max(18, 52 + v * 0.55));
        const b = Math.min(255, Math.max(16, 40 + v * 0.45));
        aCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        aCtx.fillRect(x + off + 1.5, y + 1.5, bw - 3, bh - 3);
        const hv = Math.round(188 + v * 0.8);
        hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hCtx.fillRect(x + off + 1.5, y + 1.5, bw - 3, bh - 3);
        const rv = Math.round(195 + (rand() - 0.5) * 35);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x + off + 1.5, y + 1.5, bw - 3, bh - 3);
      }
    }
  } else {
    // Subtle brushed stone / anodized metal cladding panel seams & weathering
    for (let i = 0; i < 2400; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const alpha = 0.02 + rand() * 0.04;
      aCtx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      aCtx.fillRect(x, y, 6 + rand() * 24, 3 + rand() * 14);
    }
  }

  const cw = W / cols;
  const ch = H / rows;
  const gGray = Math.round(glassRoughness * 255);

  for (let r = 0; r < rows; r++) {
    const ry = r * ch;
    const isMechFloor = !brick && rows >= 14 && (r === 6 || r === 13);

    // Floor slab / spandrel panel with beveled edge in height map
    const spH = Math.max(6, ch * (marina ? 0.30 : brick ? 0.24 : 0.22));
    aCtx.fillStyle = spandrelColor;
    aCtx.fillRect(0, ry, W, spH);
    aCtx.fillStyle = frameAccent;
    aCtx.fillRect(0, ry + spH - 3, W, 3);
    hCtx.fillStyle = '#f2f2f2';
    hCtx.fillRect(0, ry, W, spH);

    // Subtle rain grime streak below each floor spandrel
    const grime = aCtx.createLinearGradient(0, ry + spH, 0, ry + spH + 10);
    grime.addColorStop(0, 'rgba(0,0,0,0.22)');
    grime.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = grime;
    aCtx.fillRect(0, ry + spH, W, 10);

    // Office occupancy varies realistically per floor (some floors busy, some quiet)
    const floorLitMod = isMechFloor ? 0.04 : (rand() < 0.2 ? 0.15 : 0.55 + rand() * 0.8);

    for (let c = 0; c < cols; c++) {
      const cx = c * cw;
      const padX = artDeco ? cw * 0.18 : brick ? cw * 0.2 : cw * 0.08;
      const padTop = spH + 2;
      const padBot = brick ? ch * 0.12 : 4;
      const wx = cx + padX;
      const wy = ry + padTop;
      const ww = cw - padX * 2;
      const wh = ch - padTop - padBot;

      // Mechanical louver floor (realistic Chicago skyscraper vents!)
      if (isMechFloor) {
        aCtx.fillStyle = '#151b22';
        aCtx.fillRect(wx, wy, ww, wh);
        hCtx.fillStyle = '#4a4a4a';
        hCtx.fillRect(wx, wy, ww, wh);
        for (let ly = wy + 3; ly < wy + wh - 2; ly += 6) {
          aCtx.fillStyle = '#2b333d';
          aCtx.fillRect(wx + 2, ly, ww - 4, 2);
          hCtx.fillStyle = '#b4b4b4';
          hCtx.fillRect(wx + 2, ly, ww - 4, 2);
        }
        continue;
      }

      // Recessed window opening in height map
      hCtx.fillStyle = '#242424';
      hCtx.fillRect(wx, wy, ww, wh);

      // Glossy architectural glass roughness
      rCtx.fillStyle = `rgb(${gGray},${gGray},${gGray})`;
      rCtx.fillRect(wx, wy, ww, wh);

      // Multi-tone interior glass reflection & subtle depth
      const gGrad = aCtx.createLinearGradient(wx, wy, wx, wy + wh);
      gGrad.addColorStop(0, glassTop);
      gGrad.addColorStop(0.55, glassBot);
      gGrad.addColorStop(1, '#0a1018');
      aCtx.fillStyle = gGrad;
      aCtx.fillRect(wx, wy, ww, wh);

      // Subtle interior room ceiling & Venetian blinds
      const blindDrop = rand() < 0.55 ? wh * (0.18 + rand() * 0.45) : 0;
      if (blindDrop > 0) {
        aCtx.fillStyle = 'rgba(180, 194, 210, 0.13)';
        aCtx.fillRect(wx + 2, wy + 2, ww - 4, blindDrop);
        for (let by = wy + 4; by < wy + blindDrop; by += 5) {
          aCtx.fillStyle = 'rgba(0,0,0,0.16)';
          aCtx.fillRect(wx + 2, by, ww - 4, 1.5);
        }
      }

      // Realistic lit interior office / apartment (layered ceiling light + warm walls + furniture silhouette!)
      if (rand() < litChance * floorLitMod) {
        const isWarm = rand() < warmBias;
        const bright = 0.38 + rand() * 0.55;
        let rCol, gCol, bCol;
        if (isWarm) {
          rCol = Math.round(255 * bright);
          gCol = Math.round((186 + rand() * 38) * bright);
          bCol = Math.round((112 + rand() * 48) * bright);
        } else {
          rCol = Math.round((176 + rand() * 34) * bright);
          gCol = Math.round((214 + rand() * 28) * bright);
          bCol = Math.round(255 * bright);
        }

        const roomGrad = eCtx.createLinearGradient(wx, wy, wx, wy + wh);
        roomGrad.addColorStop(0, `rgb(${rCol},${gCol},${bCol})`);
        roomGrad.addColorStop(0.35, `rgba(${rCol},${gCol},${bCol},0.85)`);
        roomGrad.addColorStop(1, `rgba(${(rCol * 0.32) | 0},${(gCol * 0.28) | 0},${(bCol * 0.25) | 0},0.9)`);
        eCtx.fillStyle = roomGrad;
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

        // Bright ceiling recessed fluorescent strip inside office
        eCtx.fillStyle = `rgba(255, 250, 236, ${0.45 + rand() * 0.4})`;
        eCtx.fillRect(wx + ww * 0.15, wy + 4, ww * 0.7, 4);

        // Dim blind coverage over emissive too
        if (blindDrop > 0) {
          eCtx.fillStyle = 'rgba(12, 14, 20, 0.55)';
          eCtx.fillRect(wx + 2, wy + 2, ww - 4, blindDrop);
        }

        // Desk / monitor / interior column silhouettes for true depth!
        if (rand() > 0.35) {
          eCtx.fillStyle = 'rgba(10, 12, 18, 0.62)';
          const dw = ww * (0.24 + rand() * 0.36);
          const dx = wx + 3 + rand() * (ww - dw - 6);
          eCtx.fillRect(dx, wy + wh * 0.52, dw, wh * 0.48);
        }

        // Faint daylight interior hint on albedo
        aCtx.fillStyle = isWarm ? 'rgba(220,185,140,0.14)' : 'rgba(170,200,225,0.12)';
        aCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }

      // Crisp interior window mullions (vertical & horizontal muntins)
      if (ww > 28) {
        aCtx.fillStyle = frameColor;
        aCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        eCtx.fillStyle = '#000';
        eCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        hCtx.fillStyle = '#b0b0b0';
        hCtx.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
      }
      if (brick && wh > 26) {
        aCtx.fillStyle = '#2d2825';
        aCtx.fillRect(wx, wy + wh * 0.48, ww, 3);
        eCtx.fillStyle = '#000';
        eCtx.fillRect(wx, wy + wh * 0.48, ww, 3);
        // Sculpted stone lintel & window sill
        aCtx.fillStyle = '#978e82';
        aCtx.fillRect(wx - 4, wy - 6, ww + 8, 6);
        aCtx.fillRect(wx - 3, wy + wh, ww + 6, 5);
        hCtx.fillStyle = '#ffffff';
        hCtx.fillRect(wx - 4, wy - 6, ww + 8, 6);
        hCtx.fillRect(wx - 3, wy + wh, ww + 6, 5);
      }
    }

    if (artDeco) {
      // Prominent Chicago Art Deco limestone vertical piers
      for (let c = 0; c <= cols; c++) {
        const px = c * cw;
        aCtx.fillStyle = '#aba293';
        aCtx.fillRect(px - 6, 0, 12, H);
        aCtx.fillStyle = '#7e7669';
        aCtx.fillRect(px - 2, 0, 4, H);
        hCtx.fillStyle = '#ffffff';
        hCtx.fillRect(px - 6, 0, 12, H);
      }
    }
  }

  const normalC = heightToNormalCanvas(heightC, normalStrength);

  return {
    map: finishTex(albedoC, { srgb: true }),
    roughnessMap: finishTex(roughC, { srgb: false }),
    emissiveMap: finishTex(emisC, { srgb: true }),
    normalMap: finishTex(normalC, { srgb: false })
  };
}

function generateStorefrontSet() {
  const W = 1024;
  const H = 512;
  const rand = mulberry32(404);
  const aC = makeCanvas(W, H);
  const rC = makeCanvas(W, H);
  const eC = makeCanvas(W, H);
  const hC = makeCanvas(W, H);
  const a = aC.getContext('2d');
  const r = rC.getContext('2d');
  const e = eC.getContext('2d');
  const h = hC.getContext('2d');

  // Dark Chicago granite/limestone ground-floor facade
  a.fillStyle = '#252930';
  a.fillRect(0, 0, W, H);
  r.fillStyle = '#8e8e8e';
  r.fillRect(0, 0, W, H);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, W, H);
  h.fillStyle = '#d4d4d4';
  h.fillRect(0, 0, W, H);

  // Granite ashlar stone block texture
  for (let y = 0; y < H; y += 32) {
    for (let x = 0; x < W; x += 64) {
      const v = 34 + Math.floor(rand() * 14);
      a.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      a.fillRect(x + 1, y + 1, 62, 30);
    }
  }

  // Ornate upper frieze & cornice molding
  a.fillStyle = '#383e48';
  a.fillRect(0, 0, W, 62);
  a.fillStyle = '#1b1e24';
  a.fillRect(0, 62, W, 10);
  h.fillStyle = '#ffffff';
  h.fillRect(0, 0, W, 56);

  const bays = 4;
  const bw = W / bays;
  const shops = [
    { name: 'ESPRESSO BAR', awning: '#6b1d20', sign: '#ffb86b', interior: '#ffcf8f' },
    { name: 'LOOP DELI', awning: '#1b3b4b', sign: '#7ce2ff', interior: '#ffe6be' },
    { name: 'BOOKS & VINYL', awning: '#1f4230', sign: '#ffd980', interior: '#ffd499' },
    { name: 'CHICAGO GRILL', awning: '#442a1d', sign: '#ff7d48', interior: '#ffc480' }
  ];

  for (let i = 0; i < bays; i++) {
    const bx = i * bw;
    const s = shops[i % shops.length];

    // Stone pilaster framing each bay
    a.fillStyle = '#3d424b';
    a.fillRect(bx, 68, 18, H - 68);
    a.fillRect(bx + bw - 18, 68, 18, H - 68);
    h.fillStyle = '#f8f8f8';
    h.fillRect(bx, 68, 18, H - 68);
    h.fillRect(bx + bw - 18, 68, 18, H - 68);

    // Transom signage band
    a.fillStyle = '#141820';
    a.fillRect(bx + 22, 16, bw - 44, 38);
    a.fillStyle = '#f6efe4';
    a.font = 'bold 24px "Rajdhani", sans-serif';
    a.textAlign = 'center';
    a.textBaseline = 'middle';
    a.fillText(s.name, bx + bw / 2, 36);

    e.fillStyle = s.sign;
    e.font = 'bold 24px "Rajdhani", sans-serif';
    e.textAlign = 'center';
    e.textBaseline = 'middle';
    e.fillText(s.name, bx + bw / 2, 36);

    // Striped fabric canopy awning
    const awY = 78;
    const awH = 44;
    a.fillStyle = s.awning;
    a.fillRect(bx + 20, awY, bw - 40, awH);
    for (let sx = bx + 20; sx < bx + bw - 20; sx += 24) {
      a.fillStyle = 'rgba(255,255,255,0.12)';
      a.fillRect(sx, awY, 10, awH);
    }
    h.fillStyle = '#ffffff';
    h.fillRect(bx + 20, awY, bw - 40, awH);

    // Display window glass + recessed doorway
    const wx = bx + 24;
    const wy = 132;
    const ww = bw - 48;
    const wh = 310;

    a.fillStyle = '#18212b';
    a.fillRect(wx, wy, ww, wh);
    r.fillStyle = '#141414'; // reflective storefront glass
    r.fillRect(wx, wy, ww, wh);
    h.fillStyle = '#202020';
    h.fillRect(wx, wy, ww, wh);

    // Warm interior depth gradient (subtle & realistic, NOT flat bright neon!)
    const grad = e.createLinearGradient(wx, wy, wx, wy + wh);
    grad.addColorStop(0, s.interior);
    grad.addColorStop(0.55, '#6e4a2b');
    grad.addColorStop(1, '#1c120a');
    e.fillStyle = grad;
    e.fillRect(wx + 6, wy + 6, ww - 12, wh - 12);

    // Interior hanging pendant lamps
    for (let l = 0; l < 3; l++) {
      const lx = wx + 36 + l * 64;
      e.fillStyle = '#fff5dc';
      e.beginPath();
      e.arc(lx, wy + 46, 9, 0, Math.PI * 2);
      e.fill();
      e.fillStyle = 'rgba(10,12,16,0.75)';
      e.fillRect(lx - 1.5, wy, 3, 38);
    }

    // Interior shelves / café counter silhouettes
    e.fillStyle = 'rgba(12, 14, 20, 0.72)';
    e.fillRect(wx + 6, wy + wh - 95, ww - 12, 95);
    e.fillStyle = 'rgba(18, 22, 30, 0.55)';
    for (let k = 0; k < 4; k++) {
      e.fillRect(wx + 18 + k * 48, wy + 125 + rand() * 30, 26, 95);
    }

    // Black aluminum window frames & door mullions
    a.strokeStyle = '#161a20';
    a.lineWidth = 6;
    a.strokeRect(wx, wy, ww, wh);
    e.strokeStyle = '#000';
    e.lineWidth = 7;
    e.strokeRect(wx, wy, ww, wh);
    e.fillStyle = '#000';
    e.fillRect(wx + ww * 0.68, wy, 6, wh); // door frame divider
    a.fillStyle = '#181c22';
    a.fillRect(wx + ww * 0.68, wy, 6, wh);
    // Door handle
    a.fillStyle = '#c8b896';
    a.fillRect(wx + ww * 0.74, wy + wh * 0.54, 4, 28);

    // Lower granite kickplate
    a.fillStyle = '#1c2026';
    a.fillRect(bx + 18, wy + wh, bw - 36, H - (wy + wh));
  }

  const normalC = heightToNormalCanvas(hC, 2.2);

  return {
    map: finishTex(aC, { srgb: true }),
    roughnessMap: finishTex(rC, { srgb: false }),
    emissiveMap: finishTex(eC, { srgb: true }),
    normalMap: finishTex(normalC, { srgb: false })
  };
}

function generateAsphaltSet() {
  const W = 1024;
  const H = 1024;
  const rand = mulberry32(99);
  const aC = makeCanvas(W, H);
  const rC = makeCanvas(W, H);
  const hC = makeCanvas(W, H);

  const a = aC.getContext('2d');
  const r = rC.getContext('2d');
  const h = hC.getContext('2d');

  a.fillStyle = '#1f2329';
  a.fillRect(0, 0, W, H);
  r.fillStyle = '#c8c8c8'; // dry matte baseline
  r.fillRect(0, 0, W, H);
  h.fillStyle = '#808080';
  h.fillRect(0, 0, W, H);

  // Fine mineral asphalt aggregate grain
  for (let i = 0; i < 42000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = Math.floor(22 + rand() * 30);
    a.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    a.fillRect(x, y, 2.5, 2.5);
    const hv = Math.floor(92 + rand() * 72);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(x, y, 2.5, 2.5);
  }

  // Realistic Chicago tar-sealed asphalt cracks
  a.strokeStyle = 'rgba(8, 10, 13, 0.72)';
  r.strokeStyle = 'rgba(42, 42, 42, 0.8)';
  h.strokeStyle = '#383838';
  for (let c = 0; c < 14; c++) {
    let cx = rand() * W;
    let cy = rand() * H;
    a.lineWidth = 1.6 + rand() * 1.4;
    r.lineWidth = 2.4;
    h.lineWidth = 2.0;
    a.beginPath(); r.beginPath(); h.beginPath();
    a.moveTo(cx, cy); r.moveTo(cx, cy); h.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 85;
      cy += (rand() - 0.5) * 85;
      a.lineTo(cx, cy); r.lineTo(cx, cy); h.lineTo(cx, cy);
    }
    a.stroke(); r.stroke(); h.stroke();
  }

  // Organic rain puddles (mirror-smooth low roughness inside puddle + smooth normal!)
  for (let i = 0; i < 16; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const rx = 55 + rand() * 130;
    const ry = 40 + rand() * 110;
    const rot = rand() * Math.PI;

    r.save();
    r.translate(px, py);
    r.rotate(rot);
    const grad = r.createRadialGradient(0, 0, 8, 0, 0, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(10, 10, 10, 0.96)');
    grad.addColorStop(0.68, 'rgba(26, 26, 26, 0.88)');
    grad.addColorStop(0.88, 'rgba(110, 110, 110, 0.35)');
    grad.addColorStop(1, 'rgba(200, 200, 200, 0)');
    r.fillStyle = grad;
    r.scale(1, ry / rx);
    r.beginPath();
    r.arc(0, 0, rx, 0, Math.PI * 2);
    r.fill();
    r.restore();

    // Darker wet asphalt under puddle + flat water surface in heightmap
    a.save();
    a.translate(px, py);
    a.rotate(rot);
    const aGrad = a.createRadialGradient(0, 0, 8, 0, 0, rx);
    aGrad.addColorStop(0, 'rgba(8, 10, 14, 0.48)');
    aGrad.addColorStop(0.8, 'rgba(8, 10, 14, 0.25)');
    aGrad.addColorStop(1, 'rgba(8, 10, 14, 0)');
    a.fillStyle = aGrad;
    a.scale(1, ry / rx);
    a.beginPath();
    a.arc(0, 0, rx, 0, Math.PI * 2);
    a.fill();
    a.restore();

    h.save();
    h.translate(px, py);
    h.rotate(rot);
    h.fillStyle = 'rgba(128,128,128,0.82)';
    h.scale(1, ry / rx);
    h.beginPath();
    h.arc(0, 0, rx * 0.72, 0, Math.PI * 2);
    h.fill();
    h.restore();
  }

  // Subtle tire wear bands
  a.fillStyle = 'rgba(10, 12, 16, 0.14)';
  a.fillRect(W * 0.18, 0, W * 0.14, H);
  a.fillRect(W * 0.68, 0, W * 0.14, H);

  // Occasional cast-iron Chicago manhole cover
  const mx = W * 0.5;
  const my = H * 0.5;
  a.fillStyle = '#32363d';
  a.beginPath(); a.arc(mx, my, 22, 0, Math.PI * 2); a.fill();
  a.strokeStyle = '#15181d'; a.lineWidth = 3; a.stroke();
  h.fillStyle = '#a8a8a8';
  h.beginPath(); h.arc(mx, my, 22, 0, Math.PI * 2); h.fill();

  const normalC = heightToNormalCanvas(hC, 1.8);

  return {
    map: finishTex(aC, { srgb: true }),
    roughnessMap: finishTex(rC, { srgb: false }),
    normalMap: finishTex(normalC, { srgb: false })
  };
}

function generateSidewalkSet() {
  const W = 1024;
  const H = 1024;
  const rand = mulberry32(314);
  const aC = makeCanvas(W, H);
  const rC = makeCanvas(W, H);
  const hC = makeCanvas(W, H);
  const a = aC.getContext('2d');
  const r = rC.getContext('2d');
  const h = hC.getContext('2d');

  a.fillStyle = '#82878f';
  a.fillRect(0, 0, W, H);
  r.fillStyle = '#d4d4d4';
  r.fillRect(0, 0, W, H);
  h.fillStyle = '#c8c8c8';
  h.fillRect(0, 0, W, H);

  // Subtle per-slab concrete tone variation (4x4 slabs)
  const step = W / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const v = 122 + Math.floor((rand() - 0.5) * 18);
      a.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      a.fillRect(gx * step, gy * step, step, step);
    }
  }

  // Fine concrete salt/grit speckle
  for (let i = 0; i < 24000; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = 98 + Math.floor(rand() * 48);
    a.fillStyle = `rgba(${v},${v + 1},${v + 2},0.45)`;
    a.fillRect(x, y, 2, 2);
    const hv = 178 + Math.floor((rand() - 0.5) * 44);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(x, y, 2, 2);
  }

  // Subtle urban rainwater stains & damp glossy patches
  for (let i = 0; i < 10; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const rad = 45 + rand() * 85;
    const grad = r.createRadialGradient(px, py, 4, px, py, rad);
    grad.addColorStop(0, 'rgba(38,38,38,0.75)');
    grad.addColorStop(1, 'rgba(212,212,212,0)');
    r.fillStyle = grad;
    r.beginPath(); r.arc(px, py, rad, 0, Math.PI * 2); r.fill();

    const ag = a.createRadialGradient(px, py, 4, px, py, rad);
    ag.addColorStop(0, 'rgba(40,44,50,0.22)');
    ag.addColorStop(1, 'rgba(40,44,50,0)');
    a.fillStyle = ag;
    a.beginPath(); a.arc(px, py, rad, 0, Math.PI * 2); a.fill();
  }

  // Deep concrete paver expansion grooves
  a.strokeStyle = 'rgba(28, 32, 38, 0.72)';
  a.lineWidth = 4;
  h.strokeStyle = '#202020';
  h.lineWidth = 6;
  for (let p = 0; p <= W; p += step) {
    a.beginPath(); a.moveTo(p, 0); a.lineTo(p, H); a.stroke();
    a.beginPath(); a.moveTo(0, p); a.lineTo(W, p); a.stroke();
    h.beginPath(); h.moveTo(p, 0); h.lineTo(p, H); h.stroke();
    h.beginPath(); h.moveTo(0, p); h.lineTo(W, p); h.stroke();
  }

  const normalC = heightToNormalCanvas(hC, 2.0);

  return {
    map: finishTex(aC, { srgb: true }),
    roughnessMap: finishTex(rC, { srgb: false }),
    normalMap: finishTex(normalC, { srgb: false })
  };
}

function generateWaterNormal() {
  const W = 256;
  const H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  const d = img.data;

  for (let y = 0; y < H; y++) {
    const v = (y / H) * Math.PI * 2;
    for (let x = 0; x < W; x++) {
      const u = (x / W) * Math.PI * 2;
      const dx =
        Math.cos(u * 3 + v * 2) * 0.24 +
        Math.cos(u * 7 - v * 5) * 0.14 +
        Math.cos(u * 13 + v * 9) * 0.08 +
        Math.sin(u * 19 - v * 15) * 0.04;
      const dy =
        Math.sin(u * 2 - v * 4) * 0.24 +
        Math.sin(u * 6 + v * 8) * 0.14 +
        Math.sin(u * 11 - v * 12) * 0.08 +
        Math.cos(u * 17 + v * 13) * 0.04;
      const nz = 1.0;
      const len = Math.hypot(dx, dy, nz);
      const idx = (y * W + x) * 4;
      d[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishTex(c, { repeatX: 18, repeatY: 3, srgb: false });
}

function generateGlowSprite() {
  const W = 128;
  const c = makeCanvas(W, W);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(W / 2, W / 2, 2, W / 2, W / 2, W / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,244,220,0.72)');
  grad.addColorStop(0.55, 'rgba(255,200,140,0.18)');
  grad.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, W);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(text, { bg = '#150d1a', fg = '#fff3dc', accent = '#ff6538', vertical = false } = {}) {
  const W = vertical ? 192 : 640;
  const H = vertical ? 768 : 160;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Dotted marquee bulb rim on vertical signs (Chicago Theatre style!)
  if (vertical) {
    ctx.fillStyle = '#fff0b8';
    for (let y = 26; y <= H - 26; y += 26) {
      ctx.beginPath(); ctx.arc(24, y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(W - 24, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }

  ctx.fillStyle = fg;
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    ctx.font = 'bold 78px "Bebas Neue", Impact, sans-serif';
    const chars = text.split('');
    const step = (H - 80) / Math.max(1, chars.length);
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, W / 2, 44 + step * (idx + 0.5));
    });
  } else {
    ctx.font = 'bold 82px "Bebas Neue", Impact, sans-serif';
    ctx.fillText(text, W / 2, H / 2 + 5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createTextureLibrary() {
  const facades = {
    glassBlue: generateFacadeSet({
      seed: 11,
      cols: 10,
      rows: 16,
      frameColor: '#243342',
      frameAccent: '#3a4f63',
      glassTop: '#244562',
      glassBot: '#102233',
      spandrelColor: '#162330',
      litChance: 0.36,
      warmBias: 0.65,
      glassRoughness: 0.06
    }),
    glassDark: generateFacadeSet({
      seed: 23,
      cols: 12,
      rows: 18,
      frameColor: '#131820',
      frameAccent: '#232b38',
      glassTop: '#16202c',
      glassBot: '#0b1018',
      spandrelColor: '#0e1218',
      litChance: 0.32,
      warmBias: 0.78,
      glassRoughness: 0.07
    }),
    glassBronze: generateFacadeSet({
      seed: 37,
      cols: 10,
      rows: 14,
      frameColor: '#362d26',
      frameAccent: '#4d4137',
      glassTop: '#352f29',
      glassBot: '#1a1714',
      spandrelColor: '#211b17',
      litChance: 0.4,
      warmBias: 0.85,
      glassRoughness: 0.09
    }),
    artDeco: generateFacadeSet({
      seed: 51,
      cols: 8,
      rows: 14,
      frameColor: '#948b7c',
      frameAccent: '#b5ab9a',
      glassTop: '#1e2833',
      glassBot: '#10161d',
      spandrelColor: '#6f6759',
      litChance: 0.35,
      warmBias: 0.88,
      artDeco: true,
      glassRoughness: 0.14,
      frameRoughness: 0.78
    }),
    chicagoBrick: generateFacadeSet({
      seed: 73,
      cols: 8,
      rows: 10,
      frameColor: '#6b362b',
      frameAccent: '#824638',
      glassTop: '#1c242e',
      glassBot: '#0f141a',
      spandrelColor: '#562b22',
      litChance: 0.44,
      warmBias: 0.9,
      brick: true,
      glassRoughness: 0.16,
      frameRoughness: 0.88,
      normalStrength: 3.0
    }),
    marinaConcrete: generateFacadeSet({
      seed: 89,
      cols: 12,
      rows: 16,
      frameColor: '#b8b5ab',
      frameAccent: '#d2cfc5',
      glassTop: '#1b242f',
      glassBot: '#0f141c',
      spandrelColor: '#c9c6bc',
      litChance: 0.34,
      warmBias: 0.8,
      marina: true,
      glassRoughness: 0.18,
      frameRoughness: 0.84
    })
  };

  return {
    facades,
    storefront: generateStorefrontSet(),
    asphalt: generateAsphaltSet(),
    sidewalk: generateSidewalkSet(),
    waterNormal: generateWaterNormal(),
    glowSprite: generateGlowSprite()
  };
}
