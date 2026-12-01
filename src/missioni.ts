import { MONDO, capitolo, luogoById, personaggioById } from './contenuti/mondo';
import type { Missione, Personaggio } from './contenuti/mondo';
import { nome, sorella } from './profili';

/** Regole delle missioni. Niente grafica qui: le usano sia il gioco sia `npm test`. */

export interface StatoMissione {
  fatta: boolean;
  /** indici dei punti già presi (oggetti) o trovati (nascondigli); per la corsa [0] = vinta */
  presi: number[];
  /** risposte giuste già date */
  giuste: number;
}

/** La parte di partita che serve alle missioni. */
export interface Partita {
  level: number;
  /** per id del personaggio che dà la missione; assente = non ancora cominciata */
  missioni: Record<string, StatoMissione>;
}

export type ConMissione = Personaggio & { missione: Missione };

/** Le missioni del livello, in ordine: quelle di chi abita nei luoghi del suo capitolo. */
export const missioniDelLivello = (livello: number, m = MONDO): ConMissione[] =>
  m.personaggi
    .filter((p): p is ConMissione => !!p.missione && luogoById(p.luogo, m)?.livello === capitolo(livello, m))
    .sort((a, b) => a.missione.ordine - b.missione.ordine);

/** Chi ha la missione da fare adesso; null = sono finite tutte, tocca al boss. */
export const corrente = (s: Partita): ConMissione | null => missioniDelLivello(s.level).find((p) => !s.missioni[p.id]?.fatta) ?? null;

/** Quante cose servono prima di poter rispondere alle domande. */
export function daPrendere(m: Missione): number {
  if (m.tipo === 'corsa') return 1;
  return m.tipo === 'raccogli' || m.tipo === 'nascondino' ? m.punti!.length : 0;
}

export const domandeRichieste = (m: Missione) => m.domande ?? 1;

/** Cominciata, non finita e con tutto l'occorrente: manca solo rispondere. */
export function pronta(s: Partita, p: ConMissione): boolean {
  const st = s.missioni[p.id];
  return !!st && !st.fatta && st.presi.length >= daPrendere(p.missione);
}

/** Con chi si chiude la missione: di solito chi l'ha data, per le consegne il destinatario. */
export const chiChiude = (p: ConMissione): Personaggio => (p.missione.tipo === 'porta' ? personaggioById(p.missione.destinatario!)! : p);

export function comincia(s: Partita, p: ConMissione) {
  s.missioni[p.id] ??= { fatta: false, presi: [], giuste: 0 };
}

export function prendi(s: Partita, p: ConMissione, i: number) {
  const st = s.missioni[p.id];
  if (st && !st.fatta && !st.presi.includes(i)) st.presi.push(i);
}

/** Registra una risposta giusta; true = missione finita. */
export function rispostaGiusta(s: Partita, p: ConMissione): boolean {
  const st = s.missioni[p.id];
  if (!st || !pronta(s, p)) return false;
  st.giuste++;
  if (st.giuste >= domandeRichieste(p.missione)) st.fatta = true;
  return st.fatta;
}

/** Secondi per la corsa: a ogni livello un po' meno, ma sempre fattibile. */
export const secondiCorsa = (m: Missione, livello: number) => Math.max(Math.round(m.secondi! * 0.75), m.secondi! - (livello - 1) * 4);

/** Riempie i segnaposto {nome}, {sorella}, {n}… dei testi. */
export function riempi(t: string, valori: Record<string, string | number> = {}): string {
  const tutti: Record<string, string | number> = { nome: nome(), sorella: sorella().nome, ...valori };
  return t.replace(/\{(\w+)\}/g, (intero, k: string) => (k in tutti ? String(tutti[k]) : intero));
}

export const nomeDi = (p: Personaggio) => riempi(p.nome);

/** Un nome con l'articolo in mezzo a una frase: "Il sindaco" → "il sindaco" */
export const inFrase = (t: string) => t.replace(/^(Il|Lo|La|I|Gli|Le) |^L'/, (a) => a.toLowerCase());

/** Il nome di chi gestisce il negozio */
export const negoziante = () => nomeDi(MONDO.personaggi.find((p) => p.ruolo === 'negozio')!);

/** Testo della barra in alto mentre c'è una missione da fare. */
export function testoObiettivo(s: Partita, p: ConMissione): string {
  const m = p.missione;
  const st = s.missioni[p.id];
  if (!st) return `Parla con ${nomeDi(p)} (${luogoById(p.luogo)!.nome})`;
  const perDomande = m.tipo === 'parla';
  if (pronta(s, p) && !perDomande && m.tipo !== 'porta') return `Torna da ${nomeDi(p)} (${luogoById(p.luogo)!.nome})`;
  return riempi(m.obiettivo, perDomande ? { n: st.giuste, tot: domandeRichieste(m) } : { n: st.presi.length, tot: daPrendere(m) });
}
