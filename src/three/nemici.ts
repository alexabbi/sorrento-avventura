import * as THREE from 'three';
import { ARCO, PREAVVISO, bersaglio, colpisci, creaNemico, inGioco, passoNemico } from '../combattimento';
import type { Giocatrice, Nemico, Ostacolo } from '../combattimento';
import { costruisci } from '../contenuti/mondo';
import { fondi } from './fondi';

const mat = (color: number, emissive = 0, opacity = 1) =>
  new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.6, transparent: opacity < 1, opacity });

type Pezzo = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => THREE.Mesh;
/** Occhi arrabbiati ma buffi, uguali per tutti. */
function faccia(pezzo: Pezzo, y: number, z: number, larghezza: number) {
  const bianco = mat(0xffffff), nero = mat(0x1a1a1f);
  for (const s of [-1, 1]) {
    pezzo(0.24, 0.26, 0.06, s * larghezza, y, z, bianco);
    pezzo(0.11, 0.14, 0.06, s * larghezza * 0.85, y - 0.02, z + 0.04, nero);
    pezzo(0.34, 0.08, 0.08, s * larghezza, y + 0.2, z + 0.03, nero).rotation.z = s * 0.4;
  }
}

/** I modelli dei nemici: la chiave è "aspetto" in nemici.json. Restituiscono l'animazione. */
const MODELLI: Record<string, (pezzo: Pezzo, corpo: THREE.Group) => (t: number) => void> = {
  // un foglio pieno di righe che svolazza
  foglio: (pezzo, corpo) => {
    const carta = mat(0xfffdf2), riga = mat(0x8aa0c8);
    pezzo(1.2, 1.5, 0.12, 0, 1.5, 0, carta);
    pezzo(1, 1.3, 0.1, 0.14, 1.4, -0.14, mat(0xe8e2c8));
    for (const y of [1.2, 1.02, 0.9]) pezzo(0.85, 0.06, 0.04, 0, y, 0.08, riga);
    pezzo(0.3, 0.3, 0.05, 0.36, 2.08, 0.07, mat(0xd8343c));
    faccia(pezzo, 1.72, 0.1, 0.24);
    return (t) => {
      corpo.position.y = Math.sin(t * 4) * 0.2;
      corpo.rotation.z = Math.sin(t * 5) * 0.18;
    };
  },
  // un grosso timbro che saltella
  timbro: (pezzo, corpo) => {
    const legno = mat(0x9a6233);
    pezzo(1.4, 0.35, 1.2, 0, 0.18, 0, mat(0xd8343c));
    pezzo(1.5, 0.5, 1.3, 0, 0.6, 0, legno);
    pezzo(0.7, 0.8, 0.7, 0, 1.2, 0, legno);
    pezzo(1.05, 0.8, 1.05, 0, 1.9, 0, mat(0xb87840));
    faccia(pezzo, 1.92, 0.55, 0.24);
    return (t) => {
      const j = Math.abs(Math.sin(t * 5));
      corpo.position.y = j * 0.35;
      corpo.scale.set(1 + (1 - j) * 0.08, 1 - (1 - j) * 0.1, 1 + (1 - j) * 0.08);
    };
  },
  // un fantasmino viola che brilla nel buio
  ombra: (pezzo, corpo) => {
    const viola = mat(0x8a6ae0, 0x3a2090, 0.88);
    pezzo(1.1, 1.1, 1, 0, 1.35, 0, viola);
    pezzo(0.8, 0.3, 0.75, 0, 2.02, 0, viola);
    for (const [x, z] of [[-0.38, 0.3], [0.38, 0.3], [0, -0.3]]) pezzo(0.3, 0.4, 0.3, x, 0.65, z, viola);
    faccia(pezzo, 1.5, 0.52, 0.25);
    return (t) => {
      corpo.position.y = 0.15 + Math.sin(t * 2.5) * 0.18;
      corpo.rotation.z = Math.sin(t * 1.8) * 0.08;
    };
  }
};

interface Figura {
  n: Nemico;
  gruppo: THREE.Group;
  corpo: THREE.Group;
  anima: (t: number) => void;
  barra: THREE.Sprite;
  sfasa: number;
  /** finché è maggiore di zero la figura "lampeggia" per il colpo ricevuto */
  colpita: number;
}

export interface Evento { tipo: 'colpo' | 'sconfitto'; n: Nemico }

/** I nemici nel mondo: figure 3D, frecce e nuvolette. Le regole sono in src/combattimento.ts. */
export class Nemici {
  readonly lista: Nemico[] = [];
  private figure: Figura[] = [];
  private frecce: { mesh: THREE.Mesh; a: Nemico; vita: number }[] = [];
  private nuvole: { mesh: THREE.Mesh; vel: THREE.Vector3; vita: number }[] = [];
  private readonly geoFreccia = new THREE.BoxGeometry(0.12, 0.12, 1.1);
  private readonly matFreccia = mat(0x8a5a32);
  private readonly geoNuvola = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  private readonly matNuvola = mat(0xffffff, 0x555555);

  constructor(private scene: THREE.Scene, livello: number) {
    for (const { tipo, pos: [x, y, z], raggio } of costruisci(livello).nemici) {
      const n = creaNemico(tipo, x, z, raggio, livello, y);
      const gruppo = new THREE.Group();
      const corpo = new THREE.Group();
      const pezzo: Pezzo = (w, h, d, px, py, pz, m) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        b.position.set(px, py, pz);
        b.castShadow = true;
        corpo.add(b);
        return b;
      };
      const anima = (MODELLI[tipo.aspetto] ?? MODELLI.ombra)(pezzo, corpo);
      fondi(corpo);
      const barra = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xe0453c }));
      barra.position.y = 2.9;
      gruppo.add(corpo, barra);
      gruppo.visible = false;
      scene.add(gruppo);
      this.lista.push(n);
      this.figure.push({ n, gruppo, corpo, anima, barra, sfasa: x + z, colpita: 0 });
    }
  }

  /** C'è un nemico in gioco entro questa distanza? (serve a mostrare i pulsanti per combattere) */
  vicino(g: Giocatrice, distanza: number, notte: boolean): boolean {
    return this.lista.some((n) => inGioco(n, notte) && Math.abs(n.y - g.y) < 5 && Math.hypot(n.x - g.x, n.z - g.z) < distanza);
  }

  colpisci(n: Nemico, forza: number, daX: number, daZ: number): boolean {
    const f = this.figure.find((x) => x.n === n)!;
    f.colpita = 0.25;
    const sconfitto = colpisci(n, forza, daX, daZ);
    if (sconfitto) this.nuvola(n);
    return sconfitto;
  }

  scocca(da: THREE.Vector3, a: Nemico) {
    const mesh = new THREE.Mesh(this.geoFreccia, this.matFreccia);
    mesh.position.copy(da).setY(da.y + 1.5);
    this.scene.add(mesh);
    this.frecce.push({ mesh, a, vita: 1.5 });
  }

  /** I nemici sconfitti non si fanno male: spariscono in una nuvoletta. */
  private nuvola(n: Nemico) {
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(this.geoNuvola, this.matNuvola);
      mesh.position.set(n.x, n.y + 1.2, n.z);
      const a = (i / 8) * Math.PI * 2;
      this.scene.add(mesh);
      this.nuvole.push({ mesh, vel: new THREE.Vector3(Math.cos(a) * 3, 2 + (i % 3), Math.sin(a) * 3), vita: 0.6 });
    }
  }

  /** Avanza di `dt` secondi e racconta cosa è successo. */
  passo(dt: number, t: number, g: Giocatrice, notte: boolean, ostacoli: Ostacolo[]): Evento[] {
    const eventi: Evento[] = [];
    for (const f of this.figure) {
      const { n, gruppo } = f;
      // di giorno le creature della notte non ci sono; le altre si muovono sempre
      const attivo = n.fase === 'sconfitto' || inGioco(n, notte);
      if (attivo && passoNemico(n, dt, g, ostacoli, Math.random)) eventi.push({ tipo: 'colpo', n });
      const eraVisibile = gruppo.visible;
      gruppo.visible = inGioco(n, notte);
      if (eraVisibile && !gruppo.visible && n.fase !== 'sconfitto') {
        // arriva il giorno: torna a casa, pronta per la notte dopo
        this.nuvola(n);
        Object.assign(n, { x: n.casaX, z: n.casaZ, vita: n.vitaMax, fase: 'gira', tempo: 0, meta: null, spintaX: 0, spintaZ: 0 });
      }
      if (!gruppo.visible) continue;
      f.corpo.visible = Math.hypot(n.x - g.x, n.z - g.z) < 45;
      f.anima(t + f.sfasa);
      f.colpita = Math.max(0, f.colpita - dt);
      gruppo.position.set(n.x, n.y, n.z);
      const giro = n.verso - gruppo.rotation.y;
      gruppo.rotation.y += Math.atan2(Math.sin(giro), Math.cos(giro)) * Math.min(1, dt * 10);
      // prima di colpire si gonfia e trema: è il segnale per scappare
      const carica = n.fase === 'carica' ? 1 - n.tempo / PREAVVISO : 0;
      gruppo.scale.setScalar(1 + carica * 0.45 - f.colpita * 1.2);
      gruppo.position.x += carica * Math.sin(t * 60) * 0.06;
      f.barra.visible = n.vita < n.vitaMax;
      f.barra.scale.set((1.4 * n.vita) / n.vitaMax, 0.16, 1);
    }

    this.frecce = this.frecce.filter((x) => {
      x.vita -= dt;
      const meta = new THREE.Vector3(x.a.x, x.a.y + 1.4, x.a.z);
      const resta = meta.distanceTo(x.mesh.position);
      const arriva = resta < 24 * dt + 0.6;
      if (arriva || x.vita <= 0 || !inGioco(x.a, notte)) {
        this.scene.remove(x.mesh);
        if (arriva && inGioco(x.a, notte) && this.colpisci(x.a, ARCO.forza, g.x, g.z)) eventi.push({ tipo: 'sconfitto', n: x.a });
        return false;
      }
      x.mesh.lookAt(meta);
      x.mesh.position.add(meta.sub(x.mesh.position).setLength(24 * dt));
      return true;
    });
    this.nuvole = this.nuvole.filter((x) => {
      x.vita -= dt;
      x.mesh.position.addScaledVector(x.vel, dt);
      x.mesh.scale.setScalar(Math.max(0.01, x.vita / 0.6));
      if (x.vita > 0) return true;
      this.scene.remove(x.mesh);
      return false;
    });
    return eventi;
  }

  bersaglio(g: Giocatrice, portata: number, notte: boolean, ostacoli: Ostacolo[]) {
    return bersaglio(this.lista, g, portata, notte, ostacoli);
  }
}
