/**
 * Controllo automatico delle domande: generatori di matematica e tutti i file in contenuti/.
 * Verifica che ci sia una sola risposta giusta, opzioni tutte diverse,
 * nessun "NaN/undefined" e nessun distrattore che valga quanto la risposta giusta.
 * Esegui con: npm test
 */
import { Rng } from '../src/rng';
import { mathTopics } from '../src/challenges/topics-math';
import { mathTopics2 } from '../src/challenges/topics-math2';
import { parseFrac } from '../src/challenges/frac';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { argomentiDaFile, chiaveDomanda, controllaAttivi, controllaFile } from '../src/contenuti/formato';
import type { FileDomande } from '../src/contenuti/formato';
import { PROFILI } from '../src/profili';
import type { ProfiloId } from '../src/profili';
import type { Topic } from '../src/challenges/types';

// argomenti dove una risposta sbagliata PUÒ avere lo stesso valore (es. 9/12 non è ai minimi termini)
const SAME_VALUE_OK = new Set(['fr-minimi', 'fr-denominatore']);
// argomenti con meno di 4 opzioni per costruzione
const MIN_OPTS: Record<string, number> = { 'fr-confronto': 3, 'fr-tipo': 3, 'vero-falso': 2 };

function value(html: string): number | null {
  const m = html.match(/^<span class="frac"><span>(\d+)<\/span><span>(\d+)<\/span><\/span>$/);
  if (m) return +m[1] / +m[2];
  const i = html.match(/^(?:<span class="int">)?(\d+)(?:<\/span>)?(?: m²| m)?$/);
  if (i) return +i[1];
  return null;
}

let errors = 0;
let total = 0;
const fail = (msg: string) => {
  if (errors++ < 25) console.error('✗', msg);
};

// ── file in contenuti/
const radice = fileURLToPath(new URL('..', import.meta.url));
const leggiJson = (percorso: string): unknown => {
  try {
    return JSON.parse(readFileSync(radice + percorso, 'utf8'));
  } catch (e) {
    fail(`${percorso}: JSON non valido (${(e as Error).message})`);
    return undefined;
  }
};
const perProfilo = Object.fromEntries(
  PROFILI.map((p) => [p.id, p.generatoriMatematica ? [...mathTopics, ...mathTopics2] : []])
) as Record<ProfiloId, Topic[]>;
const daFile: Topic[] = [];
let scritte = 0;
for (const f of (readdirSync(radice + 'contenuti/domande', { recursive: true }) as string[]).sort()) {
  if (!f.endsWith('.json')) continue;
  const percorso = `contenuti/domande/${f.replaceAll('\\', '/')}`;
  const dati = leggiJson(percorso);
  if (dati === undefined) continue;
  const problemi = controllaFile(percorso, dati);
  problemi.forEach((p) => fail(`${percorso}: ${p}`));
  if (problemi.length) continue;
  const file = dati as FileDomande;
  const { profilo, topics } = argomentiDaFile(percorso, file);
  scritte += file.domande.length;
  perProfilo[profilo].push(...topics);
  daFile.push(...topics);
  // ogni domanda va controllata (non solo quelle estratte a caso) e deve poter tornare in ripasso
  for (const d of file.domande) {
    const trovata = topics.some((t) => {
      const g = t.generate(new Rng(1), 1, chiaveDomanda(d));
      return g.item === chiaveDomanda(d) && g.options.filter((o) => o.correct).map((o) => o.html).join() === d.risposte[0];
    });
    if (!trovata) fail(`${percorso}: il ripasso non ritrova "${d.domanda}"`);
    if (/NaN|undefined|Infinity|null/.test([d.domanda, ...d.risposte, d.spiegazione ?? ''].join())) fail(`${percorso}: testo non valido in "${d.domanda}"`);
  }
}
for (const p of PROFILI) {
  if (perProfilo[p.id].length === 0) fail(`${p.nome} non ha nessuna domanda`);
  const ids = perProfilo[p.id].map((t) => t.id);
  if (new Set(ids).size !== ids.length) fail(`${p.nome}: ci sono argomenti con lo stesso id`);
}
const attivi = leggiJson('contenuti/argomenti-attivi.json');
if (attivi !== undefined) controllaAttivi(attivi, perProfilo).forEach((p) => fail(`argomenti-attivi.json: ${p}`));

for (const topic of [...mathTopics, ...mathTopics2, ...daFile]) {
  for (let level = 1; level <= 3; level++) {
    for (let seed = 1; seed <= 1500; seed++) {
      total++;
      const g = topic.generate(new Rng(seed), level);
      const again = topic.generate(new Rng(seed), level);
      const where = `${topic.id} L${level} seed ${seed}`;
      if (again.prompt !== g.prompt) fail(`${where}: non deterministico`);
      const all = g.prompt + g.explanation + g.options.map((o) => o.html).join();
      if (/NaN|undefined|Infinity|null/.test(all)) fail(`${where}: valore non valido → ${all.slice(0, 160)}`);
      // il numero di risposte dei file è già controllato da controllaFile (2 solo per Vero/Falso)
      const min = daFile.includes(topic) ? 2 : MIN_OPTS[topic.id] ?? 4;
      if (g.options.length < min) fail(`${where}: solo ${g.options.length} opzioni`);
      const correct = g.options.filter((o) => o.correct);
      if (correct.length !== 1) fail(`${where}: ${correct.length} risposte giuste`);
      if (new Set(g.options.map((o) => o.html)).size !== g.options.length) fail(`${where}: opzioni duplicate`);
      if (g.answer !== undefined && correct.length === 1) {
        const a = parseFrac(g.answer);
        const cv = value(correct[0].html);
        if (!a) fail(`${where}: answer non valida "${g.answer}"`);
        else if (cv !== null && Math.abs(a.n / a.d - cv) > 1e-9) fail(`${where}: answer ${g.answer} ≠ opzione giusta ${correct[0].html}`);
      }
      if (!SAME_VALUE_OK.has(topic.id) && correct.length === 1) {
        const cv = value(correct[0].html);
        if (cv !== null)
          for (const o of g.options)
            if (!o.correct && value(o.html) !== null && Math.abs(value(o.html)! - cv) < 1e-9)
              fail(`${where}: distrattore ${o.html} vale quanto la risposta giusta ${correct[0].html}`);
      }
    }
  }
}

if (errors) {
  console.error(`\n${errors} problemi su ${total} domande generate.`);
  process.exit(1);
}
console.log(`✓ ${total} domande generate e controllate (${scritte} scritte nei file di contenuti/), nessun problema.`);
