/**
 * Controllo automatico dei generatori: migliaia di domande per argomento e livello.
 * Verifica che ci sia una sola risposta giusta, opzioni tutte diverse,
 * nessun "NaN/undefined" e nessun distrattore che valga quanto la risposta giusta.
 * Esegui con: npm test
 */
import { Rng } from '../src/rng';
import { mathTopics } from '../src/challenges/topics-math';
import { mathTopics2 } from '../src/challenges/topics-math2';
import { parseFrac } from '../src/challenges/frac';
import { bankTopics } from '../src/challenges/bank';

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

for (const topic of [...mathTopics, ...mathTopics2, ...bankTopics()]) {
  for (let level = 1; level <= 3; level++) {
    for (let seed = 1; seed <= 1500; seed++) {
      total++;
      const g = topic.generate(new Rng(seed), level);
      const again = topic.generate(new Rng(seed), level);
      const where = `${topic.id} L${level} seed ${seed}`;
      if (again.prompt !== g.prompt) fail(`${where}: non deterministico`);
      const all = g.prompt + g.explanation + g.options.map((o) => o.html).join();
      if (/NaN|undefined|Infinity|null/.test(all)) fail(`${where}: valore non valido → ${all.slice(0, 160)}`);
      const min = MIN_OPTS[topic.id] ?? 4;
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
console.log(`✓ ${total} domande generate e controllate, nessun problema.`);
