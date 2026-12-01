import { choices } from '../challenges/frac';
import type { Topic } from '../challenges/types';
import { PROFILI } from '../profili';
import type { ProfiloId } from '../profili';

/**
 * Formato dei file in contenuti/ (descritto in CLAUDE.md).
 * Niente import.meta.glob qui: queste funzioni le usano sia il gioco sia `npm test`.
 */
export interface Domanda {
  domanda: string;
  /** la prima è quella giusta */
  risposte: string[];
  /** facoltativo: sotto-argomento, per statistiche e ripasso più precisi */
  sezione?: string;
  /** se presente (anche vuota) la risposta è un numero che si può scrivere col tastierino */
  unita?: string;
  spiegazione?: string;
}

/** Identifica una domanda: lo stesso testo (es. "Chi è comparso prima?") può avere risposte diverse. */
export const chiaveDomanda = (d: Domanda) => [d.domanda, ...d.risposte].join('|');

export interface FileDomande {
  materia: string;
  argomento: string;
  fonte?: string;
  aggiunto?: string;
  domande: Domanda[];
}

export type ArgomentiAttivi = Partial<Record<ProfiloId, string[]>>;

const PERCORSO = /contenuti\/domande\/([^/]+)\/([^/]+)\/([^/]+)\.json$/;

/** ".../contenuti/domande/flavia/storia/era-primaria.json" → profilo "flavia", id "storia/era-primaria" */
export function leggiPercorso(percorso: string): { profilo: ProfiloId; id: string } | null {
  const m = percorso.match(PERCORSO);
  const p = m && PROFILI.find((x) => x.id === m[1]);
  return m && p ? { profilo: p.id, id: `${m[2]}/${m[3]}` } : null;
}

const testo = (x: unknown): x is string => typeof x === 'string' && x.trim() !== '';

/** Elenco dei problemi di un file (vuoto = tutto a posto). */
export function controllaFile(percorso: string, dati: unknown): string[] {
  const err: string[] = [];
  if (!leggiPercorso(percorso)) err.push('percorso non valido: serve contenuti/domande/<profilo>/<materia>/<argomento>.json');
  const f = dati as Partial<FileDomande> | null;
  if (!f || typeof f !== 'object') return [...err, 'il file non contiene un oggetto'];
  if (!testo(f.materia)) err.push('manca "materia"');
  if (!testo(f.argomento)) err.push('manca "argomento"');
  if (!Array.isArray(f.domande) || f.domande.length === 0) return [...err, 'manca "domande"'];

  const viste = new Set<string>();
  f.domande.forEach((d, i) => {
    const dove = `domanda ${i + 1}`;
    if (!d || !testo(d.domanda)) return void err.push(`${dove}: manca il testo`);
    if (d.sezione !== undefined && !testo(d.sezione)) err.push(`${dove}: "sezione" vuota`);
    if (d.spiegazione !== undefined && !testo(d.spiegazione)) err.push(`${dove}: "spiegazione" vuota`);
    if (!Array.isArray(d.risposte) || !d.risposte.every(testo)) return void err.push(`${dove}: "risposte" non valide`);
    if (viste.has(chiaveDomanda(d))) err.push(`${dove}: ripetuta ("${d.domanda}")`);
    viste.add(chiaveDomanda(d));
    const uguali = new Set(d.risposte.map((r) => r.trim().toLowerCase()));
    if (uguali.size !== d.risposte.length) err.push(`${dove}: risposte ripetute`);
    const veroFalso = uguali.size === 2 && uguali.has('vero') && uguali.has('falso');
    if (d.risposte.length !== 4 && !(veroFalso && d.risposte.length === 2)) err.push(`${dove}: servono 4 risposte (2 solo per Vero/Falso)`);
    if (d.unita !== undefined) {
      if (typeof d.unita !== 'string') err.push(`${dove}: "unita" deve essere un testo`);
      // il tastierino ha solo le cifre e accetta al massimo 7 caratteri
      if (!/^\d{1,7}$/.test(d.risposte[0])) err.push(`${dove}: con "unita" la risposta giusta deve essere un numero intero, senza punti`);
    }
  });
  return err;
}

/**
 * Trasforma un file in argomenti: uno per sezione, o uno solo se le sezioni non ci sono.
 * Non hanno tag, quindi vanno bene in qualsiasi momento del gioco.
 */
export function argomentiDaFile(percorso: string, file: FileDomande): { profilo: ProfiloId; topics: Topic[] } {
  const dove = leggiPercorso(percorso);
  if (!dove) throw new Error(`Percorso non valido: ${percorso}`);
  const gruppi = new Map<string, Domanda[]>();
  for (const d of file.domande) {
    const s = d.sezione ?? '';
    if (!gruppi.has(s)) gruppi.set(s, []);
    gruppi.get(s)!.push(d);
  }
  const topics = [...gruppi.entries()].map(([sezione, domande]): Topic => ({
    id: sezione ? `${dove.id}#${sezione}` : dove.id,
    materia: file.materia,
    nome: sezione ? `${file.argomento} · ${sezione}` : file.argomento,
    tags: [],
    generate: (rng, _level, item) => {
      const scelta = rng.pick(domande);
      const d = domande.find((x) => chiaveDomanda(x) === item) ?? scelta;
      return {
        item: chiaveDomanda(d),
        prompt: d.domanda,
        options: choices(rng, d.risposte[0], d.risposte.slice(1)),
        explanation: d.spiegazione ?? `Risposta giusta: <b>${d.risposte[0]}</b>.`,
        ...(d.unita !== undefined ? { answer: d.risposte[0], unit: d.unita } : {})
      };
    }
  }));
  return { profilo: dove.profilo, topics };
}

/** "storia/era-primaria" comprende tutte le sue sezioni; per la matematica si usa l'id del generatore. */
export const eAttivo = (t: Topic, attivi: string[]) => attivi.includes(t.id) || attivi.includes(t.id.split('#')[0]);

/** Problemi di argomenti-attivi.json: profili sconosciuti o argomenti che non esistono. */
export function controllaAttivi(dati: unknown, argomenti: Record<ProfiloId, Topic[]>): string[] {
  if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return ['il file non contiene un oggetto'];
  const err: string[] = [];
  for (const [id, lista] of Object.entries(dati)) {
    const p = PROFILI.find((x) => x.id === id);
    if (!p) err.push(`profilo sconosciuto "${id}"`);
    else if (!Array.isArray(lista)) err.push(`"${id}" deve essere un elenco`);
    else for (const a of lista) if (!argomenti[p.id].some((t) => eAttivo(t, [a]))) err.push(`${id}: l'argomento "${a}" non esiste`);
  }
  return err;
}
