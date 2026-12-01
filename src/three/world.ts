import * as THREE from 'three';
import { Rng } from '../rng';
import { Avatar } from './avatar';

/**
 * Costruzione dell'isola. Tutto è fatto di blocchi allineati agli assi:
 * le collisioni sono semplici scatole (Box3), come nei giochi a mattoncini.
 *
 *            CASTELLO (nord, z < -54)
 *                 │ ponte + portale
 *   collina   VILLAGGIO (centro)  ── ponte rotto ──  FORESTA (est, x > 52)
 */

export interface Chest { id: string; pos: THREE.Vector3; tags: string[]; group: THREE.Group; lid: THREE.Group }
export interface Crystal { id: string; pos: THREE.Vector3; mesh: THREE.Mesh }
export interface Npc { id: string; name: string; pos: THREE.Vector3; avatar: Avatar; mark: THREE.Sprite; tag: THREE.Sprite }
export interface Flower { id: string; pos: THREE.Vector3; group: THREE.Group }
export interface Ring { pos: THREE.Vector3; mesh: THREE.Mesh }
/** Capitolo 2: l'Isola dei Venti, a sud */
export interface South {
  bridge: { mesh: THREE.Mesh; box: THREE.Box3 };
  shells: Flower[];
  hideSpots: THREE.Vector3[];
  fishSpot: THREE.Vector3;
  fish: THREE.Group;
  fence: THREE.Group[]; // due metà del recinto
  parcel: THREE.Group;
  ball: THREE.Group;
  ballHome: THREE.Vector3;
  beacon: THREE.Mesh;
  blades: THREE.Group;
  golem: THREE.Group;
}

export interface World {
  colliders: THREE.Box3[];
  camBlockers: THREE.Box3[];
  bridge: { mesh: THREE.Mesh; box: THREE.Box3 }[];
  gate: { door: THREE.Mesh; box: THREE.Box3; seals: THREE.Mesh[] };
  boss: THREE.Group;
  cat: THREE.Group;
  flowers: Flower[];
  lamp: THREE.Mesh;
  rings: Ring[];
  south: South;
  points: Record<string, THREE.Vector3>;
  chests: Chest[];
  crystals: Crystal[];
  coins: THREE.Vector3[];
  npcs: Npc[];
  update(t: number): void;
}

const COL = {
  grass: 0x5cbf4a, grassDark: 0x3f9a3a, sand: 0xf1d98a, dirt: 0x9a6a3e, stone: 0x9a9aa6, stoneDark: 0x6d6d7a,
  wood: 0x8a5a32, plank: 0xc08a50, leaf: 0x3fae46, leafDark: 0x2c8a3a, water: 0x3aa7e8, red: 0xe0453c,
  blue: 0x3d7ee0, yellow: 0xffc928, white: 0xf4f4f0, purple: 0x8a5ad8, castle: 0xb8b8c4
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: number, opts: { emissive?: number; tex?: THREE.Texture } = {}) {
  const key = `${color}-${opts.emissive ?? 0}-${opts.tex?.uuid ?? ''}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.02, emissive: opts.emissive ?? 0, map: opts.tex ?? null });
    matCache.set(key, m);
  }
  return m;
}

let studBase: HTMLCanvasElement | null = null;
/** texture "a bottoncini" per i prati, ripetuta in base alla dimensione del blocco */
function studs(w: number, d: number): THREE.Texture {
  if (!studBase) {
    studBase = document.createElement('canvas');
    studBase.width = studBase.height = 32;
    const g = studBase.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = 'rgba(0,0,0,.07)';
    g.beginPath();
    g.arc(17, 17, 9, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.beginPath();
    g.arc(15, 15, 8, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,.05)';
    g.strokeRect(0.5, 0.5, 31, 31);
  }
  const t = new THREE.CanvasTexture(studBase);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(w / 2, d / 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function label(text: string, color = '#ffffff', size = 1): THREE.Sprite {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  g.font = 'bold 44px system-ui, sans-serif';
  const w = Math.ceil(g.measureText(text).width) + 36;
  c.width = w;
  c.height = 64;
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillStyle = 'rgba(0,0,0,.45)';
  g.beginPath();
  g.roundRect(0, 0, w, 64, 18);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true }));
  s.scale.set((w / 64) * 0.6 * size, 0.6 * size, 1);
  return s;
}

export function buildWorld(scene: THREE.Scene): World {
  const rng = new Rng(2026);
  const colliders: THREE.Box3[] = [];
  const leaves: THREE.Box3[] = [];
  const animated: ((t: number) => void)[] = [];

  /** blocco con collisione; (x, z) = centro, y0 = base */
  const solid = (w: number, h: number, d: number, x: number, y0: number, z: number, m: THREE.Material, collide = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y0 + h / 2, z);
    mesh.castShadow = h > 0.3;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (collide) colliders.push(new THREE.Box3(new THREE.Vector3(x - w / 2, y0, z - d / 2), new THREE.Vector3(x + w / 2, y0 + h, z + d / 2)));
    return mesh;
  };
  const deco = (w: number, h: number, d: number, x: number, y0: number, z: number, m: THREE.Material) => solid(w, h, d, x, y0, z, m, false);
  const ground = (x0: number, x1: number, z0: number, z1: number, color: number) => {
    const w = x1 - x0, d = z1 - z0;
    solid(w, 4, d, (x0 + x1) / 2, -4, (z0 + z1) / 2, [
      mat(COL.dirt), mat(COL.dirt), mat(color, { tex: studs(w, d) }), mat(COL.dirt), mat(COL.dirt), mat(COL.dirt)
    ] as unknown as THREE.Material);
    // bordo di sabbia
    for (const [w2, d2, x, z] of [[w + 3, 1.5, (x0 + x1) / 2, z0 - 0.75], [w + 3, 1.5, (x0 + x1) / 2, z1 + 0.75], [1.5, d, x0 - 0.75, (z0 + z1) / 2], [1.5, d, x1 + 0.75, (z0 + z1) / 2]] as const)
      solid(w2, 3.6, d2, x, -4, z, mat(COL.sand));
  };
  const tree = (x: number, z: number, dark = false) => {
    const h = rng.int(3, 4);
    solid(0.9, h, 0.9, x, 0, z, mat(COL.wood));
    const lm = mat(dark ? COL.leafDark : COL.leaf);
    deco(3.4, 2.4, 3.4, x, h - 0.4, z, lm);
    deco(2.2, 1.2, 2.2, x, h + 2, z, lm);
    leaves.push(new THREE.Box3(new THREE.Vector3(x - 1.7, h - 0.4, z - 1.7), new THREE.Vector3(x + 1.7, h + 3.2, z + 1.7)));
  };
  const house = (x: number, z: number, wall: number, roof: number, rot = 0) => {
    solid(6, 4, 6, x, 0, z, mat(wall));
    const r = new THREE.Mesh(new THREE.ConeGeometry(5, 2.6, 4), mat(roof));
    r.position.set(x, 5.3, z);
    r.rotation.y = Math.PI / 4;
    r.castShadow = true;
    scene.add(r);
    const door = deco(1.4, 2.4, 0.15, x + Math.sin(rot) * 3.05, 0, z + Math.cos(rot) * 3.05, mat(COL.wood));
    door.rotation.y = rot;
    const win = deco(1.2, 1.1, 0.12, x + 1.8, 1.6, z + 3.04, mat(0xbfe8ff, { emissive: 0x1a3040 }));
    win.visible = rot === 0;
  };

  // ── acqua e cielo
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(800, 800),
    new THREE.MeshStandardMaterial({ color: COL.water, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.88 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.9;
  water.receiveShadow = true;
  scene.add(water);
  animated.push((t) => (water.position.y = -0.9 + Math.sin(t * 0.8) * 0.06));

  // ── isola principale
  ground(-40, 40, -40, 40, COL.grass);
  deco(14, 0.08, 14, 0, 0, 0, mat(COL.stone));
  for (let x = 7; x < 40; x += 2) deco(1.9, 0.06, 3, x + 0.5, 0, 0, mat(0xd8c8a0)); // sentiero verso il ponte
  for (let z = -7; z > -40; z -= 2) deco(3, 0.06, 1.9, 0, 0, z - 0.5, mat(0xd8c8a0)); // sentiero verso il castello
  // fontana
  solid(4, 0.8, 4, 0, 0, -1, mat(COL.stone));
  deco(3.2, 0.1, 3.2, 0, 0.75, -1, mat(COL.water, { emissive: 0x0a3050 }));
  solid(0.8, 2.2, 0.8, 0, 0.8, -1, mat(COL.stone));
  house(-13, 9, COL.white, COL.red);
  house(13, 10, 0xffe0a8, COL.blue);
  house(-14, -10, 0xd8f0d0, 0x8a4ad8);
  // banco del negozio
  solid(4, 1.1, 1.4, 8, 0, -6, mat(COL.plank));
  for (const dx of [-1.8, 1.8]) deco(0.25, 3.2, 0.25, 8 + dx, 0, -6.6, mat(COL.wood));
  const awning = deco(4.6, 0.25, 2.4, 8, 3.2, -6.2, mat(COL.red));
  awning.rotation.x = -0.15;
  // collina a gradoni con forziere in cima
  const hill: [number, number, number][] = [[14, 0, 0], [10, 1.5, 0], [7, 3, 1], [4, 4.5, 2]];
  hill.forEach(([s, y, o]) => solid(s, 1.5, s, -28 + o, y, -26 + o, [mat(COL.dirt), mat(COL.dirt), mat(COL.grass, { tex: studs(s, s) }), mat(COL.dirt), mat(COL.dirt), mat(COL.dirt)] as unknown as THREE.Material));
  // alberi e rocce
  const free = (x: number, z: number) =>
    Math.hypot(x, z) > 17 && Math.abs(z) > 3 && Math.abs(x) > 3 && !(x < -18 && z < -16) &&
    Math.hypot(x - 30, z + 28) > 7 && !(x > -25 && x < -16 && z > -9 && z < 0); // faro e torre di casse
  for (let i = 0; i < 40; i++) {
    const x = rng.int(-37, 37), z = rng.int(-37, 37);
    if (free(x, z)) tree(x, z);
  }
  for (let i = 0; i < 10; i++) {
    const x = rng.int(-36, 36), z = rng.int(-36, 36);
    if (free(x, z)) solid(rng.int(1, 2), 1, rng.int(1, 2), x, 0, z, mat(COL.stone));
  }

  // ── ponte est (si costruisce con Beppe)
  for (const z of [-2.2, 2.2]) for (const x of [40.5, 51.5]) deco(0.4, 1.6, 0.4, x, -1.2, z, mat(COL.wood));
  const bridge = [44, 49].map((cx, i) => {
    const w = i === 0 ? 7 : 5;
    const x = i === 0 ? 43.5 : 49.5;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, 4), mat(COL.plank));
    mesh.position.set(x, -0.2, 0);
    mesh.castShadow = mesh.receiveShadow = true;
    void cx;
    return { mesh, box: new THREE.Box3(new THREE.Vector3(x - w / 2, -0.4, -2), new THREE.Vector3(x + w / 2, 0, 2)) };
  });

  // ── foresta (est)
  ground(52, 104, -26, 26, COL.grassDark);
  for (let i = 0; i < 70; i++) {
    const x = rng.int(55, 101), z = rng.int(-23, 23);
    const inParkour = x > 66 && x < 88 && z > -15 && z < 8;
    const nearSpot = Math.hypot(x - 56, z + 5) < 3.5 || [[58, -12], [64, 16], [72, 22], [90, -12], [99, 8], [86, 18], [94, -4]].some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 1.8);
    if (nearSpot) continue;
    if (!inParkour && Math.abs(z) > 2.5) tree(x, z, true);
  }
  const plats: [number, number, number][] = [[69, 1.2, -6], [72, 2.4, -10], [76.5, 3.6, -12], [81, 4.8, -10.5], [84, 6, -6.5], [84.5, 7.2, -2], [81.5, 8.4, 2], [77, 9.6, 3.5]];
  const platCols = [COL.red, COL.yellow, COL.blue, 0x3fcf6a, COL.purple, 0xff8a3c, COL.red, COL.yellow];
  plats.forEach(([x, y, z], i) => solid(3.2, 0.5, 3.2, x, y - 0.5, z, mat(platCols[i])));
  solid(2, 9.6, 2, 77, 0, 3.5, mat(COL.stoneDark)); // colonna sotto l'ultima
  solid(1.2, 1.2, 1.2, 66, 0, -4, mat(COL.yellow)); // gradino iniziale

  // ── castello (nord) e portale
  ground(-26, 26, -104, -54, COL.grass);
  solid(5, 0.4, 14, 0, -0.4, -47, mat(COL.stone)); // ponte nord
  for (const x of [-2.7, 2.7]) {
    deco(0.3, 1, 14.6, x, 0, -46.7, mat(COL.stoneDark)); // parapetto
    colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.15, -1, -54), new THREE.Vector3(x + 0.15, 9, -39.4))); // muro invisibile
  }
  solid(2.2, 7, 2.2, -3.6, 0, -39, mat(COL.stoneDark));
  solid(2.2, 7, 2.2, 3.6, 0, -39, mat(COL.stoneDark));
  deco(9.4, 1.6, 2.4, 0, 7, -39, mat(COL.stoneDark));
  const door = new THREE.Mesh(new THREE.BoxGeometry(5, 7, 0.8), mat(COL.purple, { emissive: 0x2a1050 }));
  door.position.set(0, 3.5, -39);
  scene.add(door);
  const doorBox = new THREE.Box3(new THREE.Vector3(-2.5, 0, -39.4), new THREE.Vector3(2.5, 7, -38.6));
  const seals = [-1.6, 0, 1.6].map((x) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.3), mat(COL.red, { emissive: 0x501010 }));
    s.position.set(x, 4.4, -38.5);
    scene.add(s);
    return s;
  });
  const cm = mat(COL.castle);
  solid(40, 6, 1.5, 0, 0, -100, cm);
  solid(1.5, 6, 40, -20, 0, -80, cm);
  solid(1.5, 6, 40, 20, 0, -80, cm);
  solid(17, 6, 1.5, -11.5, 0, -60, cm);
  solid(17, 6, 1.5, 11.5, 0, -60, cm);
  for (const [x, z] of [[-20, -60], [20, -60], [-20, -100], [20, -100]]) {
    solid(4.5, 10, 4.5, x, 0, z, cm);
    const r = new THREE.Mesh(new THREE.ConeGeometry(3.6, 3.5, 4), mat(COL.blue));
    r.position.set(x, 11.75, z);
    r.rotation.y = Math.PI / 4;
    scene.add(r);
  }
  for (let x = -19; x <= 19; x += 2.5) deco(1.2, 1, 1.6, x, 6, -100, cm); // merli
  solid(14, 0.4, 14, 0, 0, -82, mat(0xd86a5a)); // arena
  for (const [x, z] of [[-6, -76], [6, -76], [-6, -88], [6, -88]]) {
    solid(1, 3, 1, x, 0.4, z, mat(COL.stoneDark));
    const fire = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), mat(0xffa030, { emissive: 0xff6010 }));
    fire.position.set(x, 3.8, z);
    scene.add(fire);
    animated.push((t) => fire.scale.setScalar(0.85 + Math.sin(t * 9 + x) * 0.15));
  }
  // il boss: un grande cubo-slime che salta
  const boss = new THREE.Group();
  const bodyM = mat(0x6cc04a, { emissive: 0x0a2008 });
  const bossBody = new THREE.Mesh(new THREE.BoxGeometry(4, 3.4, 4), bodyM);
  bossBody.position.y = 1.7;
  bossBody.castShadow = true;
  boss.add(bossBody);
  for (const x of [-0.9, 0.9]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.1), mat(COL.white));
    e.position.set(x, 2.3, 2.02);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.1), mat(0x1a1a1a));
    p.position.set(x + 0.1, 2.2, 2.08);
    boss.add(e, p);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.4, 0.1), mat(0x1a1a1a));
  mouth.position.set(0, 1.2, 2.02);
  boss.add(mouth);
  boss.position.set(0, 0.4, -86);
  scene.add(boss);
  animated.push((t) => {
    const j = Math.abs(Math.sin(t * 2.2));
    boss.position.y = 0.4 + j * 1.2;
    bossBody.scale.set(1 + (1 - j) * 0.12, 1 - (1 - j) * 0.12, 1 + (1 - j) * 0.12);
  });

  // ── forzieri
  const chestDefs: [string, number, number, number, string[]][] = [
    ['collina', -26, 6, -24, ['frazioni']],
    ['spiaggia', 30, 0, 30, ['frazioni']],
    ['bosco', -32, 0, 18, ['geometria']],
    ['prato', 22, 0, -28, ['frazioni']],
    ['foresta-1', 96, 0, 16, ['operazioni']],
    ['foresta-2', 60, 0, -21, ['operazioni']],
    ['foresta-3', 98, 0, -20, ['geometria']],
    ['castello', 14, 0, -94, ['operazioni']]
  ];
  const chests: Chest[] = chestDefs.map(([id, x, y, z, tags]) => {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1), mat(COL.wood));
    base.position.y = 0.4;
    base.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.15, 1.05), mat(COL.yellow));
    band.position.y = 0.6;
    const lid = new THREE.Group();
    lid.position.set(0, 0.8, -0.5);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.35, 1.05), mat(0xa06a3a));
    lidM.position.set(0, 0.17, 0.5);
    lidM.castShadow = true;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.1), mat(COL.yellow));
    lock.position.set(0, 0.1, 1.05);
    lid.add(lidM, lock);
    group.add(base, band, lid);
    group.position.set(x, y, z);
    scene.add(group);
    colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.7, y, z - 0.5), new THREE.Vector3(x + 0.7, y + 0.8, z + 0.5)));
    return { id, pos: new THREE.Vector3(x, y, z), tags, group, lid };
  });

  // ── cristalli
  const crystalDefs: [string, number, number, number][] = [
    ['radura', 62, 0, 10], ['albero', 92, 0, 2], ['blu', 76.5, 3.6, -12], ['viola', 84.5, 7.2, -2], ['vetta', 77, 9.6, 3.5]
  ];
  const crystalGeo = new THREE.OctahedronGeometry(0.55);
  const crystals: Crystal[] = crystalDefs.map(([id, x, y, z]) => {
    const mesh = new THREE.Mesh(crystalGeo, new THREE.MeshStandardMaterial({ color: 0x5ae2f0, emissive: 0x1aa0c0, roughness: 0.2 }));
    mesh.position.set(x, y + 1.1, z);
    mesh.castShadow = true;
    scene.add(mesh);
    animated.push((t) => {
      mesh.rotation.y = t * 2;
      mesh.position.y = y + 1.1 + Math.sin(t * 3 + x) * 0.15;
    });
    return { id, pos: new THREE.Vector3(x, y, z), mesh };
  });

  // ── monete: anelli e sentieri
  const coins: THREE.Vector3[] = [];
  for (let i = 0; i < 10; i++) coins.push(new THREE.Vector3(Math.cos((i / 10) * Math.PI * 2) * 6, 0, -1 + Math.sin((i / 10) * Math.PI * 2) * 6));
  for (let x = 10; x <= 36; x += 3.5) coins.push(new THREE.Vector3(x, 0, 0));
  for (let z = -10; z >= -34; z -= 4) coins.push(new THREE.Vector3(0, 0, z));
  hill.forEach(([s, y, o]) => coins.push(new THREE.Vector3(-28 + o + s / 2 - 1, y + 1.5, -26 + o)));
  for (const [x, z] of [[-25, 30], [-20, 34], [25, 18], [30, 8], [-33, -5], [-25, 0], [18, 30], [33, -15], [-8, 30], [8, 34]]) coins.push(new THREE.Vector3(x, 0, z));
  for (let x = 56; x <= 100; x += 4) coins.push(new THREE.Vector3(x, 0, 0));
  plats.forEach(([x, y, z], i) => i % 2 === 0 && coins.push(new THREE.Vector3(x, y, z)));
  for (const [x, z] of [[-10, -70], [10, -70], [-10, -92], [10, -92], [0, -64]]) coins.push(new THREE.Vector3(x, 0, z));


  // ── torre di casse con il gatto Briciola in cima
  const crate = mat(0xc89048);
  [[0, 0], [1.6, 1.2], [3.2, 2.4], [3.2, 3.6]].forEach(([dx, y], i) => {
    const c = solid(1.6, 1.2, 1.6, -22 + dx, y, -4 + (i === 3 ? -1.6 : 0), crate);
    void c;
  });
  const cat = new THREE.Group();
  {
    const fur = mat(0xf0a040), dark = mat(0x9a5a20), white = mat(COL.white);
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = true;
      cat.add(b);
      return b;
    };
    add(0.5, 0.45, 0.95, 0, 0.42, 0, fur);
    add(0.55, 0.5, 0.5, 0, 0.75, 0.55, fur);
    add(0.14, 0.18, 0.1, -0.17, 1.08, 0.55, dark);
    add(0.14, 0.18, 0.1, 0.17, 1.08, 0.55, dark);
    add(0.1, 0.1, 0.05, -0.12, 0.8, 0.81, mat(0x1a1a1a));
    add(0.1, 0.1, 0.05, 0.12, 0.8, 0.81, mat(0x1a1a1a));
    add(0.2, 0.12, 0.05, 0, 0.66, 0.81, white);
    const tail = add(0.12, 0.12, 0.7, 0, 0.75, -0.75, dark);
    tail.rotation.x = -0.7;
    for (const [x, z] of [[-0.16, 0.3], [0.16, 0.3], [-0.16, -0.3], [0.16, -0.3]]) add(0.13, 0.2, 0.13, x, 0.1, z, fur);
    animated.push((t) => (tail.rotation.y = Math.sin(t * 3) * 0.5));
  }
  cat.position.set(-18.8, 4.8, -5.6);
  scene.add(cat);

  // ── faro sulla costa (sud-est): scalini a spirale attorno alla colonna
  const lx = 30, lz = -28;
  solid(2.4, 10.8, 2.4, lx, 0, lz, [mat(COL.white), mat(COL.white), mat(COL.red), mat(COL.white), mat(COL.white), mat(COL.white)] as unknown as THREE.Material);
  for (const y of [2.5, 5, 7.5]) deco(2.5, 0.8, 2.5, lx, y, lz, mat(COL.red));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    solid(2, 0.4, 2, lx + Math.cos(a) * 2.9, 1.2 * (i + 1) - 0.4, lz + Math.sin(a) * 2.9, mat(i % 2 ? COL.blue : COL.white));
  }
  solid(3.6, 0.4, 3.6, lx, 10.8, lz, mat(COL.stoneDark));
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), new THREE.MeshStandardMaterial({ color: 0x8a8a70, emissive: 0x000000, roughness: 0.3 }));
  lamp.position.set(lx, 11.85, lz);
  lamp.castShadow = true;
  scene.add(lamp);
  colliders.push(new THREE.Box3(new THREE.Vector3(lx - 0.65, 11.2, lz - 0.65), new THREE.Vector3(lx + 0.65, 12.5, lz + 0.65)));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.2, 4), mat(COL.red));
  cap.position.set(lx, 13.1, lz);
  cap.rotation.y = Math.PI / 4;
  scene.add(cap);
  animated.push((t) => (lamp.rotation.y = t * 1.5));

  // ── fiori nella foresta
  const petals = [COL.red, COL.yellow, 0xff7ac8, COL.purple, 0xffffff, 0xff8a3c, 0x5ab0ff];
  const flowerSpots: [number, number][] = [[58, -12], [64, 16], [72, 22], [90, -12], [99, 8], [86, 18], [94, -4]];
  const flowers: Flower[] = flowerSpots.map(([x, z], i) => {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), mat(0x2f8a2f));
    stem.position.y = 0.4;
    g.add(stem);
    const pm = mat(petals[i % petals.length], { emissive: 0x201010 });
    for (const [dx, dz] of [[0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), pm);
      p.position.set(dx, 0.85, dz);
      g.add(p);
    }
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.2), mat(COL.yellow));
    c.position.y = 0.88;
    g.add(c);
    g.position.set(x, 0, z);
    g.scale.setScalar(1.4);
    scene.add(g);
    animated.push((t) => (g.rotation.y = Math.sin(t * 1.5 + i) * 0.4));
    return { id: `fiore-${i}`, pos: new THREE.Vector3(x, 0, z), group: g };
  });

  // ── anelli della corsa (in ordine)
  const ringSpots: [number, number, number][] = [
    [-8, 0, 16], [-24, 0, 26], [-35, 0, 8], [-34, 0, -10], [-23, 3, -21], [-8, 0, -24], [12, 0, -20], [26, 0, -8], [24, 0, 16], [4, 0, 14]
  ];
  const ringGeo = new THREE.TorusGeometry(1.7, 0.22, 8, 24);
  const rings: Ring[] = ringSpots.map(([x, y, z]) => {
    const mesh = new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x806000 }));
    mesh.position.set(x, y + 1.6, z);
    mesh.visible = false;
    scene.add(mesh);
    animated.push((t) => (mesh.rotation.y = t * 1.2));
    return { pos: new THREE.Vector3(x, y, z), mesh };
  });


  // ════════════════ CAPITOLO 2: ISOLA DEI VENTI (sud) ════════════════
  // ponte sud (si apre parlando con la Mamma)
  const sbMesh = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 14), mat(COL.plank));
  sbMesh.position.set(0, -0.2, 47);
  sbMesh.castShadow = sbMesh.receiveShadow = true;
  const southBridge = { mesh: sbMesh, box: new THREE.Box3(new THREE.Vector3(-2, -0.4, 40), new THREE.Vector3(2, 0, 54)) };
  for (const x of [-2.2, 2.2]) for (const z of [40.6, 53.4]) deco(0.4, 1.6, 0.4, x, -1.2, z, mat(COL.wood));
  ground(-40, 40, 54, 110, 0x6ccf5a);
  // sabbia larga sul lato sud (spiaggia)
  deco(80, 0.06, 10, 0, 0, 105, mat(COL.sand));
  for (let z = 56; z < 86; z += 2) deco(3, 0.06, 1.9, 0, 0, z + 0.5, mat(0xd8c8a0));
  const southBusy: [number, number, number, number][] = [ // zone senza alberi: x0, x1, z0, z1
    [-4, 4, 54, 90], [10, 40, 56, 76], [30, 40, 76, 84], [-27, -13, 66, 78], [-26, -14, 82, 94],
    [-8, 8, 82, 100], [-40, 40, 98, 110], [-36, -24, 56, 66], [26, 36, 88, 96], [4, 12, 68, 76]
  ];
  for (let i = 0; i < 36; i++) {
    const x = rng.int(-37, 37), z = rng.int(57, 97);
    if (southBusy.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)) continue;
    tree(x, z, rng.chance(0.3));
  }
  // capanna (nascondiglio 1) e muretto di scogli (nascondiglio 2)
  solid(5, 3.4, 4, -30, 0, 62, mat(0xe8d8b0));
  const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(4, 2, 4), mat(0xd86a3a));
  hutRoof.position.set(-30, 4.4, 62);
  hutRoof.rotation.y = Math.PI / 4;
  scene.add(hutRoof);
  for (const [x, z, h] of [[30, 90, 2.4], [31.5, 92, 2.8], [29.5, 93.5, 2.2], [32, 89.5, 1.8]]) solid(2, h, 2, x, 0, z, mat(COL.stoneDark));

  // molo di Zio Emanuele (est)
  solid(13, 0.4, 3, 47.5, -0.4, 80, mat(COL.plank));
  for (const x of [43, 47, 51, 53.5]) for (const z of [78.6, 81.4]) deco(0.35, 1.8, 0.35, x, -1.4, z, mat(COL.wood));
  const fish = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 1), mat(0xff8a3c));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.4), mat(0xff8a3c));
    tail.position.z = -0.65;
    fish.add(body, tail);
    fish.position.set(56, -2, 80);
    scene.add(fish);
  }
  const bubbles: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
    scene.add(b);
    bubbles.push(b);
  }
  animated.push((t) => bubbles.forEach((b, i) => b.position.set(56 + Math.sin(i * 2.1) * 0.8, -0.85 + ((t * 0.6 + i * 0.2) % 1) * 0.3, 80 + Math.cos(i * 1.7) * 0.8)));

  // conchiglie sulla spiaggia (Neva)
  const shellSpots: [number, number][] = [[-35, 103], [-18, 107], [-2, 108], [14, 103], [27, 107], [37, 101]];
  const shellCols = [0xffc0d0, 0xfff0c0, 0xffd0a0, 0xe0d0ff, 0xffffff, 0xffb0b0];
  const shells: Flower[] = shellSpots.map(([x, z], i) => {
    const g = new THREE.Group();
    const m = mat(shellCols[i], { emissive: 0x202020 });
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.6 - k * 0.1), m);
      p.position.set(-0.3 + k * 0.2, 0.08 + (k === 1 || k === 2 ? 0.06 : 0), 0);
      g.add(p);
    }
    g.position.set(x, 0, z);
    g.scale.setScalar(1.6);
    scene.add(g);
    animated.push((t) => (g.rotation.y = t * 0.8 + i));
    return { id: `conchiglia-${i}`, pos: new THREE.Vector3(x, 0, z), group: g };
  });

  // orto di Zio Savio con recinto in due metà
  deco(10, 0.12, 6, -20, 0, 72, mat(0x7a4a2a));
  for (let x = -24; x <= -16; x += 2) for (let z = 70; z <= 74; z += 2) deco(0.5, 0.6, 0.5, x, 0.1, z, mat(0x3fae46));
  const fence = [new THREE.Group(), new THREE.Group()];
  const post = (g: THREE.Group, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.2, 0.25), mat(COL.white));
    m.position.set(x, 0.6, z);
    m.castShadow = true;
    g.add(m);
  };
  for (let x = -25.5; x <= -14.5; x += 1.1) {
    post(fence[0], x, 68.5);
    post(fence[1], x, 75.5);
  }
  for (let z = 69.5; z <= 74.5; z += 1.2) {
    post(fence[0], -25.5, z);
    post(fence[1], -14.5, z);
  }
  for (const [g, z] of [[fence[0], 68.5], [fence[1], 75.5]] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(11, 0.15, 0.15), mat(COL.white));
    rail.position.set(-20, 0.9, z);
    g.add(rail);
  }
  fence.forEach((g) => scene.add(g));

  // il pacco di Zio Paolo
  const parcel = new THREE.Group();
  {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), mat(0xc89048));
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.62, 0.12), mat(COL.red));
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.62), mat(COL.red));
    parcel.add(box, r1, r2);
    parcel.position.set(9.5, 0.3, 73);
    scene.add(parcel);
  }
  // casa di Michela
  solid(6, 4, 5, -30, 0, 92, mat(0xffe0f0));
  const mRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 2.4, 4), mat(0x8a5ad8));
  mRoof.position.set(-30, 5.2, 92);
  mRoof.rotation.y = Math.PI / 4;
  scene.add(mRoof);

  // campo di calcio di Danilo e Simone, pallone finito sulle rocce
  deco(16, 0.06, 12, 22, 0, 66, mat(0x4ab04a));
  deco(16, 0.08, 0.2, 22, 0.02, 60.2, mat(COL.white));
  deco(16, 0.08, 0.2, 22, 0.02, 71.8, mat(COL.white));
  deco(0.2, 0.08, 12, 22, 0.02, 66, mat(COL.white));
  for (const x of [14.4, 29.6]) {
    deco(0.2, 2, 0.2, x, 0, 64.5, mat(COL.white));
    deco(0.2, 2, 0.2, x, 0, 67.5, mat(COL.white));
    deco(0.2, 0.2, 3.2, x, 2, 66, mat(COL.white));
  }
  const rocks: [number, number, number][] = [[33.5, 1.2, 58], [36.5, 2.4, 60.5], [37, 3.6, 64.5], [34.5, 4.8, 67.5]];
  rocks.forEach(([x, h, z]) => solid(2, h, 2, x, 0, z, mat(COL.stone)));
  const ball = new THREE.Group();
  {
    const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), mat(COL.white));
    const b2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.41, 0), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, wireframe: true }));
    ball.add(b, b2);
    ball.castShadow = true;
    scene.add(ball);
  }
  const ballHome = new THREE.Vector3(34.5, 4.8, 67.5);

  // Torre del Vento (Giorgia Missuri in cima)
  const tx = -20, tz = 88;
  solid(2.4, 14.4, 2.4, tx, 0, tz, mat(0xd8e8f0));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.3;
    solid(2, 0.4, 2, tx + Math.cos(a) * 2.9, 1.2 * (i + 1) - 0.4, tz + Math.sin(a) * 2.9, mat(i % 3 === 0 ? COL.yellow : i % 3 === 1 ? 0x5ab0ff : COL.white));
  }
  solid(3.4, 0.4, 3.4, tx, 14.4, tz, mat(COL.stoneDark)); // non sporge sopra gli scalini
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.6), new THREE.MeshStandardMaterial({ color: 0x8a8a9a, emissive: 0x000000, roughness: 0.3 }));
  beacon.position.set(tx + 1.1, 16.2, tz - 1.1);
  scene.add(beacon);
  const blades = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 0.1), mat(COL.white));
    bl.position.y = 1.6;
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    arm.add(bl);
    blades.add(arm);
  }
  blades.position.set(tx, 13.2, tz + 4.6);
  scene.add(blades);
  deco(0.3, 0.3, 3.4, tx, 13.05, tz + 2.9, mat(COL.stoneDark));
  animated.push((t) => {
    blades.rotation.z = t * (blades.userData.fast ? 4 : 0.6);
    beacon.rotation.y = t * 2;
  });

  // arena del Golem
  solid(12, 0.4, 12, 0, 0, 92, mat(0x8a7a6a));
  const golem = new THREE.Group();
  {
    const gm = mat(COL.stone), gd = mat(COL.stoneDark), eye = mat(0x5ae2e8, { emissive: 0x1a8090 });
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = true;
      golem.add(b);
      return b;
    };
    part(2.8, 2.6, 1.8, 0, 3.2, 0, gm);
    part(2, 1.6, 1.6, 0, 5.3, 0, gm);
    part(0.45, 0.35, 0.1, -0.45, 5.5, 0.82, eye);
    part(0.45, 0.35, 0.1, 0.45, 5.5, 0.82, eye);
    part(1, 0.25, 0.1, 0, 4.9, 0.82, gd);
    const armL = part(0.9, 2.8, 0.9, -1.9, 3, 0, gd);
    const armR = part(0.9, 2.8, 0.9, 1.9, 3, 0, gd);
    part(1, 1.9, 1, -0.7, 0.95, 0, gd);
    part(1, 1.9, 1, 0.7, 0.95, 0, gd);
    animated.push((t) => {
      armL.rotation.x = Math.sin(t * 1.5) * 0.4;
      armR.rotation.x = -Math.sin(t * 1.5) * 0.4;
      golem.rotation.y = Math.sin(t * 0.5) * 0.3;
    });
  }
  golem.position.set(0, 0.4, 94);
  scene.add(golem);
  colliders.push(new THREE.Box3(new THREE.Vector3(-2.4, 0.4, 93), new THREE.Vector3(2.4, 6.2, 95)));

  // monete dell'isola sud
  for (let z = 57; z <= 84; z += 3.5) coins.push(new THREE.Vector3(0, 0, z));
  for (const [x, z] of [[-10, 60], [-20, 62], [15, 80], [24, 84], [-10, 82], [-34, 78], [36, 72], [20, 96], [-20, 98], [10, 98]]) coins.push(new THREE.Vector3(x, 0, z));
  rocks.forEach(([x, h, z], i) => i < 3 && coins.push(new THREE.Vector3(x, h, z)));
  for (let i = 0; i < 12; i += 3) {
    const a = (i / 12) * Math.PI * 2 + 0.3;
    coins.push(new THREE.Vector3(tx + Math.cos(a) * 2.9, 1.2 * (i + 1), tz + Math.sin(a) * 2.9));
  }

  // ── personaggi
  type Look = ConstructorParameters<typeof Avatar>[0];
  // [id, nome, x, z, rotazione, aspetto, y]
  const npcDefs: [string, string, number, number, number, Look, number?][] = [
    ['nonna', 'Nonna Filomena', -4, 3, Math.PI * 0.15, { skin: 0xf1c39a, shirt: 0xb05aa0, pants: 0x5a4a6a, hair: 0xe8e8ee }],
    ['gino', 'Gino · negozio', 8, -7.5, 0, { skin: 0xc8875a, shirt: 0x2f9a6a, pants: 0x2a3a5a, hair: 0x1a1a1a }],
    ['beppe', 'Beppe il carpentiere', 37, -3.5, -Math.PI / 2, { skin: 0xf0b890, shirt: 0xe08a2a, pants: 0x3a4a7a, hair: 0x7a4a2a }],
    ['guardia', 'Guardia del portale', -5.5, -36.5, Math.PI, { skin: 0xd8a070, shirt: 0x7a7a8a, pants: 0x3a3a4a, hair: 0x3a2a1a }],
    ['viola', 'Flavia la giardiniera', 56, -5, -Math.PI / 2, { skin: 0xf6c8a0, shirt: 0xff7ac8, pants: 0x4a8a4a, hair: 0xe8b040, longHair: true }],
    ['dino', 'Papà', -6, 10, Math.PI * 0.8, { skin: 0x8a5a3a, shirt: 0x3fcf6a, pants: 0xffffff, hair: 0x1a1a1a, shoes: 0xff3c3c }],
    // capitolo 2
    ['mamma', 'Mamma', 7, 5, -Math.PI * 0.6, { skin: 0xf3c9a4, shirt: 0xe0453c, pants: 0x2d3a6a, hair: 0x4a2a1a, longHair: true }],
    ['emanuele', 'Zio Emanuele', 49, 78.6, Math.PI / 2, { skin: 0xd8a070, shirt: 0x2a6ab0, pants: 0xf0e0b0, hair: 0x2a2a2a, shoes: 0xffc928 }],
    ['neva', 'Neva', -8, 100, Math.PI, { skin: 0xf6d0b0, shirt: 0x5ad8c8, pants: 0xffffff, hair: 0xd8a040, longHair: true }],
    ['samuel', 'Samuel', 12, 62, Math.PI, { skin: 0xe8b890, shirt: 0xffc928, pants: 0x3a3a8a, hair: 0x6a3a1a }],
    ['savio', 'Zio Savio', -13.5, 72, -Math.PI / 2, { skin: 0xe0a878, shirt: 0x6a8a3a, pants: 0x5a4030, hair: 0x9a9a9a }],
    ['paolo', 'Zio Paolo', 8, 73, Math.PI / 2, { skin: 0xd89a70, shirt: 0x8a3ab0, pants: 0x2a2a3a, hair: 0x1a1a1a }],
    ['michela', 'Michela', -26, 89, 0, { skin: 0xf6c8a8, shirt: 0xffa0c0, pants: 0x5a5ad8, hair: 0x2a1a10, longHair: true }],
    ['danilo', 'Danilo', 18, 64, Math.PI * 0.3, { skin: 0xd8a070, shirt: 0x2a8ae0, pants: 0x1a1a1a, hair: 0x2a1a10, shoes: 0xffffff }],
    ['simone', 'Simone', 26, 64, -Math.PI * 0.3, { skin: 0xf0c098, shirt: 0xe02a2a, pants: 0x1a1a1a, hair: 0xb07030, shoes: 0xffffff }],
    ['giorgia', 'Giorgia Missuri', -20.6, 88.6, Math.PI * 0.75, { skin: 0xf3c9a4, shirt: 0xb05ad8, pants: 0x3a3a5a, hair: 0x1a1a1a, longHair: true }, 14.8],
    ['antonino', 'Antonino', 4.5, 85, -Math.PI * 0.8, { skin: 0xd09060, shirt: 0x3a3a3a, pants: 0x6a4a2a, hair: 0x3a2a1a }]
  ];
  const npcs: Npc[] = npcDefs.map(([id, name, x, z, rot, look, y = 0]) => {
    const avatar = new Avatar(look);
    avatar.root.position.set(x, y, z);
    avatar.root.rotation.y = rot;
    scene.add(avatar.root);
    const tag = label(name, '#fff', 0.8);
    tag.position.set(x, y + 3.2, z);
    scene.add(tag);
    const mark = label('!', '#ffd23c', 1.4);
    mark.position.set(x, y + 4.1, z);
    scene.add(mark);
    if (id !== 'samuel') colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.5, y, z - 0.4), new THREE.Vector3(x + 0.5, y + 2.4, z + 0.4)));
    animated.push((t) => (mark.position.y = mark.userData.baseY + Math.sin(t * 4) * 0.12));
    mark.userData.baseY = y + 4.1;
    return { id, name, pos: new THREE.Vector3(x, y, z), avatar, mark, tag };
  });
  const npcPos = Object.fromEntries(npcs.map((n) => [n.id, n.pos]));

  return {
    colliders,
    camBlockers: [...colliders.filter((c) => c.max.y > 0.5), ...leaves],
    bridge,
    gate: { door, box: doorBox, seals },
    boss,
    cat,
    flowers,
    lamp,
    rings,
    south: {
      bridge: southBridge, shells,
      hideSpots: [new THREE.Vector3(-33.5, 0, 59.5), new THREE.Vector3(33.5, 0, 93), new THREE.Vector3(-37, 0, 84)],
      fishSpot: new THREE.Vector3(52.5, 0, 80), fish, fence, parcel, ball, ballHome, beacon, blades, golem
    },
    points: {
      spawn: new THREE.Vector3(0, 0, 6),
      ...npcPos,
      fishSpot: new THREE.Vector3(52.5, 0, 80),
      towerTop: new THREE.Vector3(-20, 14.8, 88),
      southSpawn: new THREE.Vector3(0, 0, 58),
      catHome: new THREE.Vector3(-18.8, 4.8, -5.6),
      lampTop: new THREE.Vector3(30, 11.2, -28),
      gate: new THREE.Vector3(0, 0, -37.5),
      arena: new THREE.Vector3(0, 0.4, -82),
      castleSpawn: new THREE.Vector3(0, 0, -34),
      forestSpawn: new THREE.Vector3(55, 0, 0)
    },
    chests,
    crystals,
    coins,
    npcs,
    update: (t) => animated.forEach((f) => f(t))
  };
}
