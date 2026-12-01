/**
 * Regole della costruzione: materiali, blocchi del terreno personale e calcolo della cella toccata.
 * Niente grafica qui: le usano sia il gioco sia `npm test`.
 */
export const MATERIALI = [
  { id: 'legno', nome: 'Legno', prezzo: 8 },
  { id: 'pietra', nome: 'Pietra', prezzo: 10 },
  { id: 'mattoni', nome: 'Mattoni', prezzo: 12 }
] as const;
export type MaterialeId = (typeof MATERIALI)[number]['id'];
export const eMateriale = (x: unknown): x is MaterialeId => MATERIALI.some((m) => m.id === x);
export const nomeMateriale = (id: MaterialeId) => MATERIALI.find((m) => m.id === id)!.nome;

/** quanti pezzi si comprano alla volta e quanti se ne trovano in ogni mucchio */
export const PEZZI_NEGOZIO = 10;
export const PEZZI_MUCCHIO = 4;
/** secondi prima che un mucchio raccolto ricompaia */
export const RICOMPARSA_MUCCHIO = 90;
/** lato di un blocco: due blocchi fanno una porta (il personaggio è alto 2,4) */
export const LATO = 1.5;
/** limite ai blocchi, per non rallentare i telefoni */
export const MAX_BLOCCHI = 600;
const KIT: Record<MaterialeId, number> = { legno: 20, pietra: 10, mattoni: 10 };

export type Cella = [x: number, y: number, z: number];
/** dimensioni del terreno, in celle */
export interface Griglia { celle: number; alto: number }

/** La parte di partita che serve per costruire. */
export interface Edilizia {
  materiali: Record<MaterialeId, number>;
  /** "x,y,z" della cella → materiale */
  costruzione: Record<string, MaterialeId>;
  /** il kit iniziale è già stato regalato */
  kit: boolean;
}

export const ediliziaVuota = (): Edilizia => ({ materiali: { legno: 0, pietra: 0, mattoni: 0 }, costruzione: {}, kit: false });

export const chiaveCella = (c: Cella) => c.join(',');
export const cellaDa = (k: string) => k.split(',').map(Number) as Cella;
export const dentroGriglia = ([x, y, z]: Cella, g: Griglia) =>
  [x, y, z].every(Number.isInteger) && x >= 0 && z >= 0 && y >= 0 && x < g.celle && z < g.celle && y < g.alto;

/** Regala il kit la prima volta; restituisce cosa c'era dentro, o null se l'aveva già avuto. */
export function regalaKit(s: Edilizia): Record<MaterialeId, number> | null {
  if (s.kit) return null;
  s.kit = true;
  for (const m of MATERIALI) s.materiali[m.id] += KIT[m.id];
  return KIT;
}

export type Esito = 'ok' | 'finito' | 'pieno' | 'fuori' | 'occupata';
export function metti(s: Edilizia, g: Griglia, c: Cella, m: MaterialeId): Esito {
  if (!dentroGriglia(c, g)) return 'fuori';
  if (s.costruzione[chiaveCella(c)]) return 'occupata';
  if (Object.keys(s.costruzione).length >= MAX_BLOCCHI) return 'pieno';
  if (s.materiali[m] <= 0) return 'finito';
  s.materiali[m]--;
  s.costruzione[chiaveCella(c)] = m;
  return 'ok';
}

/** Toglie un blocco e restituisce il materiale a chi gioca. */
export function togli(s: Edilizia, c: Cella): MaterialeId | null {
  const k = chiaveCella(c);
  const m = s.costruzione[k];
  if (!m) return null;
  delete s.costruzione[k];
  s.materiali[m]++;
  return m;
}

export interface Mossa { tipo: 'messo' | 'tolto'; cella: Cella; materiale: MaterialeId }
export function annulla(s: Edilizia, g: Griglia, mossa: Mossa) {
  if (mossa.tipo === 'messo') togli(s, mossa.cella);
  else metti(s, g, mossa.cella, mossa.materiale);
}

/** Scarta i dati non validi (backup modificati, versioni diverse) senza perdere il resto. */
export function pulisciEdilizia(raw: Partial<Edilizia>): Edilizia {
  const s = ediliziaVuota();
  s.kit = raw.kit === true;
  for (const { id } of MATERIALI) {
    const n = raw.materiali?.[id];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) s.materiali[id] = Math.floor(n);
  }
  for (const [k, m] of Object.entries(raw.costruzione ?? {})) {
    if (/^\d+,\d+,\d+$/.test(k) && eMateriale(m) && Object.keys(s.costruzione).length < MAX_BLOCCHI) s.costruzione[k] = m;
  }
  return s;
}

export interface Tocco {
  /** il blocco toccato; null = il prato */
  colpita: Cella | null;
  /** la cella libera davanti alla faccia toccata, dove va il blocco nuovo; null = sarebbe fuori dal terreno */
  davanti: Cella | null;
}

/**
 * Segue il raggio dalla telecamera cella per cella fino al primo blocco o al prato.
 * Origine e direzione sono in celle, con (0,0,0) nell'angolo del terreno. null = il tocco è fuori.
 */
export function cellaToccata(o: Cella, d: Cella, g: Griglia, costruzione: Record<string, MaterialeId>): Tocco | null {
  const lim: Cella = [g.celle, g.alto, g.celle];
  let entra = 0, esce = Infinity;
  for (let i = 0; i < 3; i++) {
    if (d[i] === 0) {
      if (o[i] < 0 || o[i] > lim[i]) return null;
      continue;
    }
    const a = -o[i] / d[i], b = (lim[i] - o[i]) / d[i];
    entra = Math.max(entra, Math.min(a, b));
    esce = Math.min(esce, Math.max(a, b));
  }
  if (entra >= esce) return null;

  const c = [0, 1, 2].map((i) => Math.min(lim[i] - 1, Math.max(0, Math.floor(o[i] + d[i] * (entra + 1e-6))))) as Cella;
  const passo = d.map(Math.sign);
  const prossimo = d.map((v, i) => (v === 0 ? Infinity : (c[i] + (v > 0 ? 1 : 0) - o[i]) / v));
  let prima: Cella | null = null;
  for (;;) {
    if (costruzione[chiaveCella(c)]) return { colpita: [...c], davanti: prima };
    prima = [...c];
    const asse = prossimo.indexOf(Math.min(...prossimo));
    c[asse] += passo[asse];
    prossimo[asse] += Math.abs(1 / d[asse]);
    if (c[1] < 0) return { colpita: null, davanti: prima };
    if (c[asse] < 0 || c[asse] >= lim[asse]) return null;
  }
}
