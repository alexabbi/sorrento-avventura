import { Rng, randomSeed } from '../rng';
import { ARGOMENTI_ATTIVI, MATERIE_ATTIVE, RIPASSO_DOPO } from '../config';
import type { Challenge, Topic } from './types';
import { mathTopics } from './topics-math';
import { mathTopics2 } from './topics-math2';
import { bankTopics } from './bank';

/**
 * Motore delle sfide: sceglie la prossima domanda e tiene i progressi.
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
}
export interface Progress {
  answered: number;
  stats: Record<string, TopicStats>;
  reviews: Review[];
  history: HistoryItem[];
}

const KEY = 'miniera-progressi-v1';

export const allTopics: Topic[] = [...mathTopics, ...mathTopics2, ...bankTopics()];

export function activeTopics(): Topic[] {
  return allTopics.filter(
    (t) =>
      MATERIE_ATTIVE.includes(t.materia) &&
      (t.materia !== 'matematica' || ARGOMENTI_ATTIVI.length === 0 || ARGOMENTI_ATTIVI.includes(t.id))
  );
}

export const topicById = (id: string) => allTopics.find((t) => t.id === id);

function empty(): Progress {
  return { answered: 0, stats: {}, reviews: [], history: [] };
}

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch {
    return empty();
  }
}

let progress = loadProgress();

export function saveProgress() {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    /* spazio pieno o modalità privata: pazienza */
  }
}

export const getProgress = () => progress;
export function replaceProgress(p: Progress) {
  progress = { ...empty(), ...p };
  saveProgress();
}
export function resetProgress() {
  progress = empty();
  saveProgress();
}

/** quota di domande (con risposta numerica) da scrivere col tastierino invece di sceglierla */
const INPUT_SHARE = 0.35;

function build(topic: Topic, seed: number, level: number): Challenge {
  const { answer, exact, unit, ...g } = topic.generate(new Rng(seed), level);
  // deciso dal seme: una domanda ripassata torna nello stesso formato
  const typed = answer !== undefined && new Rng(seed ^ 0x5bd1e995).next() < INPUT_SHARE;
  return { ...g, topic: topic.id, seed, level, input: typed ? { answer: answer!, exact: !!exact, unit: unit ?? '' } : undefined };
}

/** La prossima domanda adatta ai tag richiesti (un tag qualsiasi basta). */
export function nextChallenge(tags: string[], level: number): Challenge {
  let pool = activeTopics().filter((t) => t.tags.some((x) => tags.includes(x)));
  if (pool.length === 0) pool = activeTopics();
  if (pool.length === 0) pool = [...mathTopics, ...mathTopics2];

  // 1) c'è una domanda sbagliata da ripassare?
  const idx = progress.reviews.findIndex((r) => r.due <= progress.answered && pool.some((t) => t.id === r.topic));
  if (idx >= 0) {
    const r = progress.reviews.splice(idx, 1)[0];
    saveProgress();
    return build(topicById(r.topic)!, r.seed, r.level);
  }

  // 2) altrimenti scelta pesata: gli argomenti deboli escono più spesso
  const weights = pool.map((t) => 6 - (progress.stats[t.id]?.box ?? 1));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  let topic = pool[0];
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      topic = pool[i];
      break;
    }
  }
  return build(topic, randomSeed(), level);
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
    progress.reviews.push({ topic: ch.topic, seed: ch.seed, level: ch.level, due: progress.answered + RIPASSO_DOPO });
  }
  progress.history.unshift({ t: Date.now(), topic: ch.topic, ok, text: plain(ch.prompt) });
  progress.history = progress.history.slice(0, 200);
  saveProgress();
}
