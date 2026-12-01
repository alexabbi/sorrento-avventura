import banca from '../content/banca.json';
import type { Topic } from './types';
import { choices } from './frac';

interface BankItem {
  materia: string;
  argomento: string;
  tags: string[];
  domanda: string;
  risposte: string[];
  spiegazione?: string;
}

/** Trasforma le domande scritte a mano in argomenti, raggruppati per materia + argomento. */
export function bankTopics(): Topic[] {
  const groups = new Map<string, BankItem[]>();
  for (const it of (banca as { domande: BankItem[] }).domande) {
    const id = `banca:${it.materia}:${it.argomento}`;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(it);
  }
  return [...groups.entries()].map(([id, items]) => ({
    id,
    materia: items[0].materia,
    nome: items[0].argomento,
    tags: [...new Set(items.flatMap((i) => i.tags))],
    generate: (rng) => {
      const it = items[Math.floor(rng.next() * items.length)];
      return {
        prompt: it.domanda,
        options: choices(rng, it.risposte[0], it.risposte.slice(1)),
        explanation: it.spiegazione ?? `Risposta giusta: <b>${it.risposte[0]}</b>.`
      };
    }
  }));
}
