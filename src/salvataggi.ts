import { PROFILI } from './profili';
import type { ProfiloId } from './profili';

/**
 * Salvataggi: una chiave localStorage per profilo, con dentro la partita e i progressi delle domande.
 * Se cambia la struttura, aumenta VERSIONE e aggiungi una migrazione: i dati non vanno mai persi.
 */
export const VERSIONE = 1;

export interface Salvataggio {
  v: number;
  /** stato della partita (GameState) */
  partita: unknown;
  /** statistiche e ripassi (Progress) */
  progressi: unknown;
}

export interface Backup {
  v: 3;
  profili: Partial<Record<ProfiloId, Salvataggio>>;
}

const chiave = (id: ProfiloId) => `sorrento-v1-${id}`;

/** Dopo un'importazione si ricarica la pagina: fino ad allora la partita aperta non deve sovrascrivere i dati nuovi. */
let bloccato = false;

/** Modalità prova: da qui in poi non si scrive più niente, nemmeno importando un backup. */
let prova = false;
export function attivaModalitaProva() {
  prova = true;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function leggiJson(k: string): unknown {
  const raw = localStorage.getItem(k);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function leggi(id: ProfiloId): Salvataggio {
  const vuoto: Salvataggio = { v: VERSIONE, partita: null, progressi: null };
  try {
    const raw = localStorage.getItem(chiave(id));
    if (raw === null) return vuoto;
    const dati = leggiJson(chiave(id));
    if (isObj(dati)) return { ...vuoto, ...dati };
    // illeggibile: se ne tiene una copia, così il prossimo salvataggio non la cancella per sempre
    localStorage.setItem(`${chiave(id)}-rovinato`, raw);
  } catch {
    /* modalità privata */
  }
  return vuoto;
}

function scrivi(id: ProfiloId, s: Salvataggio) {
  if (prova) throw new Error('In modalità prova non si salva');
  localStorage.setItem(chiave(id), JSON.stringify(s));
}

/** Aggiorna solo una parte del salvataggio, lasciando com'è il resto. */
export function aggiorna(id: ProfiloId, parte: Partial<Pick<Salvataggio, 'partita' | 'progressi'>>) {
  if (bloccato || prova) return;
  try {
    scrivi(id, { ...leggi(id), ...parte });
  } catch {
    /* spazio pieno o modalità privata: pazienza */
  }
}

// ─────────────────────────── BACKUP ───────────────────────────

export function creaBackup(): Backup {
  const profili: Backup['profili'] = {};
  for (const p of PROFILI) {
    const s = leggi(p.id);
    if (s.partita || s.progressi) profili[p.id] = s;
  }
  return { v: 3, profili };
}

const partitaValida = (x: unknown) => x === null || x === undefined || (isObj(x) && typeof x.coins === 'number' && typeof x.level === 'number');
const progressiValidi = (x: unknown) =>
  x === null || x === undefined || (isObj(x) && typeof x.answered === 'number' && isObj(x.stats) && Array.isArray(x.reviews) && Array.isArray(x.history));

/**
 * Controlla un backup senza scrivere niente; lancia un errore se non è valido.
 * I codici dei giochi precedenti (un solo salvataggio) vanno al profilo `destinazione`.
 */
export function controllaBackup(dati: unknown, destinazione: ProfiloId): Backup {
  if (!isObj(dati)) throw new Error('backup non valido');
  const trovati: [ProfiloId, unknown, unknown][] = [];
  if (isObj(dati.profili)) {
    for (const p of PROFILI) {
      const s = dati.profili[p.id];
      if (s === undefined) continue;
      if (!isObj(s)) throw new Error('backup non valido');
      trovati.push([p.id, s.partita, s.progressi]);
    }
  } else trovati.push([destinazione, dati.game, dati.progress]);

  const profili: Backup['profili'] = {};
  for (const [id, partita, progressi] of trovati) {
    if (!partitaValida(partita) || !progressiValidi(progressi)) throw new Error('backup non valido');
    if (partita || progressi) profili[id] = { v: VERSIONE, partita: partita ?? null, progressi: progressi ?? null };
  }
  if (Object.keys(profili).length === 0) throw new Error('backup vuoto');
  return { v: 3, profili };
}

/**
 * Scrive un backup già controllato: tocca solo i profili (e le parti) presenti.
 * Se una scrittura non riesce rimette tutto com'era e lancia un errore. Poi va ricaricata la pagina.
 */
export function ripristinaBackup(b: Backup) {
  const prima = PROFILI.map((p) => [chiave(p.id), localStorage.getItem(chiave(p.id))] as const);
  try {
    for (const p of PROFILI) {
      const s = b.profili[p.id];
      if (!s) continue;
      const ora = leggi(p.id);
      scrivi(p.id, { v: VERSIONE, partita: s.partita ?? ora.partita, progressi: s.progressi ?? ora.progressi });
    }
  } catch (e) {
    for (const [k, v] of prima) {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    }
    throw e;
  }
  bloccato = true;
}
