/**
 * Controllo della costruzione: materiali, blocchi, annulla, salvataggi e cella toccata.
 * Esegui con: npm test
 */
import assert from 'node:assert/strict';
import { LATO, MATERIALI, MAX_BLOCCHI, annulla, cellaToccata, chiaveCella, dentroGriglia, ediliziaVuota, metti, pulisciEdilizia, regalaKit, togli } from '../src/costruzione';
import type { Cella, Edilizia, Mossa } from '../src/costruzione';
import { luogoDelTerreno } from '../src/contenuti/mondo';
import { HALF, HEIGHT } from '../src/fisica';
import { Rng } from '../src/rng';
import { migrate, newState, nuovoLivello } from '../src/three/state';

const g = luogoDelTerreno().terreno;
const rng = new Rng(11);
const ricco = (): Edilizia => ({ ...ediliziaVuota(), materiali: { legno: 9999, pietra: 9999, mattoni: 9999 } });
const totale = (s: Edilizia) => Object.keys(s.costruzione).length + MATERIALI.reduce((a, m) => a + s.materiali[m.id], 0);
const cella = (): Cella => [rng.int(0, g.celle - 1), rng.int(0, g.alto - 1), rng.int(0, g.celle - 1)];

assert.ok(LATO * 2 > HEIGHT && LATO > HALF * 2, 'da una porta alta due blocchi e larga uno si deve passare');
assert.ok(MAX_BLOCCHI <= g.celle * g.celle * g.alto);

// ── kit: una volta sola
const k = ediliziaVuota();
assert.ok(regalaKit(k));
const conKit = { ...k.materiali };
assert.equal(regalaKit(k), null);
assert.deepEqual(k.materiali, conKit);

// ── mettere e togliere
const s = ediliziaVuota();
assert.equal(metti(s, g, [0, 0, 0], 'legno'), 'finito');
s.materiali.legno = 2;
assert.equal(metti(s, g, [0, 0, 0], 'legno'), 'ok');
assert.equal(metti(s, g, [0, 0, 0], 'legno'), 'occupata');
for (const c of [[-1, 0, 0], [g.celle, 0, 0], [0, g.alto, 0], [0, 0, g.celle], [0.5, 0, 0]] as Cella[]) assert.equal(metti(s, g, c, 'legno'), 'fuori');
assert.equal(s.materiali.legno, 1);
assert.equal(togli(s, [0, 0, 0]), 'legno');
assert.equal(togli(s, [0, 0, 0]), null);
assert.equal(s.materiali.legno, 2);

// ── mosse a caso: il materiale non si crea e non si perde, e annullando tutto si torna all'inizio
const r = ricco();
for (let i = 0; i < 40; i++) metti(r, g, cella(), rng.pick(MATERIALI).id);
const inizio = JSON.parse(JSON.stringify(r)) as Edilizia;
const tot = totale(r);
const mosse: Mossa[] = [];
for (let i = 0; i < 3000; i++) {
  const c = cella();
  const m = rng.pick(MATERIALI).id;
  if (rng.chance(0.5)) {
    if (metti(r, g, c, m) === 'ok') mosse.push({ tipo: 'messo', cella: c, materiale: m });
  } else {
    const tolto = togli(r, c);
    if (tolto) mosse.push({ tipo: 'tolto', cella: c, materiale: tolto });
  }
  assert.equal(totale(r), tot);
}
while (mosse.length) annulla(r, g, mosse.pop()!);
assert.deepEqual(r, inizio);

// ── limite dei blocchi
const p = ricco();
for (let y = 0; y < g.alto; y++) for (let x = 0; x < g.celle; x++) for (let z = 0; z < g.celle; z++) metti(p, g, [x, y, z], 'pietra');
assert.equal(Object.keys(p.costruzione).length, MAX_BLOCCHI);
assert.equal(metti(p, g, [0, g.alto - 1, 0], 'legno'), 'pieno');

// ── cella toccata: confronto con un metodo indipendente, che avanza lungo il raggio a passi piccolissimi
let colpiti = 0, prato = 0, diversi = 0;
for (let i = 0; i < 2500; i++) {
  const e = ricco();
  const n = rng.int(0, 60);
  for (let j = 0; j < n; j++) metti(e, g, cella(), 'legno');
  const ang = rng.next() * Math.PI * 2;
  const o: Cella = [g.celle / 2 + Math.cos(ang) * 18, 3 + rng.next() * 18, g.celle / 2 + Math.sin(ang) * 18];
  const verso = [rng.next() * g.celle, rng.next() * 3, rng.next() * g.celle];
  const v = verso.map((x, j) => x - o[j]);
  const lung = Math.hypot(...v);
  const d = v.map((x) => x / lung) as Cella;
  const t = cellaToccata(o, d, g, e.costruzione);

  let atteso: Cella | null = null;
  for (let q = 0; q < 60; q += 0.002) {
    const c = [0, 1, 2].map((j) => Math.floor(o[j] + d[j] * q)) as Cella;
    if (e.costruzione[chiaveCella(c)]) {
      atteso = c;
      break;
    }
  }
  if (String(t?.colpita ?? null) !== String(atteso)) diversi++;
  if (t?.colpita) colpiti++;
  else if (t) prato++;
  if (t?.davanti) {
    assert.ok(dentroGriglia(t.davanti, g));
    assert.ok(!e.costruzione[chiaveCella(t.davanti)], 'la cella davanti deve essere libera');
    if (t.colpita) assert.equal(t.davanti.reduce((a, x, j) => a + Math.abs(x - t.colpita![j]), 0), 1, 'deve toccare la faccia colpita');
    else assert.equal(t.davanti[1], 0, 'sul prato si costruisce al piano terra');
  }
}
assert.ok(colpiti > 300 && prato > 300, `prova poco significativa: ${colpiti} blocchi, ${prato} sul prato`);
// il metodo a passi può saltare uno spigolo appena sfiorato: si ammettono pochissime differenze
assert.ok(diversi <= 2500 * 0.005, `${diversi} tocchi diversi dal metodo di confronto`);
// casi esatti: dall'alto sul prato, sopra un blocco, sul tetto massimo, di lato dal bordo, fuori
const uno = { '3,0,3': 'legno' } as const;
assert.deepEqual(cellaToccata([5.5, 20, 5.5], [0, -1, 0], g, uno), { colpita: null, davanti: [5, 0, 5] });
assert.deepEqual(cellaToccata([3.5, 20, 3.5], [0, -1, 0], g, uno), { colpita: [3, 0, 3], davanti: [3, 1, 3] });
assert.deepEqual(cellaToccata([3.5, 20, 3.5], [0, -1, 0], g, { [`3,${g.alto - 1},3`]: 'legno' }), { colpita: [3, g.alto - 1, 3], davanti: null });
assert.deepEqual(cellaToccata([-5, 0.5, 3.5], [1, 0, 0], g, uno), { colpita: [3, 0, 3], davanti: [2, 0, 3] });
assert.deepEqual(cellaToccata([-5, 0.5, 3.5], [1, 0, 0], g, { '0,0,3': 'legno' }), { colpita: [0, 0, 3], davanti: null });
assert.equal(cellaToccata([-5, 20, -5], [0, -1, 0], g, uno), null);

// ── salvataggi
const base = { ...newState(), coins: 7 };
metti(Object.assign(base, { materiali: { legno: 5, pietra: 1, mattoni: 0 } }), g, [1, 0, 1], 'legno');
assert.deepEqual(migrate(JSON.parse(JSON.stringify(base))), base, 'salvare e ricaricare non deve cambiare niente');
nuovoLivello(base);
assert.deepEqual([base.costruzione, base.materiali.legno], [{ '1,0,1': 'legno' }, 4], 'la costruzione resta dopo il boss');
const { materiali: _m, costruzione: _c, kit: _k, ...v4 } = { ...newState(), v: 4, coins: 30, level: 2 };
assert.deepEqual(migrate(v4), { ...newState(), coins: 30, level: 2 }, 'una partita della fase 2 si apre senza perdere niente');
const sporco = pulisciEdilizia({
  kit: true,
  materiali: { legno: -3, pietra: 'x', mattoni: 2.7 },
  costruzione: { '1,1,1': 'pietra', '1,1': 'legno', boh: 'legno', '2,2,2': 'oro' }
} as unknown as Edilizia);
assert.deepEqual(sporco, { kit: true, materiali: { legno: 0, pietra: 0, mattoni: 2 }, costruzione: { '1,1,1': 'pietra' } });

console.log(`✓ Costruzione: materiali, annulla, salvataggi e ${colpiti + prato} tocchi controllati (${diversi} differenze sugli spigoli).`);
