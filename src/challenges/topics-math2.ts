import type { Rng } from '../rng';
import type { Generated, Topic } from './types';
import { F, Frac, H, choices, ensure, fracWrong, gcd, intWrong, key, lcm, pow, properReduced } from './frac';

/**
 * Esercizi aggiuntivi, per variare: altri tipi di domanda sugli stessi argomenti
 * (addizioni e sottrazioni, frazioni su figura, vero/falso, ordinamento,
 * completamento, classificazione, espressioni, perimetri, problemi in più passaggi).
 */

const maxDen = (level: number) => 6 + level * 3;
const sum = (a: Frac, b: Frac) => F(a.n * b.d + b.n * a.d, a.d * b.d).reduced();
const sub = (a: Frac, b: Frac) => F(a.n * b.d - b.n * a.d, a.d * b.d).reduced();
const mul = (a: Frac, b: Frac) => F(a.n * b.n, a.d * b.d).reduced();
const div = (a: Frac, b: Frac) => F(a.n * b.d, a.d * b.n).reduced();
const lt = (a: Frac, b: Frac) => a.n * b.d < b.n * a.d;

/** spiegazione standard del minimo comune denominatore per somma/differenza */
function lcdSteps(a: Frac, b: Frac, op: '+' | '−') {
  const L = lcm(a.d, b.d);
  const na = a.n * (L / a.d), nb = b.n * (L / b.d);
  const r = op === '+' ? na + nb : na - nb;
  const red = F(r, L).reduced();
  return {
    L, r,
    text: a.d === b.d
      ? `Stesso denominatore: ${op === '+' ? 'sommi' : 'sottrai'} solo i numeratori: ${a.n} ${op} ${b.n} = ${r} → ${H(F(r, L))}${red.n !== r ? ` = ${H(red)}` : ''}.`
      : `m.c.m.(${a.d}, ${b.d}) = ${L}: ${H(a)} = ${H(F(na, L))}, ${H(b)} = ${H(F(nb, L))}.<br>
         ${na} ${op} ${nb} = ${r} → ${H(F(r, L))}${red.n !== r ? ` = ${H(red)}` : ''}.<br>
         Attenzione: i denominatori <b>non</b> si sommano!`
  };
}

function figura(rng: Rng, cols: number, rows: number, colored: number): string {
  const cells = rng.shuffle([...Array(cols * rows).keys()]).slice(0, colored);
  const s = 26;
  let out = `<svg class="fig-q" viewBox="0 0 ${cols * s + 4} ${rows * s + 4}" width="${cols * s + 4}" height="${rows * s + 4}">`;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const on = cells.includes(r * cols + c);
      out += `<rect x="${c * s + 2}" y="${r * s + 2}" width="${s - 2}" height="${s - 2}" rx="4" fill="${on ? '#ffc928' : '#3d5670'}" stroke="#0006"/>`;
    }
  return out + '</svg>';
}

const VF = (_rng: Rng, statement: string, truth: boolean, why: string): Generated => ({
  prompt: `<b>Vero o falso?</b><br>${statement}`,
  options: [
    { html: 'Vero ✔', correct: truth },
    { html: 'Falso ✘', correct: !truth }
  ],
  explanation: `${truth ? 'È <b>vero</b>' : 'È <b>falso</b>'}: ${why}`
});

export const mathTopics2: Topic[] = [
  {
    id: 'op-addizione',
    materia: 'matematica',
    nome: 'Addizione tra frazioni',
    tags: ['operazioni', 'frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const a = properReduced(rng, maxDen(level) - 2);
        const b = rng.chance(0.35) ? F(rng.int(1, a.d - 1), a.d) : properReduced(rng, maxDen(level) - 2);
        const c = sum(a, b);
        const st = lcdSteps(a, b, '+');
        return {
          prompt: `Calcola e riduci ai minimi termini:<br>${H(a)} + ${H(b)}`,
          answer: key(c),
          exact: true,
          options: choices(rng, H(c), fracWrong(c, [F(a.n + b.n, a.d + b.d), F(a.n + b.n, a.d * b.d), F(a.n * b.n, a.d * b.d), F(st.r + 1, st.L), F(a.n + b.n, Math.max(a.d, b.d))])),
          explanation: st.text
        };
      })
  },
  {
    id: 'op-sottrazione',
    materia: 'matematica',
    nome: 'Sottrazione tra frazioni',
    tags: ['operazioni', 'frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        let a: Frac, b: Frac;
        do {
          a = properReduced(rng, maxDen(level) - 2);
          b = rng.chance(0.35) ? F(rng.int(1, a.d - 1), a.d) : properReduced(rng, maxDen(level) - 2);
        } while (!lt(b, a));
        const c = sub(a, b);
        const st = lcdSteps(a, b, '−');
        return {
          prompt: `Calcola e riduci ai minimi termini:<br>${H(a)} − ${H(b)}`,
          answer: key(c),
          exact: true,
          options: choices(rng, H(c), fracWrong(c, [F(Math.abs(a.n - b.n), Math.abs(a.d - b.d) || 1), F(Math.abs(a.n - b.n), a.d * b.d), F(st.r + 1, st.L), sum(a, b), F(Math.abs(a.n - b.n) + 1, st.L)])),
          explanation: st.text
        };
      })
  },
  {
    id: 'fr-figura',
    materia: 'matematica',
    nome: 'Frazione su figura',
    tags: ['frazioni', 'veloce'],
    generate: (rng) =>
      ensure(() => {
        const [cols, rows] = rng.pick([[2, 2], [3, 2], [4, 2], [3, 3], [5, 2], [4, 3], [5, 3], [4, 4]] as const);
        const d = cols * rows;
        const n = rng.int(1, d - 1);
        const c = F(n, d);
        return {
          prompt: `Che frazione del quadro è colorata di <b style="color:#ffc928">giallo</b>?<br>${figura(rng, cols, rows, n)}`,
          answer: key(c),
          options: choices(rng, H(c), fracWrong(c, [F(d - n, d), F(n, d - n), F(d, n), F(n, d + 1), F(d - n, n)], false)),
          explanation: `Le parti in tutto sono ${cols} × ${rows} = <b>${d}</b> (denominatore), quelle gialle sono <b>${n}</b> (numeratore): ${H(c)}${gcd(n, d) > 1 ? `, che ridotta è ${H(c.reduced())}` : ''}.`
        };
      })
  },
  {
    id: 'fr-tipo',
    materia: 'matematica',
    nome: 'Propria, impropria, apparente',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) => {
      const d = rng.int(2, 6 + level * 2);
      const kind = rng.pick(['propria', 'impropria', 'apparente'] as const);
      let n: number;
      if (kind === 'propria') n = rng.int(1, d - 1);
      else if (kind === 'apparente') n = d * rng.int(1, 4);
      else do n = rng.int(d + 1, d * 3); while (n % d === 0);
      const opts = ['Propria', 'Impropria', 'Apparente'].map((t) => ({ html: t, correct: t.toLowerCase() === kind }));
      return {
        prompt: `Che tipo di frazione è ${H(F(n, d))}?`,
        options: opts,
        explanation: `<b>Propria</b>: numeratore minore del denominatore (vale meno di 1).<br>
          <b>Impropria</b>: numeratore maggiore (vale più di 1).<br>
          <b>Apparente</b>: il numeratore è multiplo del denominatore (è un numero intero).<br>
          ${n} e ${d}: ${kind === 'apparente' ? `${n} : ${d} = ${n / d}, quindi è apparente` : kind === 'propria' ? `${n} < ${d}, quindi è propria` : `${n} > ${d} ma non è un multiplo, quindi è impropria`}.`
      };
    }
  },
  {
    id: 'fr-completa',
    materia: 'matematica',
    nome: 'Completa la frazione equivalente',
    tags: ['frazioni', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const b = properReduced(rng, maxDen(level) - 3);
        const k = rng.int(2, 3 + level * 2);
        const askNum = rng.chance(0.6);
        const ans = askNum ? b.n * k : b.d * k;
        const prompt = askNum
          ? `${H(b)} = <span class="frac"><span>?</span><span>${b.d * k}</span></span>`
          : `${H(b)} = <span class="frac"><span>${b.n * k}</span><span>?</span></span>`;
        return {
          prompt: `Che numero va al posto del <b>?</b><br>${prompt}`,
          answer: String(ans),
          options: choices(rng, String(ans), intWrong(ans, [askNum ? b.n + k : b.d + k, askNum ? b.d * k - b.d + b.n : b.n * k + b.d, ans + k, ans - 1, askNum ? b.d * k : b.n * k])),
          explanation: askNum
            ? `Il denominatore è passato da ${b.d} a ${b.d * k}: è stato moltiplicato per <b>${k}</b>. Fai lo stesso al numeratore: ${b.n} × ${k} = <b>${ans}</b>.`
            : `Il numeratore è passato da ${b.n} a ${b.n * k}: moltiplicato per <b>${k}</b>. Fai lo stesso al denominatore: ${b.d} × ${k} = <b>${ans}</b>.`
        };
      })
  },
  {
    id: 'fr-ordine',
    materia: 'matematica',
    nome: 'Ordinare le frazioni',
    tags: ['frazioni'],
    generate: (rng, level) =>
      ensure(() => {
        const fr: Frac[] = [];
        while (fr.length < 3) {
          const f = properReduced(rng, maxDen(level));
          if (!fr.some((g) => g.eq(f))) fr.push(f);
        }
        const up = rng.chance(0.5);
        const sorted = [...fr].sort((a, b) => (lt(a, b) ? -1 : 1));
        if (!up) sorted.reverse();
        const sign = up ? ' &lt; ' : ' &gt; ';
        const fmt = (l: Frac[]) => l.map(H).join(sign);
        const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((p) => p.map((i) => fr[i]));
        const wrong = perms.filter((p) => p.some((f, i) => f !== sorted[i])).map(fmt);
        const L = fr.reduce((acc, f) => lcm(acc, f.d), 1);
        return {
          prompt: `Metti in ordine <b>${up ? 'crescente' : 'decrescente'}</b>: ${fr.map(H).join(' ; ')}`,
          options: choices(rng, fmt(sorted), wrong),
          explanation: `Porta tutto allo stesso denominatore (m.c.m. = ${L}):<br>
            ${fr.map((f) => `${H(f)} = ${H(F(f.n * (L / f.d), L))}`).join(' &nbsp; ')}<br>Poi confronta i numeratori: ${fmt(sorted)}.`
        };
      })
  },
  {
    id: 'vero-falso',
    materia: 'matematica',
    nome: 'Vero o falso',
    tags: ['frazioni', 'operazioni', 'geometria', 'veloce'],
    generate: (rng, level) => {
      const t = rng.chance(0.5);
      const which = rng.int(0, 5);
      const b = properReduced(rng, maxDen(level) - 3);
      if (which === 0) {
        const k = rng.int(2, 5);
        const k2 = t ? k : k + 1;
        return VF(rng, `${H(b)} = ${H(F(b.n * k, b.d * k2))}`, t, t ? `numeratore e denominatore sono moltiplicati entrambi per ${k}.` : `il numeratore è moltiplicato per ${k}, il denominatore per ${k2}: non sono equivalenti.`);
      }
      if (which === 1) {
        const rhs = t ? F(b.n * b.n, b.d * b.d) : F(b.n * 2, b.d * 2);
        return VF(rng, `${pow(b, 2)} = ${H(rhs)}`, t, `${pow(b, 2)} = ${H(F(b.n * b.n, b.d * b.d))}: si eleva al quadrato sia il numeratore sia il denominatore (non si moltiplica per 2).`);
      }
      if (which === 2) {
        const rhs = t ? F(b.d, b.n) : F(b.n, b.d * 2);
        return VF(rng, `Il reciproco di ${H(b)} è ${H(rhs)}`, t, `il reciproco si ottiene scambiando numeratore e denominatore: ${H(F(b.d, b.n))}.`);
      }
      if (which === 3) {
        let c: Frac;
        do c = properReduced(rng, maxDen(level));
        while (c.eq(b));
        const truth = lt(c, b);
        const L = lcm(b.d, c.d);
        return VF(rng, `${H(b)} &gt; ${H(c)}`, truth, `con denominatore ${L}: ${H(F(b.n * (L / b.d), L))} e ${H(F(c.n * (L / c.d), L))}.`);
      }
      if (which === 4) {
        const l = rng.int(3, 9);
        const claim = t ? l * l : 4 * l;
        return VF(rng, `Un quadrato di lato ${l} m ha area ${claim} m²`, claim === l * l, `area = lato × lato = ${l} × ${l} = ${l * l} m² (${4 * l} m è il perimetro).`);
      }
      const m = rng.int(2, 5), n = rng.int(2, 4);
      const claim = t ? m + n : m * n;
      return VF(rng, `${pow(b, m)} × ${pow(b, n)} = ${pow(b, claim)}`, claim === m + n, `nel prodotto di potenze con la stessa base gli esponenti si <b>sommano</b>: ${m} + ${n} = ${m + n}.`);
    }
  },
  {
    id: 'op-espressione',
    materia: 'matematica',
    nome: 'Espressioni con le frazioni',
    tags: ['operazioni'],
    generate: (rng, level) =>
      ensure(() => {
        const a = properReduced(rng, 4 + level * 2);
        const b = properReduced(rng, 4 + level * 2);
        const c = properReduced(rng, 4 + level * 2);
        if (rng.chance(0.5)) {
          // a + b × c : prima la moltiplicazione
          const p = mul(b, c);
          const r = sum(a, p);
          const wrongOrder = mul(sum(a, b), c);
          return {
            prompt: `Calcola (attenta all'ordine delle operazioni!):<br>${H(a)} + ${H(b)} × ${H(c)}`,
            answer: key(r),
            options: choices(rng, H(r), fracWrong(r, [wrongOrder, sum(a, sum(b, c)), mul(a, mul(b, c)), F(r.n + 1, r.d)])),
            explanation: `Prima la <b>moltiplicazione</b>: ${H(b)} × ${H(c)} = ${H(p)}.<br>Poi l'addizione: ${H(a)} + ${H(p)} = ${H(r)}.<br>
              (Facendo prima la somma verrebbe ${H(wrongOrder)}: sbagliato!)`
          };
        }
        // (a − b) : c  con a > b
        let x = a, y = b;
        if (!lt(y, x)) [x, y] = [y, x];
        if (x.eq(y)) return { prompt: '', options: [], explanation: '' };
        const d1 = sub(x, y);
        const r = div(d1, c);
        return {
          prompt: `Calcola:<br>(${H(x)} − ${H(y)}) : ${H(c)}`,
          answer: key(r),
          options: choices(rng, H(r), fracWrong(r, [mul(d1, c), sub(x, div(y, c)), div(c, d1), F(r.n + 1, r.d)])),
          explanation: `Prima la <b>parentesi</b>: ${H(x)} − ${H(y)} = ${H(d1)}.<br>Poi la divisione, cioè per il reciproco: ${H(d1)} × ${H(F(c.d, c.n))} = ${H(r)}.`
        };
      })
  },
  {
    id: 'op-stesso-esponente',
    materia: 'matematica',
    nome: 'Potenze con lo stesso esponente',
    tags: ['operazioni'],
    generate: (rng) =>
      ensure(() => {
        const a = properReduced(rng, 6), b = properReduced(rng, 6);
        const n = rng.int(2, 5);
        const prod = rng.chance(0.5);
        const base = prod ? mul(a, b) : div(a, b);
        const q = `<span class="pow">(?)<sup>${n}</sup></span>`;
        return {
          prompt: `Quale base va al posto del <b>?</b><br>${pow(a, n)} ${prod ? '×' : ':'} ${pow(b, n)} = ${q}`,
          options: choices(rng, H(base), fracWrong(base, [prod ? div(a, b) : mul(a, b), sum(a, b), F(a.n + b.n, a.d * b.d), div(b, a)])),
          explanation: `Con lo <b>stesso esponente</b> si ${prod ? 'moltiplicano' : 'dividono'} le basi e l'esponente resta ${n}:<br>
            ${H(a)} ${prod ? '×' : ':'} ${H(b)} = ${H(base)}.`
        };
      })
  },
  {
    id: 'geo-perimetro',
    materia: 'matematica',
    nome: 'Perimetro di rettangolo e quadrato',
    tags: ['geometria', 'veloce'],
    generate: (rng, level) =>
      ensure(() => {
        const kind = rng.int(0, 2);
        if (kind === 0) {
          const b = rng.int(3, 8 + level * 4);
          let h = rng.int(2, 6 + level * 3);
          if (h === b) h++;
          const P = 2 * (b + h);
          return {
            prompt: `Zio Savio deve recintare un orto <b>rettangolare</b> di ${b} m per ${h} m.<br>Quanti metri di recinto servono?`,
            answer: String(P), unit: ' m',
            options: choices(rng, `${P} m`, intWrong(P, [b * h, b + h, 2 * b + h, P + 2], ' m')),
            explanation: `Il recinto gira tutto intorno: perimetro = 2 × (base + altezza) = 2 × (${b} + ${h}) = <b>${P} m</b>.<br>(${b * h} sarebbe l'area, in m².)`
          };
        }
        if (kind === 1) {
          const l = rng.int(3, 8 + level * 3);
          return {
            prompt: `Un tappeto <b>quadrato</b> ha il lato di ${l} m. Qual è il suo <b>perimetro</b>?`,
            answer: String(4 * l), unit: ' m',
            options: choices(rng, `${4 * l} m`, intWrong(4 * l, [l * l, 2 * l, 3 * l, 4 * l + 4], ' m')),
            explanation: `Il quadrato ha 4 lati uguali: perimetro = 4 × lato = 4 × ${l} = <b>${4 * l} m</b>.`
          };
        }
        const b = rng.int(4, 10 + level * 3);
        let h = rng.int(2, 6 + level * 3);
        if (h === b) h++;
        const P = 2 * (b + h);
        return {
          prompt: `Un rettangolo ha perimetro <b>${P} m</b> e base <b>${b} m</b>. Quanto misura l'altezza?`,
          answer: String(h), unit: ' m',
          options: choices(rng, `${h} m`, intWrong(h, [P - b, P / 2, P - 2 * b, h + 1, P / 4].filter(Number.isInteger), ' m')),
          explanation: `Il semiperimetro (base + altezza) è ${P} : 2 = ${P / 2} m.<br>Altezza = ${P / 2} − ${b} = <b>${h} m</b>.`
        };
      })
  },
  {
    id: 'geo-problema',
    materia: 'matematica',
    nome: 'Problemi di geometria in più passaggi',
    tags: ['geometria'],
    generate: (rng, level) =>
      ensure(() => {
        if (rng.chance(0.5)) {
          const l = rng.int(3, 7 + level * 2);
          const P = 4 * l;
          return {
            prompt: `Una piazza <b>quadrata</b> ha il perimetro di ${P} m.<br>Qual è la sua <b>area</b>?`,
            answer: String(l * l), unit: ' m²',
            options: choices(rng, `${l * l} m²`, intWrong(l * l, [P, l * 4 * 2, (P / 2) ** 2, l * l + l, P * l].filter((x) => x !== l * l), ' m²')),
            explanation: `1) Lato = perimetro : 4 = ${P} : 4 = ${l} m.<br>2) Area = lato × lato = ${l} × ${l} = <b>${l * l} m²</b>.`
          };
        }
        const b = rng.int(4, 9 + level * 3);
        let h = rng.int(2, 6 + level * 2);
        if (h === b) h++;
        const P = 2 * (b + h);
        const A = b * h;
        return {
          prompt: `Un campo da calcio <b>rettangolare</b> ha perimetro ${P} m e base ${b} m.<br>Qual è la sua <b>area</b>?`,
          answer: String(A), unit: ' m²',
          options: choices(rng, `${A} m²`, intWrong(A, [P * b, b * (P - b), b * (P / 2), A + b, (P / 2) * h].filter((x) => x !== A), ' m²')),
          explanation: `1) Base + altezza = ${P} : 2 = ${P / 2} m.<br>2) Altezza = ${P / 2} − ${b} = ${h} m.<br>3) Area = ${b} × ${h} = <b>${A} m²</b>.`
        };
      })
  }
];
