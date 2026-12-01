import { Rng, randomSeed } from '../rng';
import { PESO_ARGOMENTI_ATTIVI, RIPASSO_DOPO } from '../config';
import { argomentiDi, attiviDi } from '../contenuti';
import { eAttivo } from '../contenuti/formato';
import { profilo, scegliProfilo } from '../profili';
import type { ProfiloId } from '../profili';
import { aggiorna, leggi } from '../salvataggi';
import type { Challenge, Topic } from './types';

/**
 * Motore delle sfide: sceglie la prossima domanda e tiene i progressi.
 * Le domande e i progressi sono quelli del profilo attivo.
 * Non sa niente del gioco: il gioco chiede "una domanda con questi tag" e riceve una Challenge.
 *
 * Ripetizione dilazionata (scatole di Leitner, 1-5):
 *  - risposta giusta → l'argomento sale di scatola ed esce meno spesso
 *  - risposta sbagliata → torna in scatola 1 e QUELLA domanda viene riproposta dopo qualche domanda
 */

export interface TopicStats {
  box: number;
  ok: number;
  ko: number;
}
export interface HistoryItem {
  t: number;
  topic: string;
  ok: boolean;
  text: string;
}
interface Review {
  topic: string;
  seed: number;
  level: number;
  due: number;
  item?: string;
}
export interface Progress {
  answered: number;
  stats: Record<string, TopicStats>;
  reviews: Review[];
  history: HistoryItem[];
}

function empty(): Progress {
  return { answered: 0, stats: {}, reviews: [], history: [] };
}

let progress = empty();
/** ultime domande scritte a mano già uscite: per un po' non si ripetono */
let recenti: string[] = [];
const MAX_RECENTI = 12;

const loadProgress = (id: ProfiloId): Progress => ({ ...empty(), ...(leggi(id).progressi as Partial<Progress> | null) });

function saveProgress() {
  aggiorna(profilo().id, { progressi: progress });
}

/** Cambia giocatrice: da qui in poi domande e progressi sono i suoi. */
export function attivaProfilo(id: ProfiloId) {
  scegliProfilo(id);
  progress = loadProgress(id);
  recenti = [];
}

/** Progressi di un profilo, anche diverso da quello attivo (area genitori). */
export const getProgress = (id: ProfiloId): Progress => (id === profilo().id ? progress : loadProgress(id));

export function resetProgress(id: ProfiloId) {
  if (id === profilo().id) progress = empty();
  aggiorna(id, { progressi: empty() });
}

/** quota di domande (con risposta numerica) da scrivere col tastierino invece di sceglierla */
const INPUT_SHARE = 0.35;

function build(topic: Topic, seed: number, level: number, item?: string): Challenge {
  const { answer, exact, unit, ...g } = topic.generate(new Rng(seed), level, item);
  // deciso dal seme: una domanda ripassata torna nello stesso formato
  const typed = answer !== undefined && new Rng(seed ^ 0x5bd1e995).next() < INPUT_SHARE;
  return { ...g, topic: topic.id, seed, level, input: typed ? { answer: answer!, exact: !!exact, unit: unit ?? '' } : undefined };
}

/** Segna la domanda come appena uscita. */
function uscita(ch: Challenge): Challenge {
  if (ch.item) recenti = [ch.item, ...recenti.filter((x) => x !== ch.item)].slice(0, MAX_RECENTI);
  return ch;
}

/** Scelta pesata: gli argomenti deboli escono più spesso, quelli in argomenti-attivi.json ancora di più. */
function scegli(pool: Topic[]): Topic {
  const attivi = attiviDi(profilo().id);
  const weights = pool.map((t) => (6 - (progress.stats[t.id]?.box ?? 1)) * (eAttivo(t, attivi) ? PESO_ARGOMENTI_ATTIVI : 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** La prossima domanda adatta ai tag richiesti (un tag qualsiasi basta; chi non ha tag va sempre bene). */
export function nextChallenge(tags: string[], level: number): Challenge {
  const tutti = argomentiDi(profilo().id);
  let pool = tutti.filter((t) => t.tags.length === 0 || t.tags.some((x) => tags.includes(x)));
  if (pool.length === 0) pool = tutti;

  // 1) c'è una domanda sbagliata da ripassare?
  const idx = progress.reviews.findIndex((r) => r.due <= progress.answered && pool.some((t) => t.id === r.topic));
  if (idx >= 0) {
    const r = progress.reviews.splice(idx, 1)[0];
    saveProgress();
    return uscita(build(pool.find((t) => t.id === r.topic)!, r.seed, r.level, r.item));
  }

  // 2) altrimenti una nuova, evitando quelle appena uscite e quelle già in attesa di ripasso
  const evita = new Set([...recenti, ...progress.reviews.map((r) => r.item)]);
  let ch = build(scegli(pool), randomSeed(), level);
  for (let i = 0; i < 20 && ch.item && evita.has(ch.item); i++) ch = build(scegli(pool), randomSeed(), level);
  return uscita(ch);
}

const plain = (html: string) =>
  html
    .replace(/<span class="frac"><span>(\d+)<\/span><span>(\d+)<\/span><\/span>/g, '$1/$2')
    .replace(/<sup>(.*?)<\/sup>/g, '^$1')
    .replace(/<br>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function recordAnswer(ch: Challenge, ok: boolean) {
  progress.answered++;
  const s = (progress.stats[ch.topic] ??= { box: 1, ok: 0, ko: 0 });
  if (ok) {
    s.ok++;
    s.box = Math.min(5, s.box + 1);
  } else {
    s.ko++;
    s.box = 1;
    progress.reviews.push({ topic: ch.topic, seed: ch.seed, level: ch.level, due: progress.answered + RIPASSO_DOPO, item: ch.item });
  }
  progress.history.unshift({ t: Date.now(), topic: ch.topic, ok, text: plain(ch.prompt) });
  progress.history = progress.history.slice(0, 200);
  saveProgress();
}
