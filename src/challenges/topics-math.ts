import type { Rng } from '../rng';
import type { Topic } from './types';
import { F, Frac, H, choices, ensure, fracWrong, gcd, intWrong, key, lcm, pow, properReduced } from './frac';

/**
 * Matematica di seconda media, 1° quadrimestre:
 * frazioni, operazioni con le frazioni, aree di rettangoli e quadrati.
 * Ogni generatore produce domande sempre diverse; `level` (1-3) allarga i numeri.
 */

const maxDen = (level: number) => 6 + level * 3; // 9, 12, 15

const MATERIALI = ['legna', 'pietra', 'carbone', 'ferro', 'terra'];
const OPERE = ['un ponte', 'una torre', 'un recinto', 'una scala', 'il tetto del rifugio'];

export const mathTopics: Topic[] = [
  // ───────────────────────── FRAZIONI ─────────────────────────
  {
    id: 'fr-equivalenti',
    materia: 'matematica',
    nome: 'Frazioni equivalenti',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const b = properReduced(rng, maxDen(level) - 3);
        const k = rng.int(2, 3 + level);
        const c = F(b.n * k, b.d * k);
        const wrong = fracWrong(
          b,
          [F(b.n * k, b.d * (k + 1)), F(b.n + k, b.d + k), F(b.n * k, b.d + k), F(b.d * k, b.n * k), F(b.n * k + 1, b.d * k), F(b.n * (k + 1), b.d * k)],
          false
        );
        return {
          prompt: `Quale frazione è <b>equivalente</b> a ${H(b)}?`,
          options: choices(rng, H(c), wrong),
          explanation: `Se moltiplichi numeratore e denominatore per lo <b>stesso numero</b> la frazione non cambia valore.<br>
            ${b.n} × ${k} = ${c.n} &nbsp;e&nbsp; ${b.d} × ${k} = ${c.d}, quindi ${H(b)} = ${H(c)}.`
        };
      })
  },
  {
    id: 'fr-minimi',
    materia: 'matematica',
    nome: 'Ridurre ai minimi termini',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const b = properReduced(rng, maxDen(level) - 2, 3);
        const k = rng.pick([2, 3, 4, 5, 6, 8, 9, 10].filter((x) => x <= 4 + level * 2));
        const shown = F(b.n * k, b.d * k);
        const cands: Frac[] = [F(b.n + 1, b.d), F(b.n, b.d + 1), F(b.d, b.n), F(b.n * 2, b.d * 3)];
        // riduzione a metà strada: valore giusto ma non ai minimi termini → sbagliata
        const partial: string[] = [];
        for (const p of [2, 3]) if (k % p === 0 && k !== p) partial.push(H(F(shown.n / p, shown.d / p)));
        const wrong = [...partial, ...fracWrong(b, cands)];
        return {
          prompt: `Riduci ai <b>minimi termini</b>: ${H(shown)}`,
          answer: key(b),
          exact: true,
          options: choices(rng, H(b), wrong),
          explanation: `Il M.C.D. tra ${shown.n} e ${shown.d} è <b>${k}</b>. Dividi entrambi per ${k}:<br>
            ${shown.n} : ${k} = ${b.n} &nbsp;e&nbsp; ${shown.d} : ${k} = ${b.d} → ${H(b)}.<br>
            È ai minimi termini perché ${b.n} e ${b.d} non hanno divisori comuni (tranne 1).`
        };
      })
  },
  {
    id: 'fr-complementare',
    materia: 'matematica',
    nome: 'Frazione complementare',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const d = rng.int(3, maxDen(level));
        const n = rng.int(1, d - 1);
        const c = F(d - n, d);
        const wrong = fracWrong(c, [F(d, n), F(n, d - n), F(d - n, n), F(d + n, d), F(n, d), F(d - n + 1, d)], false);
        return {
          prompt: `Hai già scavato ${H(F(n, d))} della galleria. Quale frazione <b>manca</b> per completarla?<br><small>(la frazione complementare)</small>`,
          answer: key(c),
          options: choices(rng, H(c), wrong),
          explanation: `La complementare è quella che, sommata, dà l'intero ${H(F(d, d))} = 1.<br>
            ${H(F(n, d))} + ${H(c)} = ${H(F(d, d))} perché ${n} + ${d - n} = ${d}.`
        };
      })
  },
  {
    id: 'fr-confronto',
    materia: 'matematica',
    nome: 'Confronto tra frazioni',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) => {
      const big = rng.chance(0.5);
      let a: Frac, b: Frac;
      if (rng.chance(0.2)) {
        a = properReduced(rng, maxDen(level) - 4);
        const k = rng.int(2, 3);
        b = F(a.n * k, a.d * k);
      } else {
        do {
          a = properReduced(rng, maxDen(level));
          b = properReduced(rng, maxDen(level));
        } while (a.d === b.d || a.eq(b));
      }
      if (rng.chance(0.5)) [a, b] = [b, a];
      const L = lcm(a.d, b.d);
      const na = a.n * (L / a.d);
      const nb = b.n * (L / b.d);
      const equal = na === nb;
      const winner = equal ? null : (na > nb) === big ? a : b;
      const opts = [
        { html: H(a), correct: winner === a },
        { html: H(b), correct: winner === b },
        { html: 'Sono uguali', correct: equal }
      ];
      return {
        prompt: `Quale frazione è <b>${big ? 'maggiore' : 'minore'}</b>?`,
        options: rng.shuffle(opts.slice(0, 2)).concat(opts[2]),
        explanation: `Riduci allo stesso denominatore: m.c.m.(${a.d}, ${b.d}) = ${L}.<br>
          ${H(a)} = ${H(F(na, L))} &nbsp;e&nbsp; ${H(b)} = ${H(F(nb, L))}.<br>
          ${equal ? 'I numeratori sono uguali: le frazioni sono <b>equivalenti</b>.' : `Con lo stesso denominatore è ${big ? 'maggiore' : 'minore'} quella col numeratore ${big ? 'più grande' : 'più piccolo'}: ${H(winner!)}.`}`
      };
    }
  },
  {
    id: 'fr-denominatore',
    materia: 'matematica',
    nome: 'Stesso denominatore (m.c.m.)',
    tags: ['frazioni'],
    generate: (rng, level) =>
      ensure(() => {
        const pairs = [[4, 6], [6, 8], [6, 9], [4, 10], [8, 12], [9, 12], [10, 15], [6, 10], [12, 18], [10, 12], [6, 15], [8, 10]];
        const usable = pairs.slice(0, 5 + level * 2);
        const [d1, d2] = rng.shuffle([...rng.pick(usable)]);
        const coprime = (d: number) => {
          let n: number;
          do n = rng.int(1, d - 1);
          while (gcd(n, d) !== 1);
          return F(n, d);
        };
        const a = coprime(d1);
        const b = coprime(d2);
        const L = lcm(d1, d2);
        const P = d1 * d2;
        const pair = (x: Frac, y: Frac) => `${H(x)} e ${H(y)}`;
        const ok = pair(F(a.n * (L / d1), L), F(b.n * (L / d2), L));
        const wrong = [
          pair(F(a.n * d2, P), F(b.n * d1, P)), // denominatore prodotto: equivalenti ma non il minimo
          pair(F(a.n, L), F(b.n, L)), // ha cambiato solo il denominatore
          pair(F(a.n * d2, L), F(b.n * d1, L)),
          pair(F(a.n + L / d1, L), F(b.n + L / d2, L))
        ];
        return {
          prompt: `Riduci al <b>minimo comune denominatore</b>:<br>${pair(a, b)}`,
          options: choices(rng, ok, wrong),
          explanation: `m.c.m.(${d1}, ${d2}) = <b>${L}</b> (non ${P}: il prodotto va bene, ma non è il <i>minimo</i>).<br>
            ${L} : ${d1} = ${L / d1} → ${a.n} × ${L / d1} = ${a.n * (L / d1)}<br>
            ${L} : ${d2} = ${L / d2} → ${b.n} × ${L / d2} = ${b.n * (L / d2)}`
        };
      })
  },
  {
    id: 'fr-di-quantita',
    materia: 'matematica',
    nome: 'Frazione di una quantità',
    tags: ['frazioni', 'problemi'],
    generate: (rng, level) =>
      ensure(() => {
        const f = properReduced(rng, 4 + level * 2);
        const q = f.d * rng.int(2, 3 + level * 2);
        const part = (q / f.d) * f.n;
        const ask = rng.chance(0.5) ? 'usi' : 'restano';
        const ans = ask === 'usi' ? part : q - part;
        const mat = rng.pick(MATERIALI);
        const wrong = intWrong(ans, [q / f.d, ask === "usi" ? q - part : part, ans + q / f.d, ans - q / f.d, q * f.n, q - f.n, ans + 1, ans * 2]);
        return {
          prompt: `Hai <b>${q}</b> blocchi di ${mat}. Ne usi i ${H(f)} per costruire ${rng.pick(OPERE)}.<br>Quanti blocchi <b>${ask === 'usi' ? 'usi' : 'ti restano'}</b>?`,
          answer: String(ans),
          options: choices(rng, String(ans), wrong),
          explanation: `Dividi per il denominatore e moltiplica per il numeratore:<br>
            ${q} : ${f.d} = ${q / f.d} &nbsp;→&nbsp; ${q / f.d} × ${f.n} = <b>${part}</b> blocchi usati.
            ${ask === 'restano' ? `<br>Ne restano ${q} − ${part} = <b>${q - part}</b>.` : ''}`
        };
      })
  },

  // ─────────────────── OPERAZIONI CON LE FRAZIONI ───────────────────
  {
    id: 'op-reciproco',
    materia: 'matematica',
    nome: 'Il reciproco',
    tags: ['operazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        let f: Frac;
        if (level >= 2 && rng.chance(0.25)) f = F(rng.int(2, 9), 1);
        else if (rng.chance(0.3)) {
          const p = properReduced(rng, maxDen(level));
          f = F(p.d, p.n); // impropria
        } else f = properReduced(rng, maxDen(level));
        const c = F(f.d, f.n);
        const wrong = fracWrong(c, [f, F(1, f.d), F(1, f.n), F(f.d + f.n, f.n), F(f.n, f.n + f.d)], false);
        return {
          prompt: `Qual è il <b>reciproco</b> di ${H(f)}?`,
          answer: key(c),
          options: choices(rng, H(c), wrong),
          explanation: `Il reciproco si ottiene <b>scambiando</b> numeratore e denominatore${f.d === 1 ? ` (pensa ${f.n} come ${f.n}/1)` : ''}.<br>
            Una frazione per il suo reciproco fa sempre 1.`
        };
      })
  },
  {
    id: 'op-moltiplicazione',
    materia: 'matematica',
    nome: 'Moltiplicazione tra frazioni',
    tags: ['operazioni'],
    generate: (rng, level) =>
      ensure(() => {
        // costruita apposta per poter semplificare in croce
        const p = rng.int(2, 2 + level);
        let a: Frac, b: Frac;
        do {
          a = F(p * rng.int(1, 3), rng.int(2, 4 + level));
          b = F(rng.int(1, 4 + level), p * rng.int(1, 3));
        } while (gcd(a.n, a.d) !== 1 || gcd(b.n, b.d) !== 1);
        const raw = F(a.n * b.n, a.d * b.d);
        const c = raw.reduced();
        const wrong = fracWrong(c, [F(a.n + b.n, a.d + b.d), F(a.n * b.d, a.d * b.n), F(a.n * b.n, a.d + b.d), F(a.n + b.n, a.d * b.d)]);
        return {
          prompt: `Calcola e riduci ai minimi termini:<br>${H(a)} × ${H(b)}`,
          answer: key(c),
          exact: true,
          options: choices(rng, H(c), wrong),
          explanation: `Numeratore per numeratore, denominatore per denominatore:<br>
            ${H(a)} × ${H(b)} = ${H(F(raw.n, raw.d))}${raw.n !== c.n ? ` = ${H(c)}` : ''}.<br>
            Più veloce: <b>semplifica in croce</b> prima di moltiplicare (${a.n} e ${b.d} hanno in comune ${gcd(a.n, b.d)}).`
        };
      })
  },
  {
    id: 'op-divisione',
    materia: 'matematica',
    nome: 'Divisione tra frazioni',
    tags: ['operazioni'],
    generate: (rng, level) =>
      ensure(() => {
        const a = properReduced(rng, 5 + level * 2);
        const b = properReduced(rng, 5 + level * 2);
        const c = F(a.n * b.d, a.d * b.n).reduced();
        const wrong = fracWrong(c, [F(a.n * b.n, a.d * b.d), F(b.n * a.d, b.d * a.n), F(a.n + b.d, a.d + b.n), F(a.n * b.n, a.d * b.n)]);
        return {
          prompt: `Calcola: ${H(a)} : ${H(b)}`,
          answer: key(c),
          options: choices(rng, H(c), wrong),
          explanation: `Dividere per una frazione = moltiplicare per il suo <b>reciproco</b>:<br>
            ${H(a)} : ${H(b)} = ${H(a)} × ${H(F(b.d, b.n))} = ${H(F(a.n * b.d, a.d * b.n))}${a.n * b.d !== c.n ? ` = ${H(c)}` : ''}.`
        };
      })
  },
  {
    id: 'op-potenza',
    materia: 'matematica',
    nome: 'Potenza di una frazione',
    tags: ['operazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const b = properReduced(rng, 5, 2);
        const e = rng.pick(level === 1 ? [2, 2, 3, 0, 1] : [2, 3, 3, 0, 1, 4].filter((x) => x < 4 || b.d <= 3));
        const prompt = `Quanto vale ${pow(b, e)}?`;
        if (e === 0)
          return {
            prompt,
            answer: '1',
            options: choices(rng, H(F(1, 1)), [H(F(0, 1)), H(b), H(F(b.d, b.n))]),
            explanation: `Qualsiasi numero (diverso da 0) elevato alla <b>zero</b> fa <b>1</b>.`
          };
        if (e === 1)
          return {
            prompt,
            answer: key(b),
            options: choices(rng, H(b), [H(F(1, 1)), H(F(b.d, b.n)), H(F(b.n * b.n, b.d * b.d))]),
            explanation: `Elevato alla <b>prima</b> un numero resta uguale a se stesso.`
          };
        const c = F(b.n ** e, b.d ** e);
        const wrong = fracWrong(c, [F(b.n * e, b.d * e), F(b.n ** e, b.d), F(b.n, b.d ** e), F(b.n * e, b.d)], false);
        return {
          prompt,
          answer: key(c),
          options: choices(rng, H(c), wrong),
          explanation: `Si elevano <b>sia il numeratore sia il denominatore</b>:<br>
            ${pow(b, e)} = ${H(F(b.n ** e, b.d ** e))} &nbsp;(${b.n}<sup>${e}</sup> = ${b.n ** e}, ${b.d}<sup>${e}</sup> = ${b.d ** e}).<br>
            Attenzione: elevare alla ${e} non vuol dire moltiplicare per ${e}!`
        };
      })
  },
  {
    id: 'op-proprieta',
    materia: 'matematica',
    nome: 'Proprietà delle potenze',
    tags: ['operazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const b = properReduced(rng, 7);
        const kind = rng.pick(['prodotto', 'quoziente', 'potpot'] as const);
        const m = rng.int(2, 4 + level);
        const n = kind === 'quoziente' ? rng.int(1, m - 1) : rng.int(2, 4);
        let prompt: string, ans: number, rule: string;
        if (kind === 'prodotto') {
          ans = m + n;
          prompt = `${pow(b, m)} × ${pow(b, n)} = ${pow(b, '?')}`;
          rule = `Prodotto di potenze con la <b>stessa base</b>: la base resta, gli esponenti si <b>sommano</b>: ${m} + ${n} = ${ans}.`;
        } else if (kind === 'quoziente') {
          ans = m - n;
          prompt = `${pow(b, m)} : ${pow(b, n)} = ${pow(b, '?')}`;
          rule = `Quoziente di potenze con la <b>stessa base</b>: gli esponenti si <b>sottraggono</b>: ${m} − ${n} = ${ans}.`;
        } else {
          ans = m * n;
          prompt = `<span class="pow">[${pow(b, m)}]<sup>${n}</sup></span> = ${pow(b, '?')}`;
          rule = `Potenza di potenza: gli esponenti si <b>moltiplicano</b>: ${m} × ${n} = ${ans}.`;
        }
        const wrong = intWrong(ans, [m + n, m * n, m - n, m + n + 1, Math.abs(ans - 1), m ** n].filter((x) => x <= 30));
        return {
          prompt: `Che esponente va al posto del <b>?</b><br>${prompt}`,
          answer: String(ans),
          options: choices(rng, String(ans), wrong),
          explanation: rule
        };
      })
  },

  // ─────────────────────────── GEOMETRIA ───────────────────────────
  {
    id: 'geo-area-rett',
    materia: 'matematica',
    nome: 'Area del rettangolo',
    tags: ['geometria'],
    generate: (rng, level) =>
      ensure(() => {
        const b = rng.int(3, 6 + level * 4);
        let h = rng.int(2, 4 + level * 3);
        if (h === b) h++;
        const A = b * h;
        const wrong = intWrong(A, [2 * (b + h), b + h, A * 2, A / 2, A + b], ' m²');
        return {
          prompt: `Il pavimento del rifugio è un <b>rettangolo</b> con base ${b} m e altezza ${h} m.<br>Qual è la sua <b>area</b>?`,
          answer: String(A),
          unit: ' m²',
          options: choices(rng, `${A} m²`, wrong),
          explanation: `Area del rettangolo = base × altezza = ${b} × ${h} = <b>${A} m²</b>.<br>
            (${2 * (b + h)} sarebbe il <i>perimetro</i>, che si misura in m, non in m².)`
        };
      })
  },
  {
    id: 'geo-inversa-rett',
    materia: 'matematica',
    nome: 'Formule inverse del rettangolo',
    tags: ['geometria'],
    generate: (rng, level) =>
      ensure(() => {
        const b = rng.int(3, 6 + level * 4);
        let h = rng.int(2, 4 + level * 3);
        if (h === b) h++;
        const A = b * h;
        const askH = rng.chance(0.5);
        const known = askH ? b : h;
        const ans = askH ? h : b;
        const wrong = intWrong(ans, [A - known, A * known, A / 2, ans + 1, ans * 2, A / 2 - known], ' m');
        return {
          prompt: `Un campo rettangolare ha area <b>${A} m²</b> e ${askH ? 'base' : 'altezza'} <b>${known} m</b>.<br>Quanto misura ${askH ? "l'altezza" : 'la base'}?`,
          answer: String(ans),
          unit: ' m',
          options: choices(rng, `${ans} m`, wrong),
          explanation: `Formula inversa: ${askH ? 'altezza = Area : base' : 'base = Area : altezza'}.<br>
            ${A} : ${known} = <b>${ans} m</b>. Controllo: ${b} × ${h} = ${A} ✔`
        };
      })
  },
  {
    id: 'geo-quadrato',
    materia: 'matematica',
    nome: 'Area del quadrato',
    tags: ['geometria', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const l = rng.int(2, 6 + level * 3);
        const A = l * l;
        if (rng.chance(0.5)) {
          const wrong = intWrong(A, [4 * l, 2 * l, A + l, A * 2], ' m²');
          return {
            prompt: `Una torre ha la base <b>quadrata</b> con lato ${l} m.<br>Qual è l'<b>area</b> della base?`,
            answer: String(A),
            unit: ' m²',
            options: choices(rng, `${A} m²`, wrong),
            explanation: `Area del quadrato = lato × lato = ${l} × ${l} = <b>${A} m²</b>.<br>(${4 * l} è il perimetro.)`
          };
        }
        const wrong = intWrong(l, [A / 4, A / 2, l + 1, l - 1, l * 2], ' m');
        return {
          prompt: `Una piazza <b>quadrata</b> ha area ${A} m².<br>Quanto misura il <b>lato</b>?`,
          answer: String(l),
          unit: ' m',
          options: choices(rng, `${l} m`, wrong),
          explanation: `Formula inversa: lato = √Area. Cerca il numero che moltiplicato per se stesso fa ${A}:<br>
            ${l} × ${l} = ${A}, quindi il lato è <b>${l} m</b>.`
        };
      })
  }
];

export type { Rng };
