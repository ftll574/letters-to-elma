/**
 * src/world/chapters/props.ts — bespoke procedural props for chapter
 * dioramas. Everything is boxes/cylinders/cones/merged geometry, unlit or
 * lightly standard materials, silhouette-first per design vision.
 *
 * All builders return detached Object3Ds — position/rotate at the call site.
 * GPU resources are released via disposeGroup() by the owning diorama.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getRadialGlowTexture } from '../fx/shared';

type Rep = THREE.ColorRepresentation;

/**
 * Shared painterly mottle texture (rev5 MV pass): soft light/dark blotches
 * over white so `material.color` keeps doing the tinting. One 256² canvas
 * cached module-level and shared by every ground disc — watercolour
 * breakup like the album artwork's washes, zero extra draw cost.
 */
let mottleTex: THREE.CanvasTexture | null = null;
function getMottleTexture(): THREE.CanvasTexture {
  if (mottleTex !== null) return mottleTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx === null) throw new Error('makeGround: 2d context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  // Deterministic blotch layout (fixed seed) so every ground reads coherent.
  let s = 0x9e3779b9 >>> 0;
  const rnd = (): number => {
    s = (Math.imul(s ^ (s >>> 15), 1 + s)) | 0;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 14 + rnd() * 46;
    const dark = rnd() < 0.55;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const alpha = 0.05 + rnd() * 0.07;
    g.addColorStop(0, dark ? `rgba(20,24,40,${alpha})` : `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  mottleTex = new THREE.CanvasTexture(c);
  mottleTex.wrapS = THREE.RepeatWrapping;
  mottleTex.wrapT = THREE.RepeatWrapping;
  return mottleTex;
}

/** Rolling/noise ground disc (flat when amp = 0). Basic material + scene fog. */
export function makeGround(
  radius: number,
  color: Rep,
  opts: { amp?: number; segments?: number; mottled?: boolean } = {},
): THREE.Mesh {
  const seg = opts.segments ?? 48;
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const amp = opts.amp ?? 0;
  if (amp > 0) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y =
        amp *
        (Math.sin(x * 0.11 + 1.7) * Math.sin(z * 0.085 + 0.4) +
          0.5 * Math.sin(x * 0.26) * Math.sin(z * 0.3 + 2.1));
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
  // rev5 MV pass: watercolour mottling by default (opt out with mottled:false).
  if (opts.mottled !== false) {
    // Tiling scale is baked into the UVs so the shared texture's repeat
    // stays untouched (one canvas, N grounds, zero texture clones).
    const rep = Math.max(1, Math.round(radius / 16));
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * rep, uv.getY(i) * rep);
    }
    const mat = new THREE.MeshBasicMaterial({ color, map: getMottleTexture() });
    return new THREE.Mesh(geo, mat);
  }
  const mat = new THREE.MeshBasicMaterial({ color });
  return new THREE.Mesh(geo, mat);
}

function boxMesh(w: number, h: number, d: number, color: Rep): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color }));
}

/** Station platform slab with a pale safety stripe along the front edge. */
export function makePlatform(
  w: number,
  d: number,
  h: number,
  color: Rep = '#1a222c',
  stripeColor: Rep = '#5d6b7a',
): THREE.Group {
  const g = new THREE.Group();
  const slab = boxMesh(w, h, d, color);
  slab.position.y = h / 2;
  const stripe = boxMesh(w * 0.96, 0.04, 0.12, stripeColor);
  stripe.position.set(0, h - 0.02, d / 2 - 0.12);
  g.add(slab, stripe);
  return g;
}

/**
 * Soft elliptical contact shadow: a dark radial-gradient disc laid flat under
 * a prop so it stops "floating" on the painted ground (vision QA: trees and
 * buildings read as stuck-on). Normal blending, black, cheap — one quad.
 */
export function makeContactShadow(
  radiusX: number = 2.4,
  radiusZ: number = radiusX,
  strength: number = 0.3,
): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2),
    new THREE.MeshBasicMaterial({
      map: getRadialGlowTexture(),
      color: new THREE.Color('#000000'),
      transparent: true,
      opacity: strength,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  return shadow;
}

/**
 * 〈雨とカプチーノ〉umbrella figure: a dark waiting-passenger silhouette.
 * Body cone + head + tilted umbrella canopy on a stick. Pure silhouette —
 * no face, no detail, exactly how the MV stages its background crowds.
 */
export function makeUmbrellaFigure(
  color: Rep = '#131a26',
  umbrellaColor: Rep = '#1b2434',
): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = new THREE.ConeGeometry(0.22, 0.95, 8);
  bodyGeo.translate(0, 0.48, 0);
  const body = new THREE.Mesh(
    bodyGeo,
    new THREE.MeshBasicMaterial({ color }),
  );
  const headGeo = new THREE.SphereGeometry(0.13, 10, 8);
  headGeo.translate(0, 1.02, 0.03);
  const head = new THREE.Mesh(
    headGeo,
    new THREE.MeshBasicMaterial({ color }),
  );
  // Umbrella: stick tilted with the wind, canopy a flattened cone.
  const stickGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6);
  const stick = new THREE.Mesh(
    stickGeo,
    new THREE.MeshBasicMaterial({ color }),
  );
  stick.position.set(0.05, 1.35, 0);
  stick.rotation.z = -0.12;
  const canopyGeo = new THREE.ConeGeometry(0.52, 0.24, 9);
  canopyGeo.translate(0, 0.1, 0);
  const canopy = new THREE.Mesh(
    canopyGeo,
    new THREE.MeshBasicMaterial({ color: umbrellaColor }),
  );
  canopy.position.set(0.1, 1.72, 0);
  canopy.rotation.z = -0.12;
  g.add(body, head, stick, canopy);
  return g;
}

/** Simple platform bench: seat, tilted back rest, two leg blocks. */export function makeBench(color: Rep = '#4a3526'): THREE.Group {
  const g = new THREE.Group();
  const seat = boxMesh(1.5, 0.06, 0.42, color);
  seat.position.y = 0.45;
  const back = boxMesh(1.5, 0.42, 0.05, color);
  back.position.set(0, 0.72, -0.2);
  back.rotation.x = -0.14;
  const legL = boxMesh(0.08, 0.45, 0.38, color);
  legL.position.set(-0.62, 0.225, 0);
  const legR = legL.clone();
  legR.position.x = 0.62;
  g.add(seat, back, legL, legR);
  return g;
}

/** Open guitar case lying face-up (catches the rain), prologue canon prop. */
export function makeOpenCase(color: Rep = '#5a3b2a', liner: Rep = '#2a2018'): THREE.Group {
  const g = new THREE.Group();
  const base = boxMesh(0.44, 0.06, 1.06, color);
  base.position.y = 0.03;
  const linerPad = boxMesh(0.36, 0.02, 0.94, liner);
  linerPad.position.y = 0.07;
  const rimW = boxMesh(0.44, 0.07, 0.03, color);
  rimW.position.set(0, 0.075, 0.515);
  const rimE = rimW.clone();
  rimE.position.z = -0.515;
  const rimN = boxMesh(0.03, 0.07, 1.06, color);
  rimN.position.set(0.205, 0.075, 0);
  const rimS = rimN.clone();
  rimS.position.x = -0.205;
  g.add(base, linerPad, rimW, rimE, rimN, rimS);
  return g;
}

/** Two rails + sleepers merged into one mesh (dark iron/wood). */
export function makeRails(length: number = 36, color: Rep = '#20242c'): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-0.72, 0.72]) {
    const rail = new THREE.BoxGeometry(0.07, 0.09, length);
    rail.translate(x, 0.16, 0);
    parts.push(rail);
  }
  const sleeperCount = Math.floor(length / 1.6);
  for (let i = 0; i < sleeperCount; i++) {
    const s = new THREE.BoxGeometry(1.9, 0.06, 0.24);
    s.translate(0, 0.08, -length / 2 + 0.8 + i * 1.6);
    parts.push(s);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color }));
}

/**
 * Warm-glow lamp post: dark pole, HDR core sphere, additive halo shell.
 * Zero lights consumed — bloom does the work.
 */
export function makeLampPost(
  headColor: Rep = '#ffca7a',
  poleColor: Rep = '#161c24',
  glowScale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.055, 2.7, 6),
    new THREE.MeshBasicMaterial({ color: poleColor }),
  );
  pole.position.y = 1.35;
  const cap = boxMesh(0.22, 0.1, 0.22, poleColor);
  cap.position.y = 2.72;
  const coreGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(headColor).multiplyScalar(2.4) });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 2.6;
  const haloGeo = new THREE.SphereGeometry(0.55 * glowScale, 12, 10);
  const haloMat = new THREE.MeshBasicMaterial({
    color: headColor,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.y = 2.6;
  g.add(pole, cap, core, halo);
  return g;
}

/** Lone meadow tree — trunk + two blobby canopy chunks, full silhouette. */
export function makeLoneTree(
  scale = 1,
  trunkColor: Rep = '#241d18',
  canopyColor: Rep = '#15251c',
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.17, 1.8, 6),
    new THREE.MeshBasicMaterial({ color: trunkColor }),
  );
  trunk.position.y = 0.9;
  const c1Geo = new THREE.IcosahedronGeometry(1.05, 1);
  c1Geo.scale(1.2, 0.9, 1.05);
  c1Geo.translate(0, 2.25, 0);
  const c2Geo = new THREE.IcosahedronGeometry(0.75, 1);
  c2Geo.scale(1.0, 0.85, 0.95);
  c2Geo.translate(0.65, 2.85, 0.15);
  const canopyMat = new THREE.MeshBasicMaterial({ color: canopyColor });
  const c1 = new THREE.Mesh(c1Geo, canopyMat);
  const c2 = new THREE.Mesh(c2Geo, canopyMat);
  g.add(trunk, c1, c2);
  g.scale.setScalar(scale);
  return g;
}

/**
 * 森の教会 — tiny wooden chapel among the pines (canon anchor, ch2).
 * Steep gable roof, front tower + spire + small cross, warm HDR windows and
 * an oil lamp on an exterior windowsill with one warm PointLight pooling on
 * the path.
 */
export function makeChapel(): THREE.Group {
  const woodMat = new THREE.MeshBasicMaterial({ color: '#3a2f26' });
  const roofMat = new THREE.MeshBasicMaterial({ color: '#222a34' });
  const windowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffc98a').multiplyScalar(2.2),
  });

  const g = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.7, 1.5), woodMat);
  body.position.y = 0.85;

  // Steep roof prism (custom triangles).
  const ey = 1.66, ex = 1.28, ry = 2.95, zA = -0.82, zB = 0.82, gz = 0.75, gx = 1.15;
  const roofPos: number[] = [
    -ex, ey, zA, -ex, ey, zB, 0, ry, zB,
    -ex, ey, zA, 0, ry, zB, 0, ry, zA,
    ex, ey, zB, ex, ey, zA, 0, ry, zA,
    ex, ey, zB, 0, ry, zA, 0, ry, zB,
    -gx, 1.7, gz, gx, 1.7, gz, 0, ry, gz,
    gx, 1.7, -gz, -gx, 1.7, -gz, 0, ry, -gz,
  ];
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3));
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, roofMat);

  // Front tower + spire + cross.
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.9, 0.6), woodMat);
  tower.position.set(0, 1.45, 1.05);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.15, 4), roofMat);
  spire.position.set(0, 3.47, 1.05);
  spire.rotation.y = Math.PI / 4;
  const crossV = boxMesh(0.045, 0.3, 0.045, '#d8cfbe');
  crossV.position.set(0, 4.25, 1.05);
  const crossH = boxMesh(0.18, 0.045, 0.045, '#d8cfbe');
  crossH.position.set(0, 4.3, 1.05);

  // Door + windows (HDR warm).
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(0.34, 0.66),
    new THREE.MeshBasicMaterial({ color: '#191410' }),
  );
  door.position.set(0, 0.33, 1.355);
  const winGeoSide = new THREE.PlaneGeometry(0.22, 0.34);
  for (const sx of [-1, 1]) {
    for (const sz of [-0.35, 0.35]) {
      const w = new THREE.Mesh(winGeoSide, windowMat);
      w.position.set(sx * 1.156, 1.05, sz);
      w.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(w);
    }
  }
  const rose = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), windowMat);
  rose.position.set(0, 2.25, 0.756);

  // Oil lamp on an exterior windowsill + warm light pool.
  const sill = boxMesh(0.3, 0.035, 0.14, woodMat.color);
  sill.position.set(1.156, 0.86, 0.35);
  const lampBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 0.13, 6),
    new THREE.MeshBasicMaterial({ color: '#2b2320' }),
  );
  lampBody.position.set(1.156, 0.94, 0.35);
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a').multiplyScalar(2.6) }),
  );
  flame.position.set(1.156, 1.03, 0.35);
  const lampLight = new THREE.PointLight(0xffc98a, 1.6, 7, 2);
  lampLight.position.set(1.35, 1.05, 0.35);

  g.add(body, roof, tower, spire, crossV, crossH, door, rose, sill, lampBody, flame, lampLight);
  return g;
}

/**
 * Graveyard vocabulary — a wrapped bouquet laid against the chapel wall.
 * Serves her 7/22 widow-grave beat (story-bible-v2 §9 R-E1 / §4.2):
 * Gotland rose reds + immaculate white blossoms over a kraft-paper cone,
 * silhouette-first basic materials. Opaque mats → cel/outline pipeline
 * picks it up automatically via ART_V2.
 */
export function makeBouquet(scale: number = 1): THREE.Group {
  const wrapMat = new THREE.MeshBasicMaterial({ color: '#7d7259' });
  const stemMat = new THREE.MeshBasicMaterial({ color: '#26331f' });
  const roseMat = new THREE.MeshBasicMaterial({ color: '#a8524e' });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#e8e4da' });

  const g = new THREE.Group();
  const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.19, 6), wrapMat);
  wrap.position.y = 0.095;
  g.add(wrap);

  // Three leaning stems fanned from the wrap mouth, blossom on each tip,
  // plus two low filler buds so the silhouette reads as flowers, not sticks.
  const stems = [
    { x: -0.03, z: -0.015, rz: 0.24, rx: -0.08, h: 0.17 },
    { x: 0.01, z: 0.02, rz: -0.1, rx: 0.12, h: 0.2 },
    { x: 0.045, z: 0.03, rz: -0.32, rx: 0.1, h: 0.15 },
  ];
  stems.forEach((s, i) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, s.h, 5), stemMat);
    stem.position.set(s.x * 0.6, 0.17 + s.h * 0.3, s.z * 0.6);
    stem.rotation.z = s.rz;
    stem.rotation.x = s.rx;
    g.add(stem);
    const blossom = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.032, 0),
      i === 1 ? roseMat : whiteMat,
    );
    blossom.position.set(s.x * 1.35, 0.17 + s.h * 0.68, s.z * 1.35);
    g.add(blossom);
  });
  for (const [bx, bz] of [[-0.045, 0.01], [0.055, -0.02]] as const) {
    const bud = new THREE.Mesh(new THREE.IcosahedronGeometry(0.024, 0), roseMat);
    bud.position.set(bx, 0.21, bz);
    g.add(bud);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Graveyard vocabulary — votive candles on a shared dark tray. Flames use
 * the HDR warm accent (×2.6, matching the chapel lamp flame) so they stay
 * luminous through cel conversion (isEmissiveLike skips HDR mats); no
 * PointLight — the chapel lamp already owns this pool of light.
 */
export function makeCandles(count: number = 3): THREE.Group {
  const waxMat = new THREE.MeshBasicMaterial({ color: '#ded3ba' });
  const dishMat = new THREE.MeshBasicMaterial({ color: '#3a3126' });
  const flameMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd9a0').multiplyScalar(2.6),
  });

  const g = new THREE.Group();
  const tray = boxMesh(0.3, 0.02, 0.18, dishMat.color);
  tray.position.y = 0.01;
  g.add(tray);

  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1) - 0.5; // -0.5 .. 0.5
    const x = t * 0.22;
    const z = Math.abs(t) * -0.05;
    const h = 0.075 + (i % 3) * 0.018;
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.029, h, 8), waxMat);
    wax.position.set(x, 0.02 + h / 2, z);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), flameMat);
    flame.position.set(x, 0.02 + h + 0.014, z);
    g.add(wax, flame);
  }
  return g;
}

/** Blue rowboat beached far from the water (canon prop, ch3 陸地上的舟). */
export function makeRowboat(hullColor: Rep = '#31506e'): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshBasicMaterial({ color: hullColor });
  const bowlGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  bowlGeo.scale(1.4, 0.5, 0.55);
  const bowl = new THREE.Mesh(bowlGeo, hullMat);
  const rimGeo = new THREE.TorusGeometry(1, 0.045, 6, 20);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.scale(1.4, 1, 0.55);
  const rim = new THREE.Mesh(rimGeo, hullMat);
  const thwartGeo = new THREE.BoxGeometry(0.3, 0.035, 1.02);
  const t1 = new THREE.Mesh(thwartGeo, hullMat);
  t1.position.set(-0.35, 0.16, 0);
  const t2 = new THREE.Mesh(thwartGeo, hullMat);
  t2.position.set(0.38, 0.16, 0);
  // Oar leaning over the gunwale.
  const oarMat = new THREE.MeshBasicMaterial({ color: '#4a3a28' });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 5), oarMat);
  shaft.rotation.set(0.15, 0, 1.25);
  shaft.position.set(0.9, 0.32, 0.2);
  const blade = boxMesh(0.09, 0.02, 0.26, oarMat.color);
  blade.rotation.set(0.15, 0, 1.25);
  blade.position.set(1.55, 0.55, 0.2);
  g.add(bowl, rim, t1, t2, shaft, blade);
  return g;
}

/**
 * Lighthouse with a slowly rotating double beam plane pair.
 * Returns the group; register `beamPivot` rotation in the diorama updater.
 */
export function makeLighthouse(): { group: THREE.Group; beamPivot: THREE.Group } {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshBasicMaterial({ color: '#39424e' });
  const bandRed = new THREE.MeshBasicMaterial({ color: '#7c4a44' });
  const bandPale = new THREE.MeshBasicMaterial({ color: '#aab3bd' });
  const darkMat = new THREE.MeshBasicMaterial({ color: '#1a2129' });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 0.5, 10), stoneMat);
  base.position.y = 0.25;
  const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 1.1, 10), bandPale);
  seg1.position.y = 1.05;
  const band1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.55, 10), bandRed);
  band1.position.y = 1.85;
  const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 1.0, 10), bandPale);
  seg2.position.y = 2.63;
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.14, 10), darkMat);
  gallery.position.y = 3.2;
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 0.42, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#dff4ff').multiplyScalar(2.0) }),
  );
  lanternRoom.position.y = 3.48;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.5, 8), darkMat);
  cap.position.y = 3.94;

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 3.48;
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#cfeaff',
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam1 = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.55), beamMat);
  beam1.position.x = 4.5;
  const beam2 = beam1.clone();
  beam2.rotation.y = Math.PI / 2;
  beam2.position.set(0, 0, 4.5);
  beam2.rotation.y = Math.PI / 2;
  beamPivot.add(beam1, beam2);

  g.add(base, seg1, band1, seg2, gallery, lanternRoom, cap, beamPivot);
  return { group: g, beamPivot };
}

/**
 * Crenellated medieval ring-wall arc (Visby homage, ch4).
 * One merged mesh: wall segments + merlons along an arc centred on origin.
 * Angles in radians; angle 0 faces -Z (the seaward side).
 */
export function makeRingWallArc(
  radius: number,
  angleFrom: number,
  angleTo: number,
  segments = 9,
  height = 2.3,
  color: Rep = '#1b2530',
): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const step = (angleTo - angleFrom) / segments;
  const segLen = radius * step * 1.12;
  for (let i = 0; i <= segments; i++) {
    const a = angleFrom + step * i;
    const x = Math.sin(a) * radius;
    const z = -Math.cos(a) * radius;
    const wall = new THREE.BoxGeometry(segLen, height, 0.9);
    wall.rotateY(a);
    wall.translate(x, height / 2, z);
    parts.push(wall);
    if (i < segments) {
      const midA = a + step / 2;
      for (const off of [-segLen * 0.22, 0, segLen * 0.22]) {
        const m = new THREE.BoxGeometry(0.42, 0.4, 0.72);
        m.rotateY(midA);
        m.translate(Math.sin(midA) * radius + Math.cos(midA) * off, height + 0.2, -Math.cos(midA) * radius - -Math.sin(midA) * off);
        parts.push(m);
      }
    }
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ color }));
}

/**
 * Sea-gate watchtower (Snäckgärdsporten homage, ch4): fat round tower,
 * battlement ring, steep roof, dark arch opening facing +Z (the path side).
 */
export function makeGateTower(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshBasicMaterial({ color: '#233042' });
  const roofMat = new THREE.MeshBasicMaterial({ color: '#4a3336' });

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 6.4, 12), stoneMat);
  tower.position.y = 3.2;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const merlon = boxMesh(0.7, 0.5, 0.5, stoneMat.color);
    merlon.position.set(Math.sin(a) * 2.0, 6.65, Math.cos(a) * 2.0);
    merlon.rotation.y = a;
    g.add(merlon);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.7, 12), roofMat);
  roof.position.y = 7.55;
  const arch = new THREE.Mesh(
    new THREE.CircleGeometry(1.05, 18, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#05070b' }),
  );
  arch.position.set(0, 0.01, 2.315);
  g.add(tower, roof, arch);
  return g;
}

/**
 * Envelope constellation — the finale payoff image (docs/story.md §4 定稿:
 * 木箱闔上 → 星點升起連成「信封」→ 天色轉黎明).
 * Bright star nodes on the outline + faint connective lines, additive,
 * fog-disabled so it survives chapter fog at skyline distance. Size is in
 * px (sizeAttenuation off) so the shape stays legible far away.
 *
 * Returns setReveal(t): 1 = fully formed, 0 = invisible. Staging starts it
 * hidden after the chest lid closes and eases t 0→1; a rising "formation"
 * feel comes free by tweening group.position.y upward in sync.
 * setLines(t) separately brightens the connective lines (cue: FINALE_TEXT
 * index 1 「星光連成線」); lines default fully on within the reveal.
 */
export function makeEnvelopeConstellation(scale = 62): {
  group: THREE.Group;
  setReveal(t: number): void;
  setLines(t: number): void;
} {
  const g = new THREE.Group();

  // Outline nodes (x right, y up); nose of the fold points down-screen = south.
  const tl = [-0.78, 0.52] as const;
  const tr = [0.78, 0.52] as const;
  const br = [0.78, -0.55] as const;
  const bl = [-0.78, -0.55] as const;
  const c = [0, 0.04] as const; // flap tip
  const glL = [-0.39, 0.29] as const; // faint glints along the flap folds
  const glR = [0.39, 0.29] as const;

  const nodes = [tl, tr, br, bl, c, glL, glR];
  const pts = new Float32Array(nodes.length * 3);
  nodes.forEach((p, i) => {
    pts[i * 3] = p[0];
    pts[i * 3 + 1] = p[1];
    pts[i * 3 + 2] = 0;
  });
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const nodeMat = new THREE.PointsMaterial({
    color: '#e8f4ff',
    size: 3.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  g.add(new THREE.Points(nodeGeo, nodeMat));

  const edges: Array<[readonly [number, number], readonly [number, number]]> = [
    [tl, tr],
    [tr, br],
    [br, bl],
    [bl, tl],
    [tl, c],
    [c, tr],
  ];
  const lineArr = new Float32Array(edges.length * 6);
  edges.forEach(([a, b], i) => {
    lineArr.set([a[0], a[1], 0, b[0], b[1], 0], i * 6);
  });
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(lineArr, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: '#9fc8e8',
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  g.add(new THREE.LineSegments(lineGeo, lineMat));

  g.scale.setScalar(scale);

  // Reveal control for the finale staging (default: fully visible).
  // setReveal(t): whole shape (nodes + lines). setLines(t): connective-line
  // brightness only, multiplied with the global reveal — lets integration
  // brighten the 「星光連成線」 lines on FINALE_TEXT index 1 instead of at
  // first formation.
  const baseNodeOpacity = 0.95;
  const baseLineOpacity = 0.4;
  let revealK = 1;
  let lineK = 1;
  const apply = (): void => {
    nodeMat.opacity = baseNodeOpacity * revealK;
    lineMat.opacity = baseLineOpacity * revealK * lineK;
  };
  const setReveal = (t: number): void => {
    revealK = Math.min(1, Math.max(0, t));
    apply();
  };
  const setLines = (t: number): void => {
    lineK = Math.min(1, Math.max(0, t));
    apply();
  };

  return { group: g, setReveal, setLines };
}
