import * as THREE from 'three';
import { FONDO, costruisci, luogoDelBoss, personaggiDelLivello, posizione, suoli, MONDO } from '../contenuti/mondo';
import type { Aspetto, Blocco, Boss, Cartello, Lato, Personaggio } from '../contenuti/mondo';
import type { MaterialeId } from '../costruzione';
import { HEIGHT } from '../fisica';
import { nomeDi } from '../missioni';
import { sorella } from '../profili';
import { Avatar } from './avatar';
import { fondi } from './fondi';
import { materiale3d } from './materiali';
import type { AvatarLook } from './avatar';

/**
 * Disegna Sorrento a partire dai dati (contenuti/luoghi.json e personaggi.json).
 * Tutto è fatto di blocchi allineati agli assi: le collisioni sono semplici scatole (Box3).
 * I blocchi fissi sono un'unica InstancedMesh: un solo disegno, così i telefoni restano fluidi.
 */

export interface Chest { id: string; pos: THREE.Vector3; tags: string[]; lid: THREE.Group }
export interface Npc { id: string; dati: Personaggio; pos: THREE.Vector3; casa: THREE.Vector3; avatar: Avatar; mark: THREE.Sprite; tag: THREE.Sprite }

export interface World {
  colliders: THREE.Box3[];
  camBlockers: THREE.Box3[];
  cancello: { gruppo: THREE.Group; scatole: THREE.Box3[] };
  boss: { dati: Boss; pos: THREE.Vector3; fuori: THREE.Vector3 };
  partenza: THREE.Vector3;
  chests: Chest[];
  coins: THREE.Vector3[];
  mucchi: { pos: THREE.Vector3; materiale: MaterialeId; gruppo: THREE.Group }[];
  npcs: Npc[];
  /** 0 = giorno, 1 = notte: accende i lampioni e scurisce il Vesuvio */
  setBuio(f: number): void;
  /** nasconde personaggi, forzieri, mucchi e boss troppo lontani per essere visti bene: meno lavoro per il telefono */
  vista(p: THREE.Vector3): void;
  update(t: number): void;
}

const box3 = (b: Pick<Blocco, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>) =>
  new THREE.Box3(new THREE.Vector3(b.x - b.w / 2, b.y, b.z - b.d / 2), new THREE.Vector3(b.x + b.w / 2, b.y + b.h, b.z + b.d / 2));

const mat = (color: number, emissive = 0) => new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.6, metalness: 0.02 });

/** Scritta su sfondo arrotondato che guarda sempre la telecamera. */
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

/** Un oggetto da raccogliere o da portare: l'emoji scelta nei dati, così non serve un modello 3D per ognuno. */
export function oggetto(icona: string, size = 1.5): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const luce = g.createRadialGradient(64, 64, 20, 64, 64, 64);
  luce.addColorStop(0, 'rgba(255,250,200,.95)');
  luce.addColorStop(1, 'rgba(255,240,150,0)');
  g.fillStyle = luce;
  g.fillRect(0, 0, 128, 128);
  g.font = '76px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(icona, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.05 }));
  s.scale.setScalar(size);
  return s;
}

const ROT: Record<Lato, number> = { s: 0, e: Math.PI / 2, n: Math.PI, o: -Math.PI / 2 };

function insegna({ testo, x, y, z, lato, alto }: Cartello): THREE.Group {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = 'bold 52px Georgia, serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(testo).width) + 48;
  c.height = 80;
  // bordo blu e giallo, come le piastrelle di ceramica
  g.fillStyle = '#2a5ab0';
  g.fillRect(0, 0, c.width, 80);
  g.fillStyle = '#ffd23c';
  g.fillRect(5, 5, c.width - 10, 70);
  g.fillStyle = '#fffdf2';
  g.fillRect(9, 9, c.width - 18, 62);
  g.fillStyle = '#1d3f80';
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(testo, c.width / 2, 43);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // due facce, così anche da dietro la scritta si legge dritta
  const geo = new THREE.PlaneGeometry((alto * c.width) / 80, alto);
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
  const davanti = new THREE.Mesh(geo, m), dietro = new THREE.Mesh(geo, m);
  davanti.position.z = 0.01;
  dietro.position.z = -0.01;
  dietro.rotation.y = Math.PI;
  const gruppo = new THREE.Group();
  gruppo.add(davanti, dietro);
  gruppo.position.set(x, y, z);
  gruppo.rotation.y = ROT[lato];
  return gruppo;
}

const colore = (c: string) => new THREE.Color(c).getHex();
function aspetto(a: Aspetto | 'sorella'): AvatarLook {
  if (a === 'sorella') return sorella().look;
  return {
    skin: colore(a.pelle), shirt: colore(a.maglia), pants: colore(a.pantaloni), hair: colore(a.capelli),
    ...(a.scarpe ? { shoes: colore(a.scarpe) } : {}), longHair: !!a.capelliLunghi
  };
}

/** Base comune dei boss: un gruppo e una funzione per aggiungere blocchi (x, y, z = centro). */
function baseBoss() {
  const gruppo = new THREE.Group();
  const corpo = new THREE.Group();
  gruppo.add(corpo);
  const pezzo = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    corpo.add(b);
    return b;
  };
  return { gruppo, corpo, pezzo };
}

/** I modelli dei boss: la chiave è "aspetto" in luoghi.json. */
const MODELLI_BOSS: Record<string, () => { gruppo: THREE.Group; anima: (t: number) => void }> = {
  // personaggio comico di fantasia: cilindro, baffoni e fascia tricolore
  sindaco: () => {
    const { gruppo, corpo, pezzo } = baseBoss();
    const abito = mat(0x33405e), nero = mat(0x1a1a1f), pelle = mat(0xf1c39a), bianco = mat(0xffffff), baffi = mat(0x6a5a50), rosso = mat(0xd8343c);
    for (const s of [-1, 1]) {
      pezzo(0.95, 1.7, 1, s * 0.65, 1.05, 0, abito);
      pezzo(1.05, 0.35, 1.4, s * 0.65, 0.18, 0.15, nero);
    }
    pezzo(2.9, 2.5, 1.7, 0, 3.1, 0, abito);
    pezzo(0.8, 0.9, 0.1, 0, 3.9, 0.88, bianco);
    // fascia tricolore di traverso sul petto
    [0x2f9a4a, 0xffffff, 0xd8343c].forEach((c, i) => {
      const striscia = pezzo(3.2, 0.24, 0.1, (i - 1) * 0.14, 3.05 + (1 - i) * 0.19, 0.93, mat(c));
      striscia.rotation.z = -0.63;
    });
    pezzo(1.8, 1.7, 1.7, 0, 5.2, 0, pelle);
    pezzo(0.45, 0.45, 0.4, 0, 5.1, 1, mat(0xe0a080));
    for (const s of [-1, 1]) {
      pezzo(0.42, 0.42, 0.1, s * 0.45, 5.5, 0.88, bianco);
      pezzo(0.2, 0.26, 0.1, s * 0.4, 5.46, 0.94, nero);
      pezzo(0.65, 0.16, 0.12, s * 0.45, 5.86, 0.92, baffi).rotation.z = s * 0.3;
      pezzo(0.85, 0.3, 0.25, s * 0.45, 4.74, 0.95, baffi).rotation.z = s * 0.2;
    }
    pezzo(2.6, 0.2, 2.6, 0, 6.15, 0, nero);
    pezzo(1.75, 1.5, 1.75, 0, 7, 0, nero);
    pezzo(1.82, 0.32, 1.82, 0, 6.42, 0, rosso);
    // braccia che si muovono dalla spalla; nella destra c'è un grande timbro
    const braccio = (s: number) => {
      const g = new THREE.Group();
      g.position.set(s * 1.9, 4.2, 0);
      const manica = pezzo(0.8, 2, 0.9, 0, -0.95, 0, abito);
      const mano = pezzo(0.75, 0.45, 0.8, 0, -2.15, 0, pelle);
      g.add(manica, mano);
      corpo.add(g);
      return g;
    };
    const sinistro = braccio(-1), destro = braccio(1);
    destro.add(pezzo(0.35, 1, 0.35, 0, -2.8, 0, mat(0x8a5a32)), pezzo(1.2, 0.4, 1.2, 0, -3.4, 0, rosso));
    return {
      gruppo,
      anima: (t) => {
        corpo.position.y = Math.abs(Math.sin(t * 3)) * 0.25;
        destro.rotation.x = -1.9 + Math.sin(t * 5) * 0.5;
        sinistro.rotation.x = Math.sin(t * 2.5) * 0.4;
        gruppo.rotation.y = Math.sin(t * 0.6) * 0.35;
      }
    };
  },
  timbro: () => {
    const { gruppo, corpo, pezzo } = baseBoss();
    const legno = mat(0x9a6233), chiaro = mat(0xb87840), rosso = mat(0xd8343c), nero = mat(0x1a1a1f), bianco = mat(0xffffff), oro = mat(0xffc928);
    pezzo(4.2, 0.8, 3.6, 0, 0.4, 0, rosso);
    pezzo(4.4, 1.2, 3.8, 0, 1.4, 0, legno);
    pezzo(1.8, 1.6, 1.8, 0, 2.8, 0, legno);
    pezzo(3, 2.2, 3, 0, 4.6, 0, chiaro);
    pezzo(3.1, 0.3, 3.1, 0, 5.8, 0, oro);
    for (const x of [-1.2, 0, 1.2]) pezzo(0.6, 0.7, 0.6, x, 6.2, 1.2, oro);
    for (const s of [-1, 1]) {
      pezzo(0.7, 0.75, 0.12, s * 0.7, 4.8, 1.54, bianco);
      pezzo(0.32, 0.4, 0.12, s * 0.6, 4.72, 1.62, nero);
      pezzo(1, 0.22, 0.16, s * 0.7, 5.35, 1.6, nero).rotation.z = s * 0.35;
    }
    pezzo(1.3, 0.25, 0.12, 0, 3.95, 1.56, nero);
    return {
      gruppo,
      anima: (t) => {
        // sale piano e poi… TUMP!
        const f = (t * 0.7) % 1;
        const salto = f < 0.7 ? Math.sin((f / 0.7) * (Math.PI / 2)) : Math.max(0, 1 - ((f - 0.7) / 0.1) ** 2);
        corpo.position.y = salto * 1.5;
        corpo.scale.y = 1 - (1 - salto) * 0.1;
        gruppo.rotation.y = Math.sin(t * 0.6) * 0.35;
      }
    };
  },
  polpo: () => {
    const { gruppo, corpo, pezzo } = baseBoss();
    const viola = mat(0xc05a9a), chiaro = mat(0xe08ac0), nero = mat(0x1a1a1f), bianco = mat(0xffffff);
    pezzo(3.4, 2.6, 3.2, 0, 3.6, 0, viola);
    pezzo(2.6, 0.8, 2.5, 0, 5.2, 0, viola);
    pezzo(2.8, 0.9, 2.7, 0, 2, 0, chiaro);
    for (const s of [-1, 1]) {
      pezzo(0.85, 0.95, 0.12, s * 0.8, 3.9, 1.64, bianco);
      pezzo(0.4, 0.5, 0.12, s * 0.7, 3.8, 1.72, nero);
      pezzo(1.1, 0.24, 0.16, s * 0.8, 4.55, 1.7, nero).rotation.z = s * 0.35;
    }
    pezzo(0.9, 0.4, 0.14, 0, 2.85, 1.66, nero);
    // otto tentacoli, ognuno fatto di tre pezzi che ondeggiano
    const tentacoli = Array.from({ length: 8 }, (_, i) => {
      const g = new THREE.Group();
      g.rotation.y = (i / 8) * Math.PI * 2 + 0.2;
      g.add(pezzo(0.75, 0.7, 1.4, 0, 1.4, 1.7, viola), pezzo(0.6, 0.55, 1.3, 0, 0.8, 2.6, viola), pezzo(0.45, 0.45, 1, 0, 0.4, 3.4, chiaro));
      corpo.add(g);
      return g;
    });
    return {
      gruppo,
      anima: (t) => {
        corpo.position.y = 0.2 + Math.sin(t * 2) * 0.2;
        tentacoli.forEach((g, i) => (g.rotation.x = -0.1 + Math.sin(t * 2.5 + i) * 0.1));
        gruppo.rotation.y = Math.sin(t * 0.6) * 0.35;
      }
    };
  },
  limone: () => {
    const { gruppo, corpo, pezzo } = baseBoss();
    const giallo = mat(0xffe23c, 0x3a3000), scuro = mat(0xe8c020), nero = mat(0x1a1a1a), bianco = mat(0xffffff), verde = mat(0x3f9a3a);
    pezzo(2.2, 0.5, 2.2, 0, 0.25, 0, scuro);
    pezzo(3.6, 0.7, 3.6, 0, 0.85, 0, giallo);
    pezzo(4.4, 2.4, 4.4, 0, 2.4, 0, giallo);
    pezzo(3.6, 0.7, 3.6, 0, 3.95, 0, giallo);
    pezzo(2.2, 0.5, 2.2, 0, 4.55, 0, scuro);
    pezzo(0.4, 0.8, 0.4, 0, 5.2, 0, mat(0x8a5a32));
    pezzo(1.6, 0.2, 0.8, 0.9, 5.4, 0, verde).rotation.z = 0.3;
    for (const s of [-1, 1]) {
      pezzo(0.95, 0.95, 0.12, s, 2.9, 2.24, bianco);
      pezzo(0.45, 0.55, 0.12, s * 0.85, 2.8, 2.32, nero);
      pezzo(1.3, 0.28, 0.16, s, 3.5, 2.3, nero).rotation.z = s * 0.35; // sopracciglia arrabbiate
    }
    pezzo(1.8, 0.3, 0.12, 0, 1.85, 2.26, nero);
    pezzo(0.3, 0.35, 0.12, -0.95, 1.65, 2.26, nero);
    pezzo(0.3, 0.35, 0.12, 0.95, 1.65, 2.26, nero);
    return {
      gruppo,
      anima: (t) => {
        const j = Math.abs(Math.sin(t * 2.2));
        corpo.position.y = j * 1.1;
        corpo.scale.set(1 + (1 - j) * 0.1, 1 - (1 - j) * 0.1, 1 + (1 - j) * 0.1);
        gruppo.rotation.y = Math.sin(t * 0.6) * 0.35;
      }
    };
  }
};

export function buildWorld(scene: THREE.Scene, livello: number): World {
  const geo = costruisci(livello);
  const animated: ((t: number) => void)[] = [];
  const lontani: { o: THREE.Object3D; pos: THREE.Vector3; max: number }[] = [];
  const [x0, , z0] = MONDO.confini[0];

  // ── il mare, la costa di tufo e il Vesuvio all'orizzonte
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ color: 0x2f9ad8, roughness: 0.25, metalness: 0.1 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = -14;
  scene.add(water);
  animated.push((t) => (water.position.y = -14 + Math.sin(t * 0.8) * 0.1));
  const tufo = mat(0xc9ad78);
  const suolo = mat(0xd8caa6);
  const terreni = suoli(livello);
  for (const t of terreni) {
    const alto = t.y - FONDO;
    const terreno = new THREE.Mesh(new THREE.BoxGeometry(t.x1 - t.x0, alto, t.z1 - t.z0), [tufo, tufo, suolo, tufo, tufo, tufo]);
    terreno.position.set((t.x0 + t.x1) / 2, t.y - alto / 2, (t.z0 + t.z1) / 2);
    terreno.receiveShadow = true;
    scene.add(terreno);
  }
  const scoglio = mat(0xb89a68);
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(6 + (i % 3) * 2, 4 + (i % 2) * 3, 5), scoglio);
    s.position.set(x0 + 6 + i * 13, -13, z0 - 2 - (i % 3));
    scene.add(s);
  }
  // senza nebbia, altrimenti a quella distanza sparirebbe
  const monte = new THREE.MeshBasicMaterial({ color: 0x7d93bd, fog: false });
  const monteScuro = new THREE.MeshBasicMaterial({ color: 0x6a80ac, fog: false });
  const cono = (r: number, cima: number, h: number, x: number, z: number, m: THREE.Material) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(cima, r, h, 9, 1), m);
    c.position.set(x, h / 2 - 16, z);
    scene.add(c);
  };
  cono(70, 13, 62, -5, -270, monteScuro); // il Gran Cono
  cono(62, 10, 50, 42, -285, monte); // il Monte Somma
  cono(150, 80, 14, 10, -290, monte);

  // ── tutti i blocchi fissi in un colpo solo
  const unita = new THREE.BoxGeometry(1, 1, 1);
  const normali = geo.blocchi.filter((b) => !b.luce);
  const luci = geo.blocchi.filter((b) => b.luce);
  const blocchi = new THREE.InstancedMesh(unita, new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.02 }), normali.length);
  // luci vere sarebbero troppo pesanti per i telefoni: i lampioni si illuminano e basta
  const matLuci = new THREE.MeshStandardMaterial({ color: 0xfff2a0, emissive: 0xffc850, emissiveIntensity: 0 });
  const lampioni = new THREE.InstancedMesh(unita, matLuci, luci.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  luci.forEach((b, i) => lampioni.setMatrixAt(i, m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z)));
  lampioni.frustumCulled = false;
  scene.add(lampioni);
  normali.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z);
    blocchi.setMatrixAt(i, m4);
    blocchi.setColorAt(i, col.set(b.c));
  });
  blocchi.castShadow = blocchi.receiveShadow = true;
  blocchi.frustumCulled = false;
  scene.add(blocchi);
  geo.cartelli.forEach((c) => scene.add(insegna(c)));

  const colliders = geo.blocchi.filter((b) => b.solido).map(box3);
  const camBlockers = [...colliders.filter((c) => c.max.y - c.min.y > 1.4), ...geo.blocchi.filter((b) => b.chioma).map(box3)];
  colliders.push(...geo.invisibili.map(box3));
  // il suolo; dai bordi della mappa non si esce grazie a dentroMappa(), in Game
  for (const t of terreni) {
    const scatola = new THREE.Box3(new THREE.Vector3(t.x0, FONDO, t.z0), new THREE.Vector3(t.x1, t.y, t.z1));
    colliders.push(scatola);
    camBlockers.push(scatola); // la parete sopra il porto
  }

  // ── cancello della zona del boss
  const gruppo = new THREE.Group();
  for (const b of geo.cancelli.filter((x) => !x.solido)) {
    const sbarra = new THREE.Mesh(unita, mat(colore(b.c)));
    sbarra.scale.set(b.w, b.h, b.d);
    sbarra.position.set(b.x, b.y + b.h / 2, b.z);
    sbarra.castShadow = true;
    gruppo.add(sbarra);
  }
  fondi(gruppo);
  scene.add(gruppo);
  const cancello = { gruppo, scatole: geo.cancelli.filter((b) => b.solido).map(box3) };

  // ── boss
  const luogoBoss = luogoDelBoss(livello)!;
  const dati = luogoBoss.boss;
  const bossPos = new THREE.Vector3(...posizione({ luogo: luogoBoss.id, x: dati.x, z: dati.z }));
  const modello = (MODELLI_BOSS[dati.aspetto] ?? MODELLI_BOSS.sindaco)();
  fondi(modello.gruppo);
  modello.gruppo.position.copy(bossPos);
  scene.add(modello.gruppo);
  lontani.push({ o: modello.gruppo, pos: bossPos, max: 70 });
  animated.push(modello.anima);

  // ── forzieri
  const legno = mat(0x8a5a32), coperchio = mat(0xa06a3a), oro = mat(0xffc928);
  const chests: Chest[] = geo.forzieri.map(({ id, pos: [x, y, z], tag }) => {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 1), legno);
    base.position.y = 0.4;
    base.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.15, 1.05), oro);
    band.position.y = 0.6;
    const lid = new THREE.Group();
    lid.position.set(0, 0.8, -0.5);
    const lidM = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.35, 1.05), coperchio);
    lidM.position.set(0, 0.17, 0.5);
    lidM.castShadow = true;
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.1), oro);
    lock.position.set(0, 0.1, 1.05);
    lid.add(lidM, lock);
    group.add(base, band, lid);
    fondi(group);
    group.position.set(x, y, z);
    scene.add(group);
    lontani.push({ o: group, pos: group.position, max: 45 });
    colliders.push(box3({ x, y, z, w: 1.4, h: 0.8, d: 1 }));
    return { id, pos: new THREE.Vector3(x, y, z), tags: tag, lid };
  });

  // ── mucchi di materiale per costruire
  const cubetto = new THREE.BoxGeometry(0.55, 0.55, 0.55);
  const aspetti = new Map<MaterialeId, THREE.Material>();
  const mucchi = geo.mucchi.map(({ pos, materiale }) => {
    if (!aspetti.has(materiale)) aspetti.set(materiale, materiale3d(materiale));
    const gruppo = new THREE.Group();
    for (const [dx, dy, dz, rot] of [[-0.32, 0.28, 0.1, 0.2], [0.34, 0.28, -0.05, -0.3], [0, 0.83, 0, 0.6]]) {
      const c = new THREE.Mesh(cubetto, aspetti.get(materiale)!);
      c.position.set(dx, dy, dz);
      c.rotation.y = rot;
      c.castShadow = true;
      gruppo.add(c);
    }
    fondi(gruppo);
    gruppo.position.set(...pos);
    scene.add(gruppo);
    return { pos: new THREE.Vector3(...pos), materiale, gruppo };
  });

  // ── personaggi
  const npcs: Npc[] = personaggiDelLivello(livello).map((p) => {
    const casa = new THREE.Vector3(...posizione(p));
    const avatar = new Avatar(aspetto(p.aspetto));
    fondi(avatar.root);
    avatar.root.rotation.y = THREE.MathUtils.degToRad(p.gira);
    const tag = label(p.ruolo === 'negozio' ? `${nomeDi(p)} · negozio` : nomeDi(p), '#fff', 0.8);
    const mark = label('!', '#ffd23c', 1.4);
    const gruppoNpc = new THREE.Group();
    gruppoNpc.add(avatar.root, tag, mark);
    scene.add(gruppoNpc);
    // chi gioca a nascondino si sposta, quindi non blocca il passaggio
    if (p.missione?.tipo !== 'nascondino') colliders.push(box3({ x: casa.x, y: casa.y, z: casa.z, w: 1, h: HEIGHT, d: 0.8 }));
    const npc: Npc = { id: p.id, dati: p, pos: casa.clone(), casa, avatar, mark, tag };
    lontani.push({ o: gruppoNpc, pos: npc.pos, max: 45 });
    animated.push((t) => {
      avatar.root.position.copy(npc.pos);
      tag.position.set(npc.pos.x, npc.pos.y + 3.2, npc.pos.z);
      mark.position.set(npc.pos.x, npc.pos.y + 4.1 + Math.sin(t * 4) * 0.12, npc.pos.z);
    });
    return npc;
  });

  return {
    // un po' di margine, così la telecamera non si appoggia ai muri e non ci guarda dentro
    colliders, camBlockers: camBlockers.map((b) => b.clone().expandByScalar(0.3)), cancello, chests, npcs, mucchi,
    boss: { dati, pos: bossPos, fuori: new THREE.Vector3(...posizione({ luogo: luogoBoss.id, ...dati.fuori })) },
    partenza: new THREE.Vector3(...posizione(MONDO.partenza)),
    coins: geo.monete.map((c) => new THREE.Vector3(...c)),
    vista: (p) => lontani.forEach((l) => (l.o.visible = l.pos.distanceTo(p) < l.max)),
    setBuio: (f) => {
      matLuci.emissiveIntensity = f * 1.6;
      monte.color.set(0x7d93bd).multiplyScalar(1 - f * 0.75);
      monteScuro.color.set(0x6a80ac).multiplyScalar(1 - f * 0.75);
    },
    update: (t) => animated.forEach((f) => f(t))
  };
}
