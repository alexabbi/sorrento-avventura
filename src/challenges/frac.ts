import type { Rng } from '../rng';
import type { Generated, Option } from './types';

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}
export const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

export class Frac {
  constructor(public n: number, public d: number) {}
  reduced(): Frac {
    const g = gcd(this.n, this.d);
    return new Frac(this.n / g, this.d / g);
  }
  eq(o: Frac): boolean {
    return this.n * o.d === o.n * this.d;
  }
  get key(): string {
    return `${this.n}/${this.d}`;
  }
  get valid(): boolean {
    return Number.isInteger(this.n) && Number.isInteger(this.d) && this.n >= 0 && this.d > 0;
  }
}
export const F = (n: number, d: number) => new Frac(n, d);

/** Frazione in colonna (numeratore sopra, denominatore sotto). Interi mostrati come numeri. */
export function H(f: Frac): string {
  if (f.d === 1) return `<span class="int">${f.n}</span>`;
  return `<span class="frac"><span>${f.n}</span><span>${f.d}</span></span>`;
}
export const pow = (f: Frac, e: number | string, paren = true) =>
  `<span class="pow">${paren ? '(' : ''}${H(f)}${paren ? ')' : ''}<sup>${e}</sup></span>`;

/** frazione propria ridotta con denominatore in [2, maxD] */
export function properReduced(rng: Rng, maxD: number, minD = 2): Frac {
  for (;;) {
    const d = rng.int(minD, maxD);
    const n = rng.int(1, d - 1);
    if (gcd(n, d) === 1) return F(n, d);
  }
}

/**
 * Costruisce le opzioni: la corretta + distrattori unici (per HTML).
 * `exclude` scarta i distrattori che sarebbero comunque giusti (es. stesso valore).
 */
export function choices(
  rng: Rng,
  correctHtml: string,
  distractors: string[],
  count = 4
): Option[] {
  const seen = new Set([correctHtml]);
  const wrong: string[] = [];
  for (const d of distractors) {
    if (!seen.has(d)) {
      seen.add(d);
      wrong.push(d);
    }
  }
  rng.shuffle(wrong);
  const opts: Option[] = [
    { html: correctHtml, correct: true },
    ...wrong.slice(0, count - 1).map((html) => ({ html, correct: false }))
  ];
  return rng.shuffle(opts);
}

/** Distrattori-frazione: validi, diversi per valore dalla risposta giusta. */
export function fracWrong(correct: Frac, cands: Frac[], reduce = true): string[] {
  return cands
    .filter((c) => c.valid && !c.eq(correct))
    .map((c) => H(reduce ? c.reduced() : c));
}

export function intWrong(correct: number, cands: number[], unit = ''): string[] {
  return cands
    .filter((c) => Number.isInteger(c) && c > 0 && c !== correct)
    .map((c) => `${c}${unit}`);
}

/** Riprova finché il generatore produce almeno `min` opzioni. */
export function ensure(gen: () => Generated, min = 4): Generated {
  for (let i = 0; i < 50; i++) {
    const g = gen();
    if (g.options.length >= min) return g;
  }
  return gen();
}

/** "3/4" oppure "5" (interi senza /1) */
export const key = (f: Frac) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);

/** legge "3/4", "12", "12/1"; null se non valido */
export function parseFrac(t: string): Frac | null {
  const m = t.trim().match(/^(\d+)(?:\/(\d+))?$/);
  if (!m) return null;
  const f = F(+m[1], m[2] ? +m[2] : 1);
  return f.d > 0 ? f : null;
}
