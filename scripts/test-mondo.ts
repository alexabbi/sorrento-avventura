/**
 * Controllo del mondo: dati validi, missioni completabili e mappa percorribile.
 * Simula gli spostamenti con le misure vere del personaggio e verifica che si possano
 * raggiungere tutti i personaggi, gli oggetti, i forzieri, le monete e il boss.
 * Esegui con: npm test
 */
import assert from 'node:assert/strict';
import { mathTopics } from '../src/challenges/topics-math';
import { mathTopics2 } from '../src/challenges/topics-math2';
import { LATO } from '../src/costruzione';
import { FONDO, MONDO, bossDietroCancello, capitolo, controllaMondo, costruisci, dentroMappa, suoli, ultimoCapitolo, luogoDelTerreno, luogoDelBoss, personaggiDelLivello, posizione } from '../src/contenuti/mondo';
import type { Pos } from '../src/contenuti/mondo';
import { ANELLO, GRAVITY, HALF, HEIGHT, JUMP_V, PRESA, REACH } from '../src/fisica';
import { chiChiude, comincia, corrente, daPrendere, domandeRichieste, missioniDelLivello, prendi, pronta, rispostaGiusta, secondiCorsa, testoObiettivo } from '../src/missioni';
import type { Partita } from '../src/missioni';
import { PROFILI, scegliProfilo } from '../src/profili';
import { SHOP } from '../src/three/state';

let errori = 0;
const fail = (msg: string) => {
  errori++;
  console.error('✗', msg);
};

// ── dati
const tagNoti = new Set([...mathTopics, ...mathTopics2].flatMap((t) => t.tags));
controllaMondo(MONDO, tagNoti, new Set(SHOP.map((x) => x.id))).forEach(fail);
if (errori) process.exit(1);

// ── mappa
interface Scatola { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
const scatola = (x: number, y: number, z: number, w: number, h: number, d: number): Scatola => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
const PASSO = 0.25;
const SALTO = (JUMP_V * JUMP_V) / (2 * GRAVITY) - 0.15; // un po' di margine: non deve servire il salto perfetto
/** il doppio salto del negozio (il secondo è al 90%) arriva più in alto */
const DOPPIO_SALTO = ((1 + 0.81) * JUMP_V * JUMP_V) / (2 * GRAVITY);

/** Dice se un punto è raggiungibile. `trappole` raccoglie i punti da cui non si riesce più a tornare alla partenza. */
function esplora(livello: number, cancelloAperto: boolean, salto = SALTO, trappole?: Pos[]): (p: Pos, raggio: number) => boolean {
  const g = costruisci(livello);
  const terreno = suoli(livello);
  const solide = [...g.blocchi, ...g.invisibili].filter((b) => b.solido).map((b) => scatola(b.x, b.y, b.z, b.w, b.h, b.d));
  for (const t of terreno) solide.push({ x0: t.x0, x1: t.x1, y0: FONDO, y1: t.y, z0: t.z0, z1: t.z1 });
  g.forzieri.forEach(({ pos: [x, y, z] }) => solide.push(scatola(x, y, z, 1.4, 0.8, 1)));
  for (const p of personaggiDelLivello(livello)) {
    const [x, y, z] = posizione(p);
    if (p.missione?.tipo !== 'nascondino') solide.push(scatola(x, y, z, 1, 2.4, 0.8));
  }
  if (!cancelloAperto) g.cancelli.filter((b) => b.solido).forEach((b) => solide.push(scatola(b.x, b.y, b.z, b.w, b.h, b.d)));

  // griglia per trovare in fretta le scatole vicine
  const CELLA = 4;
  const griglia = new Map<string, Scatola[]>();
  for (const s of solide)
    for (let i = Math.floor((s.x0 - 1) / CELLA); i <= Math.floor((s.x1 + 1) / CELLA); i++)
      for (let j = Math.floor((s.z0 - 1) / CELLA); j <= Math.floor((s.z1 + 1) / CELLA); j++) {
        const k = `${i},${j}`;
        if (!griglia.has(k)) griglia.set(k, []);
        griglia.get(k)!.push(s);
      }
  /** altezze a cui si può stare in piedi in un punto */
  const memo = new Map<string, number[]>();
  const appoggi = (ix: number, iz: number): number[] => {
    const k = `${ix},${iz}`;
    const gia = memo.get(k);
    if (gia) return gia;
    const x = ix * PASSO, z = iz * PASSO;
    let r: number[] = [];
    if (dentroMappa(x, z, HALF, terreno)) {
      const qui = (griglia.get(`${Math.floor(x / CELLA)},${Math.floor(z / CELLA)}`) ?? []).filter(
        (s) => s.x0 < x + HALF && s.x1 > x - HALF && s.z0 < z + HALF && s.z1 > z - HALF
      );
      r = [...new Set(qui.map((s) => s.y1))].filter((y) => !qui.some((s) => s.y0 < y + HEIGHT - 0.001 && s.y1 > y + 0.001));
    }
    memo.set(k, r);
    return r;
  };

  const visti = new Set<string>();
  const raggiunti: Pos[] = [];
  const nome = (ix: number, y: number, iz: number) => `${ix},${y.toFixed(2)},${iz}`;
  /** da quali punti si arriva a ciascun punto */
  const prima = new Map<string, string[]>();
  const [sx, sy, sz] = posizione(MONDO.partenza);
  const coda: [number, number, number][] = [[Math.round(sx / PASSO), sy, Math.round(sz / PASSO)]];
  assert.ok(appoggi(coda[0][0], coda[0][2]).includes(sy), 'il punto di partenza è dentro un ostacolo');
  while (coda.length) {
    const [ix, y, iz] = coda.pop()!;
    const k = nome(ix, y, iz);
    if (visti.has(k)) continue;
    visti.add(k);
    raggiunti.push([ix * PASSO, y, iz * PASSO]);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const ny of appoggi(ix + dx, iz + dz)) {
      if (ny > y + salto) continue;
      coda.push([ix + dx, ny, iz + dz]);
      if (!trappole) continue;
      const dopo = nome(ix + dx, ny, iz + dz);
      if (!prima.has(dopo)) prima.set(dopo, []);
      prima.get(dopo)!.push(k);
    }
  }
  if (trappole) {
    // si percorrono i passaggi al contrario partendo dall'inizio: chi resta fuori non può tornare
    const tornano = new Set<string>();
    const daFare = [nome(Math.round(sx / PASSO), sy, Math.round(sz / PASSO))];
    while (daFare.length) {
      const k = daFare.pop()!;
      if (tornano.has(k)) continue;
      tornano.add(k);
      daFare.push(...(prima.get(k) ?? []));
    }
    for (const r of raggiunti) if (!tornano.has(nome(r[0] / PASSO, r[1], r[2] / PASSO))) trappole.push(r);
  }
  return ([x, y, z], raggio) => raggiunti.some((r) => Math.hypot(r[0] - x, r[2] - z) < raggio && Math.abs(r[1] - y) < 0.9);
}

// tutti i capitoli, più il primo rifatto con la mappa tutta aperta
const livelli = Array.from({ length: ultimoCapitolo() + 1 }, (_, i) => i + 1);
for (const livello of livelli) {
  const conCancello = bossDietroCancello(livello);
  const trappole: Pos[] = [];
  const chiuso = esplora(livello, !conCancello, SALTO, trappole);
  if (trappole.length) fail(`livello ${livello}: da ${trappole.length} punti non si torna più indietro, per esempio (${trappole[0].map((n) => n.toFixed(1)).join(', ')})`);
  const aperto = esplora(livello, true);
  const controlla = (cosa: string, p: Pos, raggio: number, dove = chiuso) => {
    if (!dove(p, raggio)) fail(`livello ${livello}: ${cosa} non si può raggiungere (${p.map((n) => n.toFixed(1)).join(', ')})`);
  };
  for (const p of personaggiDelLivello(livello)) controlla(p.nome, posizione(p), REACH - 0.3);
  for (const p of missioniDelLivello(livello)) {
    const m = p.missione;
    const raggio = m.tipo === 'corsa' ? ANELLO - 0.6 : PRESA - 0.3;
    m.punti?.forEach((x, i) => controlla(`missione di ${p.nome}, punto ${i + 1}`, posizione(x), raggio));
  }
  const g = costruisci(livello);
  g.forzieri.forEach((f) => controlla(`forziere "${f.id}"`, f.pos, REACH - 0.5, aperto));
  g.monete.forEach((c, i) => controlla(`moneta ${i + 1}`, c, 1.1, aperto));
  g.mucchi.forEach((x, i) => controlla(`mucchio ${i + 1} (${x.materiale})`, x.pos, PRESA - 0.3));
  const { pos: [tx, tz], terreno: t } = luogoDelTerreno();
  controlla('ingresso del terreno', [tx + t.ingresso.x, 0, tz + t.ingresso.z], 0.4);
  const meta = (t.celle * LATO) / 2;
  for (const s of g.blocchi.filter((x) => x.solido))
    if (Math.abs(s.x - tx - t.x) < meta + s.w / 2 && Math.abs(s.z - tz - t.z) < meta + s.d / 2) fail(`un ostacolo occupa il terreno personale (${s.x}, ${s.z})`);
  if (!dentroMappa(tx + t.x, tz + t.z, meta, suoli(1))) fail('il terreno personale esce dalla mappa');
  const b = luogoDelBoss(livello)!;
  const arena = posizione({ luogo: b.id, x: b.boss.x, z: b.boss.z });
  controlla(b.boss.nome, arena, b.boss.raggio, aperto);
  controlla('uscita dallo scontro col boss', posizione({ luogo: b.id, ...b.boss.fuori }), 0.4);
  if (conCancello && esplora(livello, false, DOPPIO_SALTO)(arena, b.boss.raggio)) fail(`livello ${livello}: si arriva a ${b.boss.nome} anche col cancello chiuso`);
}

// ── missioni: si completano tutte, in ordine, per entrambe le giocatrici
for (const profilo of PROFILI)
  for (const livello of [...livelli, Math.max(...livelli) + 5]) {
    scegliProfilo(profilo.id);
    const s: Partita = { level: livello, missioni: {} };
    const elenco = missioniDelLivello(livello);
    assert.ok(elenco.length > 0 && elenco.every((p) => MONDO.luoghi.find((l) => l.id === p.luogo)!.livello === capitolo(livello)));
    const controllaTesto = (t: string) => assert.ok(!/[{}]|undefined|NaN/.test(t), `testo non valido: ${t}`);
    for (const p of elenco) {
      assert.equal(corrente(s)?.id, p.id);
      controllaTesto(testoObiettivo(s, p));
      assert.equal(rispostaGiusta(s, p), false, 'non si può chiudere una missione mai cominciata');
      comincia(s, p);
      for (let i = 0; i < daPrendere(p.missione); i++) {
        assert.equal(pronta(s, p), false);
        controllaTesto(testoObiettivo(s, p));
        prendi(s, p, i);
        prendi(s, p, i); // prenderlo due volte non deve contare doppio
      }
      assert.equal(pronta(s, p), true, `${p.id} non diventa pronta`);
      controllaTesto(testoObiettivo(s, p));
      assert.ok(chiChiude(p));
      const n = domandeRichieste(p.missione);
      for (let i = 1; i <= n; i++) assert.equal(rispostaGiusta(s, p), i === n);
      if (p.missione.tipo === 'corsa') assert.ok(secondiCorsa(p.missione, livello) > 0);
    }
    assert.equal(corrente(s), null);
  }

if (errori) {
  console.error(`\n${errori} problemi nel mondo.`);
  process.exit(1);
}
console.log(`✓ Mondo: ${MONDO.luoghi.length} luoghi, ${MONDO.personaggi.length} personaggi e ${MONDO.personaggi.filter((p) => p.missione).length} missioni; tutto raggiungibile e completabile.`);
