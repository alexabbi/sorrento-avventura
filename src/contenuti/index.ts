import attivi from '../../contenuti/argomenti-attivi.json';
import { mathTopics } from '../challenges/topics-math';
import { mathTopics2 } from '../challenges/topics-math2';
import type { Topic } from '../challenges/types';
import { PROFILI } from '../profili';
import type { ProfiloId } from '../profili';
import { argomentiDaFile } from './formato';
import type { ArgomentiAttivi, FileDomande } from './formato';

// Ogni file aggiunto in contenuti/domande/ entra nel gioco da solo, senza registrarlo.
const files = import.meta.glob<FileDomande>('/contenuti/domande/**/*.json', { eager: true, import: 'default' });

const perProfilo = Object.fromEntries(
  PROFILI.map((p) => [p.id, p.generatoriMatematica ? [...mathTopics, ...mathTopics2] : []])
) as Record<ProfiloId, Topic[]>;

for (const [percorso, file] of Object.entries(files)) {
  const { profilo, topics } = argomentiDaFile(percorso, file);
  perProfilo[profilo].push(...topics);
}

export const argomentiDi = (id: ProfiloId): Topic[] => perProfilo[id];
export const attiviDi = (id: ProfiloId): string[] => (attivi as ArgomentiAttivi)[id] ?? [];
