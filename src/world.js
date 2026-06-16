import * as THREE from 'three';
import { letterTexture, grassTexture, woodTexture, leafTexture, sandTexture, waterTexture,
         villaWallTexture, villaRoofTexture, villaFloorTexture } from './textures.js';
import { createDoor } from './door.js';

export const BLOCK = 1;
const ISLAND_RADIUS = 52;
const GRASS_RADIUS  = 55;   // grass disc
const SAND_RADIUS   = 68;   // sand ring (beach)
const WATER_Y       = -0.5; // world height of water surface

// Exported so main.js can animate the UV scroll each frame
let _waterTex = null;
let _poolWaterTex = null;
export function updateWater(dt) {
  if (_waterTex) {
    _waterTex.offset.x += dt * 0.018;
    _waterTex.offset.y += dt * 0.011;
  }
  if (_poolWaterTex) {
    _poolWaterTex.offset.x += dt * 0.012;
    _poolWaterTex.offset.y += dt * 0.008;
  }
}

export function buildWorld(scene) {
  const ground = makeGround(scene);
  const villaBlocks = buildVilla(scene);      // build villa first so trees/letters don't overlap
  // Swinging door filling the south-wall opening (z=+6, x∈[-1,1], rows 0-1)
  const door = createDoor(scene, { hingeX: -1.5, z: 6, width: 3, height: 2 });
  buildPool(scene);
  const letterBlocks = scatterLetters(scene);
  const treeColliders = buildTrees(scene);
  const eatingSpots = makeEatingSpots(scene);
  return { ground, letterBlocks, treeColliders, eatingSpots, villaBlocks, door };
}

// ── Small pool (west of the villa) ──────────────────────────────────────
function buildPool(scene) {
  const PX = -11, PZ = 1;     // pool centre — clear of the villa wall (x=-7) and the letter ring (r≥15)
  const PW = 2.6, PD = 1.9;   // half-width / half-depth of the water surface

  // Sand-colored tiled coping (raised lip around the pool)
  const coping = new THREE.Mesh(
    new THREE.BoxGeometry(PW * 2 + 0.7, 0.12, PD * 2 + 0.7),
    new THREE.MeshStandardMaterial({ color: 0xe7ded0, roughness: 0.7 })
  );
  coping.position.set(PX, 0.0, PZ);
  coping.receiveShadow = true;
  scene.add(coping);

  // Sunken basin (pale tile walls visible just below the coping)
  const basin = new THREE.Mesh(
    new THREE.BoxGeometry(PW * 2, 0.5, PD * 2),
    new THREE.MeshStandardMaterial({ color: 0xbfe3ee, roughness: 0.5 })
  );
  basin.position.set(PX, -0.25, PZ);
  scene.add(basin);

  // Animated water surface, reusing the ocean's water texture at a smaller tile scale
  _poolWaterTex = waterTexture();
  _poolWaterTex.repeat.set(4, 3);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(PW * 2 - 0.25, PD * 2 - 0.25),
    new THREE.MeshStandardMaterial({
      map: _poolWaterTex, color: 0x39b8d6, roughness: 0.08, metalness: 0.15,
      transparent: true, opacity: 0.9,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(PX, -0.06, PZ);
  scene.add(water);

  // Two small entry steps on the south edge
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xe7ded0, roughness: 0.7 });
  for (let i = 0; i < 2; i++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.5), stepMat);
    step.position.set(PX, -0.06 - i * 0.18, PZ + PD - 0.3 - i * 0.45);
    step.receiveShadow = true;
    scene.add(step);
  }
}

function makeGround(scene) {
  // ── Water (large plane behind everything) ─────────────────────────────
  _waterTex = waterTexture();
  _waterTex.repeat.set(100, 100);
  const waterGeo = new THREE.PlaneGeometry(1200, 1200);
  const waterMat = new THREE.MeshStandardMaterial({
    map: _waterTex,
    color: 0x29b6d8,
    roughness: 0.08,
    metalness: 0.15,
    transparent: true,
    opacity: 0.88,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = WATER_Y;
  scene.add(waterMesh);

  // ── Sand disc (beach ring visible beyond grass) ────────────────────────
  const sandTex = sandTexture();
  sandTex.repeat.set(22, 22);
  sandTex.repeat.set(45, 45);
  const sandGeo = new THREE.CircleGeometry(SAND_RADIUS, 72);
  const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1.0 });
  const sandMesh = new THREE.Mesh(sandGeo, sandMat);
  sandMesh.rotation.x = -Math.PI / 2;
  sandMesh.position.y = -0.02;
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);

  // ── Grass disc (island interior) ───────────────────────────────────────
  const tex = grassTexture();
  tex.repeat.set(GRASS_RADIUS * 2, GRASS_RADIUS * 2);
  const geo = new THREE.CircleGeometry(GRASS_RADIUS, 72);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.receiveShadow = true;
  mesh.userData.isGround = true;
  scene.add(mesh);
  return mesh;
}

// ── Eating spots ─────────────────────────────────────────────────────────

function makeEatingSpots(scene) {
  const spots = [];

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.9 });
  const flowerColors = [0xff6b6b, 0xffd93d, 0x74d7ff, 0xff9ff3, 0xa8f0cf, 0xffa97a];
  const stemGeo  = new THREE.BoxGeometry(0.07, 0.24, 0.07);
  const petalGeo = new THREE.BoxGeometry(0.24, 0.09, 0.24);

  // 8 flower patches scattered across the island
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.4;
    const r  = 4 + Math.random() * 20;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;

    for (let j = 0; j < 5; j++) {
      const ox = (Math.random() - 0.5) * 1.2;
      const oz = (Math.random() - 0.5) * 1.2;
      const color = flowerColors[(i * 3 + j) % flowerColors.length];
      const petalMat = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });

      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(cx + ox, 0.12, cz + oz);
      stem.castShadow = true;
      scene.add(stem);

      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(cx + ox, 0.29, cz + oz);
      petal.castShadow = true;
      scene.add(petal);
    }
    spots.push(new THREE.Vector3(cx, 0, cz));
  }

  // 4 hay bales (food for donkeys / unicorns / bambi)
  const hayColors = [0xdaa520, 0xc8941a, 0xb88010];
  const hayGeos   = [
    new THREE.BoxGeometry(0.64, 0.46, 0.46),
    new THREE.BoxGeometry(0.52, 0.38, 0.36),
    new THREE.BoxGeometry(0.30, 0.24, 0.22),
  ];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 1.1;
    const r  = 6 + Math.random() * 18;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    let y = 0.23;
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(hayGeos[k],
        new THREE.MeshStandardMaterial({ color: hayColors[k], roughness: 0.92 }));
      m.position.set(cx, y, cz);
      m.castShadow = true;
      scene.add(m);
      y += 0.30 - k * 0.06;
    }
    spots.push(new THREE.Vector3(cx, 0, cz));
  }

  return spots;
}

// ── Villa ─────────────────────────────────────────────────────────────────

/**
 * Builds an enterable villa centered at the world origin.
 * Returns an array of wall Meshes that must be passed to the collision system.
 *
 * Layout  W=7 (x: -7..+7, 15 wide)  D=6 (z: -6..+6, 13 deep)  H=5 (wall rows)
 * Roof:   gabled, RISE=4 blocks, ridge runs E-W at z=0, y=H+RISE=9
 * Door:   south wall (z=+6), x=-1..+1, rows 0-1 open  (player height 1.6 fits)
 */
function buildVilla(scene) {
  const W = 7, D = 6, H = 5, RISE = 4;
  const wallBlocks = [];

  // Shared 1×1×1 geometry; white painted wall material (no texture — clean look)
  const geo     = new THREE.BoxGeometry(1, 1, 1);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.88 });

  function addBlock(x, yRow, z) {
    const m = new THREE.Mesh(geo, wallMat);
    m.position.set(x, yRow + 0.5, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    wallBlocks.push(m);
  }

  // Decorative / furniture box — y is the BOTTOM face so callers can say "y=0" for floor level
  function deco(w, h, d, color, x, y, z, rough = 0.82, extras = {}) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: rough, ...extras })
    );
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  // ── Walls ─────────────────────────────────────────────────────────────

  // South (z=+D): door at |x|≤1, rows 0-1
  for (let x = -W; x <= W; x++)
    for (let y = 0; y < H; y++) {
      if (Math.abs(x) <= 1 && y < 2) continue;
      addBlock(x, y, D);
    }

  // North (z=-D): two windows at |x|∈[3,4], rows 1-2
  for (let x = -W; x <= W; x++)
    for (let y = 0; y < H; y++) {
      if (Math.abs(x) >= 3 && Math.abs(x) <= 4 && y >= 1 && y <= 2) continue;
      addBlock(x, y, -D);
    }

  // East (x=+W) and West (x=-W): window at |z|≤1, rows 1-2
  for (let z = -(D - 1); z <= D - 1; z++)
    for (let y = 0; y < H; y++) {
      const isWin = Math.abs(z) <= 1 && y >= 1 && y <= 2;
      if (!isWin) { addBlock(W, y, z); addBlock(-W, y, z); }
    }

  // ── Gabled end fills (triangular section above H at x=±W) ─────────────
  // Roof height at each z: H + RISE*(1 - |z|/D)
  for (let z = -(D - 1); z <= D - 1; z++) {
    const roofH = H + RISE * (1 - Math.abs(z) / D);
    for (let r = H; r < H + RISE; r++)
      if (r + 0.5 < roofH) { addBlock(W, r, z); addBlock(-W, r, z); }
  }

  // ── Glass windows ──────────────────────────────────────────────────────
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa8d8f8, transparent: true, opacity: 0.28,
    roughness: 0.0, metalness: 0.55, side: THREE.DoubleSide,
  });
  function glass(w, h, d, x, y, z) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
    g.position.set(x, y, z);
    scene.add(g);
  }
  glass(2, 2, 0.07, -3.5, 2.0, -D);   // north-left window
  glass(2, 2, 0.07,  3.5, 2.0, -D);   // north-right window
  glass(0.07, 2, 3,  W, 2.0, 0);      // east window
  glass(0.07, 2, 3, -W, 2.0, 0);      // west window

  // ── Pitched terracotta roof (two tilted panels + ridge beam) ───────────
  const roofTex = villaRoofTexture();
  roofTex.repeat.set(7, 2);
  const roofMat  = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.82, side: THREE.DoubleSide });
  const angle    = Math.atan2(RISE, D);           // ≈ 33.7°
  const slopeLen = Math.sqrt(D * D + RISE * RISE); // ≈ 7.21
  const yMid     = H + RISE / 2;                   // y-midpoint of each slope face

  // South slope: centre at (0, yMid, D/2), tilted so south eave (z=+D) is lower
  const sSlope = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 2.6, 0.44, slopeLen), roofMat);
  sSlope.rotation.x =  angle;
  sSlope.position.set(0, yMid, D / 2);
  sSlope.castShadow = true;
  scene.add(sSlope);

  // North slope
  const nSlope = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 2.6, 0.44, slopeLen), roofMat);
  nSlope.rotation.x = -angle;
  nSlope.position.set(0, yMid, -D / 2);
  nSlope.castShadow = true;
  scene.add(nSlope);

  // Ridge beam (dark terracotta cap at peak)
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(W * 2 + 3.0, 0.46, 0.78),
    new THREE.MeshStandardMaterial({ color: 0x7a2c10, roughness: 0.78 })
  );
  ridge.position.set(0, H + RISE + 0.23, 0);
  ridge.castShadow = true;
  scene.add(ridge);

  // ── Entrance columns (outside south wall, flanking door) ──────────────
  const colMat = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.55 });
  const colGeo = new THREE.BoxGeometry(0.65, 1, 0.65);
  for (const cx of [-3, 3]) {
    for (let y = 0; y <= H + 2; y++) {
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(cx, y + 0.5, D + 1);
      col.castShadow = true;
      scene.add(col);
      wallBlocks.push(col);       // solid collision
    }
    // Column capital
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.92), colMat);
    cap.position.set(cx, H + 3 + 0.11, D + 1);
    scene.add(cap);
  }

  // ── Cornice band ───────────────────────────────────────────────────────
  const corn = new THREE.Mesh(
    new THREE.BoxGeometry(W * 2 + 1.9, 0.36, D * 2 + 1.9),
    new THREE.MeshStandardMaterial({ color: 0xe0d4c2, roughness: 0.65 })
  );
  corn.position.set(0, H - 0.18, 0);
  scene.add(corn);

  // ── Chimney stack (north gable exterior, above roof) ──────────────────
  const chimMat = new THREE.MeshStandardMaterial({ color: 0xb07850, roughness: 0.9 });
  for (let yc = H; yc <= H + RISE + 2; yc++) {
    const ch = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), chimMat);
    ch.position.set(0, yc + 0.5, -D);
    ch.castShadow = true;
    scene.add(ch);
  }

  // ── Marble interior floor ──────────────────────────────────────────────
  const floorTex = villaFloorTexture();
  floorTex.repeat.set(4, 6);  // ~16 oak planks running north-south across the room
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 2 - 1, D * 2 - 1),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0 })
  );
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0.02, 0);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // ── Stone approach path ────────────────────────────────────────────────
  const pathMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 10),
    new THREE.MeshStandardMaterial({ color: 0xcbbfa8, roughness: 0.92 })
  );
  pathMesh.rotation.x = -Math.PI / 2;
  pathMesh.position.set(0, 0.015, D + 5);
  pathMesh.receiveShadow = true;
  scene.add(pathMesh);

  // ══ Interior furnishings ═══════════════════════════════════════════════

  // ── Dining table (centre-south half) ──────────────────────────────────
  const TZ = 2.5;
  deco(3.0, 0.10, 1.4, 0x8b5e3c,  0,    0.88, TZ);       // tabletop
  for (const [lx, lz] of [[-1.3, TZ-0.55],[1.3, TZ-0.55],[-1.3, TZ+0.55],[1.3, TZ+0.55]])
    deco(0.12, 0.88, 0.12, 0x6b4226, lx, 0, lz);          // legs

  // Chairs: seat + directional back + 4 legs
  function chair(cx, cz, dirX, dirZ) {
    const sc = 0x5a7a5a, wc = 0x6b4226;
    deco(0.62, 0.07, 0.58, sc, cx, 0.50, cz);  // seat
    if (dirZ !== 0)
      deco(0.62, 0.52, 0.07, sc, cx, 0.57, cz + dirZ * 0.29); // N/S back
    else
      deco(0.07, 0.52, 0.58, sc, cx + dirX * 0.29, 0.57, cz); // E/W back
    for (const [ox, oz] of [[-0.24,-0.24],[0.24,-0.24],[-0.24,0.24],[0.24,0.24]])
      deco(0.07, 0.50, 0.07, wc, cx + ox, 0, cz + oz);
  }
  chair( 0,     TZ - 1.1,  0, -1);   // south chair, back faces south
  chair( 0,     TZ + 1.1,  0,  1);   // north chair, back faces north
  chair(-1.85,  TZ,        -1,  0);   // west chair,  back faces west
  chair( 1.85,  TZ,         1,  0);   // east chair,  back faces east

  // ── Chandelier above dining table ──────────────────────────────────────
  const chand = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.24, 1.4),
    new THREE.MeshStandardMaterial({
      color: 0xffd700, emissive: 0xffbb00, emissiveIntensity: 0.50,
      metalness: 0.88, roughness: 0.12,
    })
  );
  chand.position.set(0, H - 0.70, TZ);
  scene.add(chand);
  // Thin chain from ceiling to chandelier
  const chain = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, H - 0.82, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xc8a000, metalness: 0.92, roughness: 0.22 })
  );
  chain.position.set(0, H - 0.82 - (H - 0.82) / 2, TZ);
  scene.add(chain);
  // Real light source so the chandelier actually brightens the room
  const chandLight = new THREE.PointLight(0xffd27a, 1.4, 11, 2);
  chandLight.position.set(0, H - 0.85, TZ);
  scene.add(chandLight);

  // ── Fireplace (centre of north wall) ──────────────────────────────────
  const FZ = -D + 0.38;
  deco(0.52, 2.4, 0.44, 0x8a8070,  -1.30, 0, FZ);          // left pillar
  deco(0.52, 2.4, 0.44, 0x8a8070,   1.30, 0, FZ);          // right pillar
  deco(3.20, 0.22, 0.52, 0x8a8070,  0,  2.4, FZ - 0.04);   // mantel shelf
  deco(1.60, 1.60, 0.18, 0x1a0e08,  0,  0,   FZ);          // firebox recess
  // Outer flame
  const fl1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xff5500, emissive: 0xff2200, emissiveIntensity: 1.2, roughness: 0.5 }));
  fl1.position.set(0, 0.45 + 0.04, FZ + 0.02);
  scene.add(fl1);
  // Inner flame (brighter yellow core)
  const fl2 = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.55, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xffdd00, emissive: 0xffcc00, emissiveIntensity: 1.6, roughness: 0.4 }));
  fl2.position.set(0, 0.275 + 0.12, FZ + 0.04);
  scene.add(fl2);
  // Warm flicker-toned light source from the firebox
  const fireLight = new THREE.PointLight(0xff7a33, 0.9, 7, 2);
  fireLight.position.set(0, 0.6, FZ + 0.6);
  scene.add(fireLight);
  // Decorative items on mantel shelf
  deco(0.22, 0.42, 0.22, 0x8fbccc, -0.9, 2.62, FZ - 0.2, 0.1);  // blue vase left
  deco(0.22, 0.42, 0.22, 0x8fbccc,  0.9, 2.62, FZ - 0.2, 0.1);  // blue vase right
  deco(0.5, 0.08, 0.5, 0x555555, 0, 2.62, FZ - 0.1, 0.5);        // framed picture placeholder

  // ── Bookshelves (west interior wall) ──────────────────────────────────
  const SZ = -1.5;   // shelf z-centre
  deco(0.34, 2.2, 2.0, 0x7b5c3c, -(W - 1.18), 0, SZ);     // shelf frame
  const bookCols = [0xff6b6b,0x4fc3f7,0x81c784,0xffb74d,0xba68c8,0xe57373,0x4db6ac,0xff9aa2];
  let bci = 0;
  for (let row = 0; row < 3; row++) {
    for (let bi = 0; bi < 4; bi++) {
      const bz  = SZ - 0.82 + bi * 0.44;
      const byt = 0.22 + row * 0.70;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.58, 0.20),
        new THREE.MeshStandardMaterial({ color: bookCols[bci++ % bookCols.length], roughness: 0.88 })
      );
      book.position.set(-(W - 1.62), byt + 0.29, bz);
      book.castShadow = true;
      scene.add(book);
    }
  }

  // ── Bed with nightstand + night lamp (north end of west wall) ──────────
  const BZ = -D + 1.6;   // bed centre z, tucked in the NW corner away from the window/bookshelf
  const bedX = -(W - 1.7);
  deco(1.3, 0.34, 2.0, 0x6b4226, bedX, 0,    BZ);             // bed frame/base
  deco(1.16, 0.20, 1.86, 0xf5f0e6, bedX, 0.34, BZ);           // mattress
  deco(1.16, 0.14, 0.42, 0x6fa8dc, bedX, 0.54, BZ + 0.55);    // blanket (foot end)
  deco(1.16, 0.06, 1.0,  0xfafafa, bedX, 0.54, BZ - 0.30);    // top sheet (head end, under pillow)
  deco(0.9,  0.16, 0.4,  0xff9aa2, bedX, 0.60, BZ - 0.75);    // pillow
  // Headboard (against the wall, at the head/-z end of the bed)
  deco(1.3, 0.62, 0.12, 0x6b4226, bedX, 0.34, BZ - 1.06);

  // Nightstand + lamp, beside the bed (toward the room, +z side)
  const nsX = bedX, nsZ = BZ + 1.25;
  deco(0.46, 0.46, 0.46, 0x7b5c3c, nsX, 0, nsZ);              // nightstand box
  deco(0.10, 0.05, 0.10, 0x333333, nsX, 0.46, nsZ);           // lamp base
  deco(0.035, 0.30, 0.035, 0xdddddd, nsX, 0.51, nsZ);         // lamp pole
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.20, 0.22, 12, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0xfff3c4, emissive: 0xffdd88, emissiveIntensity: 0.65,
      roughness: 0.5, side: THREE.DoubleSide,
    })
  );
  shade.position.set(nsX, 0.46 + 0.30 + 0.12, nsZ);
  scene.add(shade);
  const lampLight = new THREE.PointLight(0xffdd99, 1.0, 5, 2);
  lampLight.position.set(nsX, 0.46 + 0.30 + 0.05, nsZ);
  scene.add(lampLight);

  // ── TV + media console (east interior wall, south of the window) ──────
  const tvZ = 3.1;
  const tvFaceX = W - 1.18;   // matches the bookshelf's offset from the wall, mirrored
  deco(0.42, 0.58, 1.7, 0x5a4530, tvFaceX, 0, tvZ);           // low wooden console
  const tvScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.95, 1.62),
    new THREE.MeshStandardMaterial({
      color: 0x10151a, roughness: 0.25, metalness: 0.4,
      emissive: 0x1c4060, emissiveIntensity: 0.45,
    })
  );
  tvScreen.position.set(tvFaceX - 0.34, 1.10, tvZ);
  tvScreen.castShadow = true;
  scene.add(tvScreen);
  deco(0.04, 1.03, 1.70, 0x161616, tvFaceX - 0.30, 0.62, tvZ); // thin black bezel/frame

  // ── Potted plants (SW and SE inside corners) ───────────────────────────
  function plant(px, pz) {
    deco(0.48, 0.48, 0.48, 0x9c6530,  px, 0,    pz);  // terracotta pot
    deco(0.62, 0.66, 0.62, 0x3a8a2a,  px, 0.50, pz);  // lower foliage
    deco(0.44, 0.54, 0.44, 0x2e7e20,  px, 1.16, pz);  // upper foliage
    deco(0.22, 0.16, 0.22, 0xff80aa,  px, 1.70, pz);  // flower
  }
  plant(-(W - 1.2), D - 1.2);   // SW corner
  plant(  W - 1.2,  D - 1.2);   // SE corner

  return wallBlocks;
}

function scatterLetters(scene) {
  const blocks = [];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const positions = positionRing(letters.length);

  for (let i = 0; i < letters.length; i++) {
    const letter = letters[i];
    const [x, z] = positions[i];
    const block = makeLetterBlock(letter);
    block.position.set(x, BLOCK / 2, z);
    block.userData.letter = letter;
    block.userData.homePos = block.position.clone();
    scene.add(block);
    blocks.push(block);
  }
  return blocks;
}

function positionRing(count) {
  // Golden-angle spiral — places blocks evenly across the whole island area
  // (like a sunflower seed pattern), so no letter is bunched at the centre
  // or hidden at the very edge.
  const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // ≈ 137.5°
  return Array.from({ length: count }, (_, i) => {
    const t      = (i + 0.5) / count;
    const radius = 15 + (ISLAND_RADIUS - 17) * Math.sqrt(t); // inner 15 keeps blocks outside villa
    const angle  = i * GOLDEN;
    return [Math.round(Math.cos(angle) * radius) + 0.5,
            Math.round(Math.sin(angle) * radius) + 0.5];
  });
}

function makeLetterBlock(letter) {
  const tex = letterTexture(letter);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0.05 });
  const geo = new THREE.BoxGeometry(BLOCK, BLOCK, BLOCK);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ── Trees ─────────────────────────────────────────────────────────────────

function buildTrees(scene) {
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const count = 22;
  const colliders = [];
  for (let i = 0; i < count; i++) {
    const angle  = i * GOLDEN + Math.PI * 0.6;
    const t      = (i + 0.5) / count;
    const radius = 15 + (ISLAND_RADIUS - 17) * Math.sqrt(t);
    const x = Math.round(Math.cos(angle) * radius);
    const z = Math.round(Math.sin(angle) * radius);
    const h = 4 + (i % 2);
    buildTree(scene, x, z, h);
    // One collider per trunk — XZ circle, radius = half block width
    colliders.push({ position: new THREE.Vector3(x, 0, z), radius: 0.52 });
  }
  return colliders;
}

function buildTree(scene, x, z, trunkHeight) {
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), roughness: 0.85 });
  const geo1 = new THREE.BoxGeometry(BLOCK, BLOCK, BLOCK);

  // Trunk
  for (let y = 0; y < trunkHeight; y++) {
    const mesh = new THREE.Mesh(geo1, woodMat);
    mesh.position.set(x, y + 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Canopy — Minecraft oak style, pink leaves
  // Layer layout relative to top-of-trunk Y:
  const topY = trunkHeight - 0.5; // top trunk block centre
  const canopy = [
    { dy: 0,  offsets: ring5x5() }, // same level as top trunk
    { dy: 1,  offsets: ring5x5() }, // one above
    { dy: 2,  offsets: grid3x3() }, // 3×3
    { dy: 3,  offsets: grid3x3() }, // cap
  ];

  for (const { dy, offsets } of canopy) {
    for (const [ox, oz] of offsets) {
      const mesh = new THREE.Mesh(geo1, leafMat);
      mesh.position.set(x + ox, topY + dy, z + oz);
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}

/** 5×5 grid minus the 4 outer corners (21 blocks) */
function ring5x5() {
  const out = [];
  for (let ox = -2; ox <= 2; ox++)
    for (let oz = -2; oz <= 2; oz++)
      if (!(Math.abs(ox) === 2 && Math.abs(oz) === 2))
        out.push([ox, oz]);
  return out;
}

/** Simple 3×3 grid (9 blocks) */
function grid3x3() {
  const out = [];
  for (let ox = -1; ox <= 1; ox++)
    for (let oz = -1; oz <= 1; oz++)
      out.push([ox, oz]);
  return out;
}

// ── Blocks ────────────────────────────────────────────────────────────────

export function respawnBlock(scene, block) {
  block.visible = true;
  block.scale.set(0.05, 0.05, 0.05);
  const target = 1;
  const start = performance.now();
  const tween = () => {
    const t = Math.min(1, (performance.now() - start) / 350);
    const ease = 1 - Math.pow(1 - t, 3);
    const s = 0.05 + (target - 0.05) * ease;
    block.scale.set(s, s, s);
    if (t < 1) requestAnimationFrame(tween);
  };
  tween();
}
