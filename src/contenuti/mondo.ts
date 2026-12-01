import luoghiJson from '../../contenuti/luoghi.json';
import personaggiJson from '../../contenuti/personaggi.json';
import nemiciJson from '../../contenuti/nemici.json';
import type { TipoNemico } from '../combattimento';
import { LATO, eMateriale } from '../costruzione';
import type { MaterialeId } from '../costruzione';

/**
 * Il mondo descritto dai dati: luoghi.json e personaggi.json (formato in CLAUDE.md).
 * Niente Three.js qui: queste funzioni le usano sia il gioco sia `npm test`.
 * Assi: x = est, z = sud, y = in alto. Le posizioni nei file sono relative al centro del luogo.
 */
export type Lato = 'n' | 's' | 'e' | 'o';
export type Pos = [x: number, y: number, z: number];

export interface Punto { luogo: string; x: number; z: number; y?: number }

export interface Elemento {
  tipo: string;
  x?: number; y?: number; z?: number;
  larghezza?: number; altezza?: number; profondita?: number; apertura?: number;
  colore?: string; lato?: Lato;
  insegna?: string; tenda?: string; testo?: string;
  /** solo per "blocco": non si scavalca nemmeno col doppio salto */
  invalicabile?: boolean;
  materiale?: MaterialeId;
  nemico?: string; raggio?: number;
  id?: string; tag?: string[];
  punti?: number[][]; da?: number[]; a?: number[]; quante?: number;
  gradini?: number;
  /** l'elemento c'è solo fino a questo livello (es. le transenne davanti a una zona ancora chiusa) */
  fino?: number;
}

export interface Boss {
  nome: string; icona: string; aspetto: string;
  x: number; z: number;
  /** si combatte entrando in questo raggio */
  raggio: number;
  /** dove si torna dopo lo scontro (fuori dal raggio) */
  fuori: { x: number; z: number };
  vita: number; vitaPerLivello: number;
  premio: { monete: number; cristalli: number };
  inizio: string; vittoria: string; sconfitta: string;
}

/** Il terreno personale dove si costruisce: un quadrato di celle col centro in (x, z). */
export interface Terreno {
  x: number; z: number;
  celle: number; alto: number;
  /** dove si aspetta mentre si costruisce: fuori dal quadrato */
  ingresso: { x: number; z: number };
}

/** x0, x1, z0, z1 */
export type Rettangolo = [number, number, number, number];

export interface Luogo {
  id: string; nome: string;
  /** il luogo esiste dal livello indicato in poi */
  livello: number;
  pos: [x: number, z: number];
  area: [larghezza: number, profondita: number];
  /** altezza del suolo (0 se manca): tutte le "y" del luogo partono da qui */
  quota?: number;
  /** pezzi di mappa aggiunti da questo luogo quando si sblocca, relativi al suo centro */
  suolo?: Rettangolo[];
  elementi: Elemento[];
  /** qui i nemici non attaccano mai */
  sicuro?: boolean;
  boss?: Boss;
  terreno?: Terreno;
}

export const TIPI_MISSIONE = ['parla', 'raccogli', 'porta', 'nascondino', 'corsa'] as const;
export interface Missione {
  ordine: number;
  tipo: (typeof TIPI_MISSIONE)[number];
  tag: string[];
  richiesta: string; obiettivo: string; ritorno: string; successo: string;
  /** quello che dice quando la missione è finita (altrimenti usa "frase") */
  dopo?: string;
  premio: { monete: number; cristalli?: number; oggetto?: string };
  /** risposte giuste necessarie per chiuderla (1 se manca) */
  domande?: number;
  oggetto?: { icona: string; nome: string };
  destinatario?: string;
  secondi?: number;
  /** oggetti da raccogliere, nascondigli o anelli */
  punti?: Punto[];
}

export interface Aspetto { pelle: string; maglia: string; pantaloni: string; capelli: string; scarpe?: string; capelliLunghi?: boolean }

export interface Personaggio {
  id: string; nome: string; icona: string;
  luogo: string; x: number; z: number; y?: number;
  /** gradi: 0 = guarda a sud, 90 = a est */
  gira: number;
  /** "sorella" = l'aspetto della sorella di chi gioca */
  aspetto: Aspetto | 'sorella';
  frase: string;
  ruolo?: 'negozio';
  missione?: Missione;
}

export interface Mondo {
  /** la mappa di partenza è l'unione di questi rettangoli, a quota 0; i luoghi possono aggiungerne altri con "suolo" */
  confini: Rettangolo[];
  partenza: Punto;
  luoghi: Luogo[];
  personaggi: Personaggio[];
  nemici: TipoNemico[];
}

export const MONDO: Mondo = {
  ...(luoghiJson as unknown as Omit<Mondo, 'personaggi' | 'nemici'>),
  personaggi: (personaggiJson as unknown as Pick<Mondo, 'personaggi'>).personaggi,
  nemici: (nemiciJson as unknown as Pick<Mondo, 'nemici'>).nemici
};

export const luogoById = (id: string, m = MONDO) => m.luoghi.find((l) => l.id === id);
export const personaggioById = (id: string, m = MONDO) => m.personaggi.find((p) => p.id === id);
export const luoghiDelLivello = (livello: number, m = MONDO) => m.luoghi.filter((l) => l.livello <= livello);
export const personaggiDelLivello = (livello: number, m = MONDO) =>
  m.personaggi.filter((p) => (luogoById(p.luogo, m)?.livello ?? Infinity) <= livello);

/** Il luogo in cui ci si trova; se due si sovrappongono vale il più piccolo. */
export const luogoIn = (x: number, z: number, livello: number, m = MONDO): Luogo | undefined =>
  luoghiDelLivello(livello, m)
    .filter((l) => Math.abs(x - l.pos[0]) <= l.area[0] / 2 && Math.abs(z - l.pos[1]) <= l.area[1] / 2)
    .sort((a, b) => a.area[0] * a.area[1] - b.area[0] * b.area[1])[0];

export const ultimoCapitolo = (m = MONDO) => Math.max(...m.luoghi.map((l) => l.livello));
/**
 * Ogni livello ha le missioni e il boss dei luoghi che sblocca. Finiti i luoghi si ricomincia
 * dal primo capitolo, con tutto aperto e sfide più difficili: con 3 capitoli il livello 4 rifà il primo.
 */
export const capitolo = (livello: number, m = MONDO) => ((livello - 1) % ultimoCapitolo(m)) + 1;

/** Il luogo col boss del livello. */
export const luogoDelBoss = (livello: number, m = MONDO): (Luogo & { boss: Boss }) | null =>
  m.luoghi.find((l): l is Luogo & { boss: Boss } => !!l.boss && l.livello === capitolo(livello, m)) ?? null;

/** I cancelli si chiudono solo se proteggono il boss di questo livello. */
export const bossDietroCancello = (livello: number, m = MONDO) => !!luogoDelBoss(livello, m)?.elementi.some((e) => e.tipo === 'cancello');

export interface Suolo { x0: number; x1: number; z0: number; z1: number; y: number }
/** Il terreno del livello: un rettangolo per ogni pezzo, con la sua altezza. */
export const suoli = (livello: number, m = MONDO): Suolo[] => [
  ...m.confini.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, y: 0 })),
  ...luoghiDelLivello(livello, m).flatMap((l) =>
    (l.suolo ?? []).map(([x0, x1, z0, z1]) => ({ x0: l.pos[0] + x0, x1: l.pos[0] + x1, z0: l.pos[1] + z0, z1: l.pos[1] + z1, y: l.quota ?? 0 }))
  )
];
/** Fin dove arriva in basso il terreno: i dislivelli sono pareti piene. */
export const FONDO = -33;

/** Il personaggio, largo due volte `r`, sta tutto dentro la mappa? */
export const dentroMappa = (x: number, z: number, r: number, terreno: Suolo[]) =>
  [[-r, -r], [r, -r], [-r, r], [r, r]].every(([dx, dz]) => terreno.some((s) => x + dx >= s.x0 && x + dx <= s.x1 && z + dz >= s.z0 && z + dz <= s.z1));

/** Il terreno personale: si costruisce in un posto solo, sempre lo stesso. */
export function luogoDelTerreno(m = MONDO): Luogo & { terreno: Terreno } {
  return m.luoghi.find((l): l is Luogo & { terreno: Terreno } => !!l.terreno)!;
}

/** Da posizione relativa a un luogo a posizione nel mondo. */
export function posizione(p: Punto, m = MONDO): Pos {
  const l = luogoById(p.luogo, m);
  if (!l) throw new Error(`Luogo sconosciuto: ${p.luogo}`);
  return [l.pos[0] + p.x, (l.quota ?? 0) + (p.y ?? 0), l.pos[1] + p.z];
}

// ─────────────────────────── GEOMETRIA ───────────────────────────

/** Scatola allineata agli assi: (x, z) = centro, y = base. */
export interface Blocco {
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  c: string;
  /** ci si sbatte contro e ci si sale sopra */
  solido: boolean;
  /** di notte si accende */
  luce?: boolean;
  /** la telecamera ci si avvicina invece di attraversarlo (es. chiome) */
  chioma?: boolean;
}
export interface Cartello { testo: string; x: number; y: number; z: number; lato: Lato; alto: number }
export interface Forziere { id: string; pos: Pos; tag: string[] }
export interface Geometria {
  blocchi: Blocco[];
  /** ostacoli che non si vedono */
  invisibili: Blocco[];
  cartelli: Cartello[];
  forzieri: Forziere[];
  monete: Pos[];
  /** mucchi di materiale da raccogliere */
  mucchi: { pos: Pos; materiale: MaterialeId }[];
  nemici: { tipo: TipoNemico; pos: Pos; raggio: number }[];
  /** cancelli della zona del boss: spariscono a missioni finite */
  cancelli: Blocco[];
}

/** Campi numerici obbligatori di ogni tipo di elemento (oltre a quelli controllati a parte). */
const CAMPI: Record<string, (keyof Elemento)[]> = {
  pavimento: ['x', 'z', 'larghezza', 'profondita'],
  strisce: ['x', 'z'],
  edificio: ['x', 'z', 'larghezza', 'profondita', 'altezza'],
  blocco: ['x', 'z', 'larghezza', 'profondita', 'altezza'],
  ringhiera: ['x', 'z', 'larghezza'],
  cancello: ['x', 'z', 'larghezza'],
  scala: ['x', 'z', 'larghezza', 'gradini'], transenna: ['x', 'z', 'larghezza'], statua: ['x', 'z'], barca: ['x', 'z'],
  arco: ['x', 'z', 'apertura'],
  albero: ['x', 'z'], limone: ['x', 'z'], panchina: ['x', 'z'], fontana: ['x', 'z'], lampione: ['x', 'z'],
  fioriera: ['x', 'z'], tavolo: ['x', 'z'], scooter: ['x', 'z'], chiosco: ['x', 'z'], canestro: ['x', 'z'],
  cartello: ['x', 'z'], forziere: ['x', 'z'], materiale: ['x', 'z'], nemico: ['x', 'z', 'raggio'], monete: []
};
const CON_COLORE = ['pavimento', 'edificio', 'blocco', 'arco', 'tavolo', 'scooter', 'chiosco', 'barca'];
const CON_LATO = ['scala', 'transenna', 'edificio', 'panchina', 'canestro', 'cartello'];

/** misure di un gradino: più basso di quanto si sale camminando (0,6) */
export const GRADINO = { alto: 0.5, lungo: 0.8 };

const LEGNO = '#8a5a32', FERRO = '#4a5058', BIANCO = '#f4f4f0', PERSIANA = '#3f7a5a', VETRO = '#9fd0e8', TEGOLA = '#c4623d';

/** Trasforma i luoghi del livello in scatole, cartelli, forzieri e monete. */
export function costruisci(livello: number, m = MONDO): Geometria {
  const g: Geometria = { blocchi: [], invisibili: [], cartelli: [], forzieri: [], monete: [], mucchi: [], nemici: [], cancelli: [] };
  let strato = 0;

  for (const l of luoghiDelLivello(livello, m)) {
    const quota = l.quota ?? 0;
    for (const e of l.elementi) {
      if (e.fino !== undefined && livello > e.fino) continue;
      const x = l.pos[0] + (e.x ?? 0), z = l.pos[1] + (e.z ?? 0), y = quota + (e.y ?? 0);
      const w = e.larghezza ?? 0, h = e.altezza ?? 0, d = e.profondita ?? 0;
      const c = e.colore ?? BIANCO;
      const aggiungi = (solido: boolean, bx: number, by: number, bz: number, bw: number, bh: number, bd: number, bc: string, chioma = false) =>
        g.blocchi.push({ x: bx, y: by, z: bz, w: bw, h: bh, d: bd, c: bc, solido, ...(chioma ? { chioma } : {}) });
      /** scatola relativa all'elemento */
      const pieno = (dx: number, dy: number, dz: number, bw: number, bh: number, bd: number, bc: string) => aggiungi(true, x + dx, y + dy, z + dz, bw, bh, bd, bc);
      const finto = (dx: number, dy: number, dz: number, bw: number, bh: number, bd: number, bc: string, chioma = false) =>
        aggiungi(false, x + dx, y + dy, z + dz, bw, bh, bd, bc, chioma);

      /** scatola appoggiata alla facciata: u = spostamento laterale, esce di `sp` */
      const facciata = (lato: Lato, u: number, by: number, lw: number, lh: number, sp: number, bc: string) => {
        const s = lato === 's' || lato === 'e' ? 1 : -1;
        if (lato === 'n' || lato === 's') finto(u, by, s * (d / 2 + sp / 2), lw, lh, sp, bc);
        else finto(s * (w / 2 + sp / 2), by, u, sp, lh, lw, bc);
      };

      switch (e.tipo) {
        case 'pavimento':
          // ogni pavimento è un filo più alto del precedente, così i colori non sfarfallano
          finto(0, 0, 0, w, 0.03 + strato++ * 0.008, d, c);
          break;
        case 'strisce': {
          const alto = 0.03 + strato++ * 0.008;
          for (let i = -2; i <= 2; i++) finto(0, 0, i * 1.35, 3.4, alto, 0.7, BIANCO);
          break;
        }
        case 'blocco':
          pieno(0, 0, 0, w, h, d, c);
          if (e.invalicabile) g.invisibili.push({ x, y: y + h, z, w, h: 20, d, c: '', solido: true });
          break;
        case 'edificio': {
          const lato = e.lato ?? 's';
          const lungo = lato === 'n' || lato === 's' ? w : d;
          pieno(0, 0, 0, w, h, d, c);
          finto(0, h, 0, w + 0.5, 0.35, d + 0.5, BIANCO);
          finto(0, h + 0.35, 0, w - 0.4, 0.5, d - 0.4, TEGOLA);
          finto(0, h + 0.85, 0, w * 0.6, 0.5, d * 0.6, TEGOLA);
          facciata(lato, 0, 0, 1.7, 2.8, 0.12, LEGNO);
          const colonne = Math.max(1, Math.floor(lungo / 3.6));
          for (let i = 0; i < colonne; i++) {
            const u = ((i - (colonne - 1) / 2) * lungo) / colonne;
            for (let by = e.insegna ? 5 : 4.2; by + 1.9 < h; by += 3) {
              facciata(lato, u, by, 1, 1.5, 0.08, VETRO);
              facciata(lato, u - 0.78, by, 0.5, 1.5, 0.16, PERSIANA);
              facciata(lato, u + 0.78, by, 0.5, 1.5, 0.16, PERSIANA);
              facciata(lato, u, by - 0.2, 2.2, 0.16, 0.4, BIANCO);
            }
            if (Math.abs(u) > 1.9) facciata(lato, u, 1.1, 1.5, 1.5, 0.08, VETRO);
          }
          if (e.tenda) {
            const n = Math.floor((lungo - 1) / 1.2);
            for (let i = 0; i < n; i++) facciata(lato, (i - (n - 1) / 2) * 1.2, 2.95, 1.2, 0.2, 1.5, i % 2 ? BIANCO : e.tenda === BIANCO ? '#e0453c' : e.tenda);
          }
          if (e.insegna) {
            const s = lato === 's' || lato === 'e' ? 0.2 : -0.2;
            const inX = lato === 'e' || lato === 'o';
            g.cartelli.push({
              testo: e.insegna, lato, alto: 1.1, y: y + 3.95,
              x: x + (inX ? Math.sign(s) * (w / 2) + s : 0), z: z + (inX ? 0 : Math.sign(s) * (d / 2) + s)
            });
          }
          break;
        }
        case 'ringhiera':
          pieno(0, 0, 0, w, 1.1, 0.3, BIANCO);
          for (let u = -w / 2 + 0.2; u <= w / 2; u += 4) finto(u, 0, 0, 0.5, 1.4, 0.5, '#e0c890');
          break;
        case 'cancello':
          for (let u = -w / 2 + 0.3; u < w / 2; u += 0.6) g.cancelli.push({ x: x + u, y, z, w: 0.18, h: 3.6, d: 0.18, c: FERRO, solido: false });
          g.cancelli.push({ x, y: y + 2.8, z, w, h: 0.2, d: 0.25, c: FERRO, solido: false });
          // la parte che blocca il passaggio: invisibile e più alta di un doppio salto
          g.cancelli.push({ x, y, z, w, h: 24, d: 0.5, c: '', solido: true });
          break;
        case 'arco': {
          const meta = (e.apertura ?? 6) / 2;
          finto(0, 5.4, 0, 1.6, 1.2, meta * 2, c, true);
          finto(0, 6.6, 0, 1.9, 0.3, meta * 2, TEGOLA);
          break;
        }
        case 'scala': {
          // scende verso "lato"; ogni gradino è abbastanza basso da salirci camminando
          const n = e.gradini ?? 0;
          const inX = e.lato === 'e' || e.lato === 'o';
          const s = e.lato === 's' || e.lato === 'e' ? 1 : -1;
          for (let i = 0; i < n; i++) {
            const u = s * (i + 0.5) * GRADINO.lungo;
            pieno(inX ? u : 0, 0, inX ? 0 : u, inX ? GRADINO.lungo : w, (n - i) * GRADINO.alto, inX ? w : GRADINO.lungo, i % 2 ? '#e6dcc4' : '#d2c29c');
          }
          break;
        }
        case 'transenna': {
          const inX = e.lato === 'e' || e.lato === 'o';
          const n = Math.max(1, Math.round(w));
          for (let i = 0; i < n; i++) {
            const u = -w / 2 + ((i + 0.5) * w) / n;
            finto(inX ? 0 : u, 0.6, inX ? u : 0, inX ? 0.15 : w / n, 0.5, inX ? w / n : 0.15, i % 2 ? BIANCO : '#ff8a3c');
          }
          pieno(0, 0, 0, inX ? 0.3 : w, 0.6, inX ? w : 0.3, FERRO);
          break;
        }
        case 'statua':
          pieno(0, 0, 0, 2.4, 0.5, 2.4, '#b8b8c4');
          pieno(0, 0.5, 0, 1.5, 1.8, 1.5, '#d6d6de');
          finto(0, 2.3, 0, 0.9, 1.5, 0.6, '#f4f4f0');
          finto(0, 3.8, 0, 0.55, 0.6, 0.55, '#f4f4f0');
          finto(0.5, 2.9, 0.2, 0.25, 0.7, 0.5, '#e4e4ea');
          finto(0.5, 3, 0.55, 0.5, 0.6, 0.12, '#c9ad78');
          break;
        case 'barca':
          finto(0, 0, 0, 1.9, 0.7, 4.6, c);
          finto(0, 0.15, 2.6, 1.2, 0.65, 0.8, c);
          finto(0, 0.7, 0, 2.1, 0.14, 4.8, BIANCO);
          finto(0, 0.75, -0.9, 1.2, 1, 1.5, BIANCO);
          finto(0, 1.2, -0.12, 0.9, 0.4, 0.1, VETRO);
          finto(0, 0.7, 1.4, 0.14, 2, 0.14, LEGNO);
          break;
        case 'albero':
          pieno(0, 0, 0, 0.8, 3.4, 0.8, LEGNO);
          finto(0, 3, 0, 3.4, 2.2, 3.4, '#3fae46', true);
          finto(0, 5.2, 0, 2.2, 1.1, 2.2, '#5cbf4a');
          break;
        case 'limone':
          pieno(0, 0, 0, 0.6, 2.2, 0.6, LEGNO);
          finto(0, 2, 0, 2.6, 1.9, 2.6, '#2c8a3a', true);
          finto(0, 3.9, 0, 1.6, 0.7, 1.6, '#3f9a3a');
          for (const [a, b, q] of [[1.35, 0.5, 2.5], [-1.35, -0.6, 3], [0.4, 1.35, 3.1], [-0.7, 1.35, 2.3], [0.6, -1.35, 2.4], [-0.5, -1.35, 3.2], [1.35, -0.7, 3.2]])
            finto(a, q, b, 0.42, 0.5, 0.42, '#ffe23c');
          break;
        case 'panchina': {
          const inX = e.lato === 'e' || e.lato === 'o';
          const s = e.lato === 's' || e.lato === 'e' ? -1 : 1;
          pieno(0, 0, 0, inX ? 0.8 : 2.4, 0.55, inX ? 2.4 : 0.8, LEGNO);
          finto(inX ? s * 0.35 : 0, 0.55, inX ? 0 : s * 0.35, inX ? 0.12 : 2.4, 0.7, inX ? 2.4 : 0.12, LEGNO);
          break;
        }
        case 'fontana':
          pieno(0, 0, 0, 4.4, 0.8, 4.4, '#b8b8c4');
          finto(0, 0.78, 0, 3.6, 0.1, 3.6, '#3aa7e8');
          pieno(0, 0.8, 0, 0.8, 1.8, 0.8, '#b8b8c4');
          finto(0, 2.6, 0, 1.8, 0.3, 1.8, '#b8b8c4');
          finto(0, 2.9, 0, 0.5, 0.7, 0.5, '#bfe8ff');
          break;
        case 'lampione':
          pieno(0, 0, 0, 0.3, 4.2, 0.3, FERRO);
          g.blocchi.push({ x, y: y + 4.2, z, w: 0.8, h: 0.8, d: 0.8, c: '#fff2a0', solido: false, luce: true });
          finto(0, 5, 0, 1, 0.15, 1, FERRO);
          break;
        case 'fioriera':
          pieno(0, 0, 0, 1.6, 0.7, 1.6, TEGOLA);
          finto(0, 0.7, 0, 1.3, 0.35, 1.3, '#3f9a3a');
          for (const [a, b, fiore] of [[-0.35, -0.3, '#e0453c'], [0.35, -0.2, '#ff7ac8'], [0, 0.35, '#ffc928']] as const) finto(a, 1, b, 0.35, 0.3, 0.35, fiore);
          break;
        case 'tavolo':
          pieno(0, 0, 0, 1.8, 0.95, 1.8, BIANCO);
          finto(0, 0.95, 0, 0.14, 2.3, 0.14, FERRO);
          finto(0, 3.2, 0, 3.4, 0.22, 3.4, c, true);
          finto(0, 3.42, 0, 1.8, 0.22, 1.8, BIANCO);
          break;
        case 'scooter':
          pieno(0, 0.25, 0, 1.7, 0.6, 0.5, c);
          finto(-0.65, 0, 0, 0.5, 0.5, 0.2, '#1a1a1f');
          finto(0.65, 0, 0, 0.5, 0.5, 0.2, '#1a1a1f');
          finto(-0.25, 0.85, 0, 0.8, 0.18, 0.45, '#3a2a1a');
          finto(0.7, 0.85, 0, 0.16, 0.6, 0.4, c);
          finto(0.65, 1.4, 0, 0.12, 0.12, 0.9, FERRO);
          break;
        case 'chiosco':
          pieno(0, 0, 0, 4, 1.1, 1.2, '#c08a50');
          for (const dx of [-1.85, 1.85]) finto(dx, 0, -0.5, 0.25, 3.5, 0.25, LEGNO);
          for (let i = 0; i < 6; i++) finto(-2 + i * 0.8, 3.5, -0.4, 0.8, 0.25, 2.8, i % 2 ? BIANCO : c, true);
          g.cartelli.push({ testo: 'NEGOZIO', x, y: y + 4.35, z: z + 0.9, lato: 's', alto: 0.8 });
          break;
        case 'canestro': {
          const s = e.lato === 's' ? 1 : e.lato === 'n' ? -1 : 0;
          const t = e.lato === 'e' ? 1 : e.lato === 'o' ? -1 : 0;
          pieno(0, 0, 0, 0.35, 3.8, 0.35, FERRO);
          finto(t * 0.25, 3.4, s * 0.25, t ? 0.15 : 2.2, 1.5, t ? 2.2 : 0.15, BIANCO);
          finto(t * 0.85, 3.5, s * 0.85, 0.9, 0.12, 0.9, '#ff8a3c');
          break;
        }
        case 'cartello':
          pieno(0, 0, 0, 0.2, 2, 0.2, FERRO);
          g.cartelli.push({
            testo: e.testo ?? '', lato: e.lato ?? 's', alto: 0.7, y: y + 2.3,
            x: x + (e.lato === 'e' ? 0.15 : e.lato === 'o' ? -0.15 : 0), z: z + (e.lato === 'n' ? -0.15 : e.lato === 'e' || e.lato === 'o' ? 0 : 0.15)
          });
          break;
        case 'forziere':
          g.forzieri.push({ id: e.id ?? '', pos: [x, y, z], tag: e.tag ?? [] });
          break;
        case 'materiale':
          g.mucchi.push({ pos: [x, y, z], materiale: e.materiale! });
          break;
        case 'nemico':
          g.nemici.push({ tipo: m.nemici.find((n) => n.id === e.nemico)!, pos: [x, y, z], raggio: e.raggio! });
          break;
        case 'monete': {
          for (const p of e.punti ?? []) {
            const [px, py, pz] = p.length === 3 ? p : [p[0], 0, p[1]];
            g.monete.push([l.pos[0] + px, quota + py, l.pos[1] + pz]);
          }
          if (e.da && e.a && e.quante)
            for (let i = 0; i < e.quante; i++) {
              const f = e.quante === 1 ? 0 : i / (e.quante - 1);
              g.monete.push([l.pos[0] + e.da[0] + (e.a[0] - e.da[0]) * f, quota, l.pos[1] + e.da[1] + (e.a[1] - e.da[1]) * f]);
            }
          break;
        }
        default:
          throw new Error(`${l.id}: tipo di elemento sconosciuto "${e.tipo}"`);
      }
    }
  }
  return g;
}

// ─────────────────────────── CONTROLLI ───────────────────────────

const testo = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';
const numero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const COLORE = /^#[0-9a-f]{6}$/i;

/** Segnaposto ammessi nei testi: un errore di battitura finirebbe sullo schermo. */
const SEGNAPOSTO = ['nome', 'sorella', 'n', 'tot', 'secondi'];

/** Elenco dei problemi di luoghi.json e personaggi.json (vuoto = tutto a posto). */
export function controllaMondo(m: Mondo, tagNoti: Set<string>, oggettiNegozio: Set<string>): string[] {
  const err: string[] = [];
  const doppi = (cosa: string, ids: unknown[]) => ids.forEach((id, i) => ids.indexOf(id) !== i && err.push(`${cosa} ripetuto: ${String(id)}`));
  const controllaTesto = (dove: string, campo: string, t: unknown) => {
    if (!testo(t)) return void err.push(`${dove}: manca "${campo}"`);
    for (const [, s] of t.matchAll(/\{([^}]*)\}/g)) if (!SEGNAPOSTO.includes(s)) err.push(`${dove}: segnaposto sconosciuto {${s}} in "${campo}"`);
  };
  const controllaPunto = (dove: string, p: Punto, livello: number) => {
    const l = luogoById(p?.luogo, m);
    if (!l) return void err.push(`${dove}: luogo sconosciuto "${p?.luogo}"`);
    if (l.livello > livello) err.push(`${dove}: usa "${l.id}", che si sblocca dopo`);
    if (!numero(p.x) || !numero(p.z) || (p.y !== undefined && !numero(p.y))) err.push(`${dove}: posizione non valida`);
  };
  const controllaTag = (dove: string, tag: unknown) => {
    if (!Array.isArray(tag) || tag.length === 0) return void err.push(`${dove}: mancano i "tag"`);
    for (const t of tag) if (!tagNoti.has(t)) err.push(`${dove}: tag sconosciuto "${t}"`);
  };

  doppi('luogo', m.luoghi.map((l) => l.id));
  doppi('personaggio', m.personaggi.map((p) => p.id));
  doppi('forziere', m.luoghi.flatMap((l) => l.elementi.filter((e) => e.tipo === 'forziere').map((e) => e.id)));
  doppi('"ordine" di missione', m.personaggi.filter((p) => p.missione).map((p) => p.missione!.ordine));
  if (!m.confini?.length || !m.confini.every((r) => r.length === 4 && r.every(numero) && r[0] < r[1] && r[2] < r[3])) err.push('"confini" non validi');
  controllaPunto('partenza', m.partenza, 1);

  for (const l of m.luoghi) {
    if (!testo(l.id) || !testo(l.nome)) err.push(`luogo senza id o nome: ${l.id}`);
    if (!Number.isInteger(l.livello) || l.livello < 1) err.push(`${l.id}: "livello" non valido`);
    if (![l.pos, l.area].every((c) => Array.isArray(c) && c.length === 2 && c.every(numero))) err.push(`${l.id}: "pos" o "area" non validi`);
    if (l.quota !== undefined && !numero(l.quota)) err.push(`${l.id}: "quota" non valida`);
    if (l.suolo && !l.suolo.every((r) => r.length === 4 && r.every(numero) && r[0] < r[1] && r[2] < r[3])) err.push(`${l.id}: "suolo" non valido`);
    l.elementi.forEach((e, i) => {
      const dove = `${l.id}, elemento ${i + 1} (${e.tipo})`;
      if (!CAMPI[e.tipo]) return void err.push(`${dove}: tipo sconosciuto`);
      for (const campo of CAMPI[e.tipo]) if (!numero(e[campo])) err.push(`${dove}: manca "${campo}"`);
      if (CON_COLORE.includes(e.tipo) && !COLORE.test(e.colore ?? '')) err.push(`${dove}: "colore" non valido (serve #rrggbb)`);
      if (e.tenda !== undefined && !COLORE.test(e.tenda)) err.push(`${dove}: "tenda" non valida`);
      if (CON_LATO.includes(e.tipo) && !['n', 's', 'e', 'o'].includes(e.lato ?? '')) err.push(`${dove}: "lato" deve essere n, s, e oppure o`);
      if (e.tipo === 'materiale' && !eMateriale(e.materiale)) err.push(`${dove}: materiale sconosciuto "${e.materiale}"`);
      if (e.tipo === 'nemico') {
        if (!m.nemici.some((n) => n.id === e.nemico)) err.push(`${dove}: nemico sconosciuto "${e.nemico}"`);
        if (l.sicuro) err.push(`${dove}: "${l.id}" è un luogo sicuro`);
      }
      if (e.tipo === 'cartello' && !testo(e.testo)) err.push(`${dove}: manca "testo"`);
      if (e.tipo === 'forziere') {
        if (!testo(e.id)) err.push(`${dove}: manca "id"`);
        controllaTag(dove, e.tag);
      }
      if (e.tipo === 'monete') {
        const linea = e.da?.length === 2 && e.a?.length === 2 && [...e.da, ...e.a].every(numero) && Number.isInteger(e.quante) && e.quante! > 0;
        const punti = !!e.punti?.length && e.punti.every((p) => (p.length === 2 || p.length === 3) && p.every(numero));
        if (!linea && !punti) err.push(`${dove}: servono "punti" oppure "da", "a" e "quante"`);
      }
    });
    if (l.boss) {
      const b = l.boss;
      for (const c of ['nome', 'icona', 'aspetto', 'inizio', 'vittoria', 'sconfitta'] as const) controllaTesto(`boss di ${l.id}`, c, b[c]);
      if (![b.x, b.z, b.raggio, b.fuori?.x, b.fuori?.z, b.vita, b.vitaPerLivello, b.premio?.monete, b.premio?.cristalli].every(numero)) err.push(`boss di ${l.id}: manca un numero`);
      else if (Math.hypot(b.fuori.x - b.x, b.fuori.z - b.z) <= b.raggio + 1) err.push(`boss di ${l.id}: "fuori" è troppo vicino, lo scontro ricomincerebbe subito`);
    }
  }
  doppi('nemico', m.nemici.map((n) => n.id));
  for (const n of m.nemici) {
    for (const c of ['id', 'nome', 'aspetto'] as const) if (!testo(n[c])) err.push(`nemico ${n.id}: manca "${c}"`);
    if (n.quando !== 'sempre' && n.quando !== 'notte') err.push(`nemico ${n.id}: "quando" deve essere sempre oppure notte`);
    for (const c of ['vita', 'danno', 'velocita', 'vista', 'premio'] as const) if (!numero(n[c]) || n[c] <= 0) err.push(`nemico ${n.id}: "${c}" non valido`);
  }
  if (!luogoById(m.partenza.luogo, m)?.sicuro) err.push('il luogo di partenza deve essere sicuro');
  const terreni = m.luoghi.filter((l) => l.terreno);
  if (terreni.length !== 1 || terreni[0].livello !== 1) err.push('serve un solo "terreno", in un luogo del livello 1');
  for (const { id, terreno: t } of terreni) {
    if (![t!.x, t!.z, t!.ingresso?.x, t!.ingresso?.z].every(numero) || ![t!.celle, t!.alto].every((n) => Number.isInteger(n) && n > 0)) err.push(`terreno di ${id}: manca un numero`);
    else if (Math.max(Math.abs(t!.ingresso.x - t!.x), Math.abs(t!.ingresso.z - t!.z)) < (t!.celle * LATO) / 2 + 1) err.push(`terreno di ${id}: "ingresso" deve stare fuori dal quadrato`);
  }
  for (let c = 1; c <= ultimoCapitolo(m); c++) {
    const boss = m.luoghi.filter((l) => l.boss && l.livello === c).length;
    if (boss !== 1) err.push(`il livello ${c} deve avere un solo boss (ne ha ${boss})`);
    if (!m.personaggi.some((p) => p.missione && luogoById(p.luogo, m)?.livello === c)) err.push(`il livello ${c} non ha missioni`);
  }

  if (m.personaggi.filter((p) => p.ruolo === 'negozio' && luogoById(p.luogo, m)?.livello === 1).length !== 1) err.push('serve un solo negoziante, in un luogo del livello 1');

  for (const p of m.personaggi) {
    const livello = luogoById(p.luogo, m)?.livello ?? 1;
    controllaTesto(p.id, 'nome', p.nome);
    controllaTesto(p.id, 'icona', p.icona);
    controllaTesto(p.id, 'frase', p.frase);
    controllaPunto(p.id, p, livello);
    if (!numero(p.gira)) err.push(`${p.id}: manca "gira"`);
    if (p.ruolo !== undefined && p.ruolo !== 'negozio') err.push(`${p.id}: ruolo sconosciuto "${p.ruolo as string}"`);
    if (p.aspetto !== 'sorella') {
      for (const c of ['pelle', 'maglia', 'pantaloni', 'capelli'] as const) if (!COLORE.test(p.aspetto?.[c] ?? '')) err.push(`${p.id}: colore "${c}" non valido`);
      if (p.aspetto?.scarpe !== undefined && !COLORE.test(p.aspetto.scarpe)) err.push(`${p.id}: colore "scarpe" non valido`);
    }
    const q = p.missione;
    if (!q) continue;
    const dove = `missione di ${p.id}`;
    if (p.ruolo) err.push(`${dove}: chi ha un ruolo non può avere una missione`);
    if (!numero(q.ordine)) err.push(`${dove}: manca "ordine"`);
    if (!TIPI_MISSIONE.includes(q.tipo)) err.push(`${dove}: tipo sconosciuto "${q.tipo}"`);
    for (const c of ['richiesta', 'obiettivo', 'ritorno', 'successo'] as const) controllaTesto(dove, c, q[c]);
    if (q.dopo !== undefined) controllaTesto(dove, 'dopo', q.dopo);
    controllaTag(dove, q.tag);
    if (!numero(q.premio?.monete)) err.push(`${dove}: manca "premio.monete"`);
    if (q.premio?.oggetto && !oggettiNegozio.has(q.premio.oggetto)) err.push(`${dove}: oggetto sconosciuto "${q.premio.oggetto}"`);
    if (q.domande !== undefined && (!Number.isInteger(q.domande) || q.domande < 1)) err.push(`${dove}: "domande" non valido`);
    if (q.tipo === 'raccogli' || q.tipo === 'nascondino' || q.tipo === 'corsa') {
      if (!q.punti?.length) err.push(`${dove}: mancano i "punti"`);
      q.punti?.forEach((x, i) => controllaPunto(`${dove}, punto ${i + 1}`, x, livello));
    }
    if (q.tipo === 'raccogli' || q.tipo === 'porta') {
      if (!testo(q.oggetto?.icona) || !testo(q.oggetto?.nome)) err.push(`${dove}: manca "oggetto" (icona e nome)`);
    }
    if (q.tipo === 'corsa' && !(numero(q.secondi) && q.secondi > 0)) err.push(`${dove}: manca "secondi"`);
    if (q.tipo === 'porta') {
      const dest = personaggioById(q.destinatario ?? '', m);
      if (!dest || dest.id === p.id) err.push(`${dove}: destinatario non valido "${q.destinatario}"`);
      else if ((luogoById(dest.luogo, m)?.livello ?? 1) > livello) err.push(`${dove}: il destinatario si sblocca dopo`);
    }
  }
  return err;
}
