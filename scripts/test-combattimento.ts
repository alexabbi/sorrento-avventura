/**
 * Controllo dei combattimenti: nemici, schivate, muri, zone sicure, difesa, notte e negozio.
 * Esegui con: npm test
 */
import assert from 'node:assert/strict';
import {
  ARCO, CALMA, CICLO, DURATE, Difesa, GUINZAGLIO, LONTANO, PROTEZIONE, RECUPERO, RICOMPARSA, SPADA,
  bersaglio, buio, colpisci, creaNemico, eNotte, lineaLibera, passoNemico, postoLibero, vitaNemico
} from '../src/combattimento';
import type { Giocatrice, Ostacolo } from '../src/combattimento';
import { FONDO, MONDO, costruisci, luogoIn, posizione, suoli, ultimoCapitolo } from '../src/contenuti/mondo';
import { Rng } from '../src/rng';
import { SHOP, maxHearts, newState, ricaricaScudo, swordPower } from '../src/three/state';

const DT = 1 / 60;
const VELOCITA = 7.5; // chi gioca, senza stivali
const rng = new Rng(5);
const caso = () => rng.next();
const chi = (x: number, z: number, attaccabile = true, y = 0): Giocatrice => ({ x, y, z, attaccabile });
const muro: Ostacolo = { x0: 1.5, x1: 2, z0: -20, z1: 20, y0: 0, y1: 4 };

for (const tipo of MONDO.nemici) {
  assert.ok(tipo.velocita < VELOCITA * 0.6, `${tipo.nome}: deve essere facile scappare anche da telefono`);
  assert.ok(tipo.danno <= 2, `${tipo.nome}: troppo forte`);
  for (const livello of [1, 3, 10, 50]) {
    const v = vitaNemico(tipo, livello);
    assert.ok(v >= tipo.vita && v <= tipo.vita * 3);
  }

  // ── chi resta ferma viene colpita, ma non in continuazione
  let n = creaNemico(tipo, 0, 0, 5, 1);
  let colpi = 0, primo = -1;
  for (let t = 0; t < 10; t += DT) if (passoNemico(n, DT, chi(4, 0), [], caso)) {
    colpi++;
    if (primo < 0) primo = t;
  }
  assert.ok(colpi >= 2 && colpi <= 6, `${tipo.nome}: ${colpi} colpi in 10 secondi`);
  assert.ok(primo > 0.5, `${tipo.nome}: colpisce senza preavviso`);

  // ── chi si allontana appena il nemico si prepara schiva sempre, anche reagendo dopo un quarto di secondo
  n = creaNemico(tipo, 0, 0, 5, 1);
  let x = 3, reazione = 0;
  for (let t = 0; t < 20; t += DT) {
    reazione = n.fase === 'carica' ? reazione + DT : 0;
    if (reazione > 0.25) x += VELOCITA * DT;
    else if (n.fase !== 'carica' && x > 3) x = Math.max(3, x - VELOCITA * DT);
    assert.equal(passoNemico(n, DT, chi(x, 0), [], caso), false, `${tipo.nome}: non si riesce a schivare`);
  }

  // ── dietro un muro, in alto o non attaccabile: niente colpi e niente muri attraversati
  for (const [g, ostacoli] of [[chi(2.5, 0), [muro]], [chi(1, 0, true, 3), []], [chi(1, 0, false), []]] as [Giocatrice, Ostacolo[]][]) {
    n = creaNemico(tipo, 0, 0, 5, 1);
    for (let t = 0; t < 15; t += DT) {
      assert.equal(passoNemico(n, DT, g, ostacoli, caso), false, `${tipo.nome}: colpisce quando non dovrebbe`);
      assert.ok(postoLibero(n.x, n.z, ostacoli), `${tipo.nome}: è entrato in un muro`);
    }
  }

  // ── non si allontana troppo da casa, nemmeno inseguendo o spinto dai colpi
  n = { ...creaNemico(tipo, 0, 0, 4, 1), vita: 9999 };
  for (let t = 0; t < 40; t += DT) {
    passoNemico(n, DT, chi(n.x + 2.5, n.z), [], caso);
    if (rng.chance(0.02)) colpisci(n, 1, n.x - 1, n.z);
    assert.ok(Math.hypot(n.x, n.z) <= 4 + GUINZAGLIO + 0.001, `${tipo.nome}: è scappato dalla sua zona`);
  }

  // ── un colpo interrompe l'attacco; sconfitto, ricompare solo dopo un po' e se si è lontane
  n = creaNemico(tipo, 0, 0, 5, 1);
  while (n.fase !== 'carica') passoNemico(n, DT, chi(1, 0), [], caso);
  assert.equal(colpisci(n, 1, 1, 0), n.vita === 0);
  assert.notEqual(n.fase, 'carica');
  while (!colpisci(n, 1, 1, 0));
  assert.equal(n.fase, 'sconfitto');
  assert.equal(colpisci(n, 1, 1, 0), false, 'non si può sconfiggere due volte');
  for (let t = 0; t < RICOMPARSA + 5; t += DT) assert.equal(passoNemico(n, DT, chi(1, 0), [], caso), false);
  assert.equal(n.fase, 'sconfitto', 'non deve ricomparire addosso a chi gioca');
  passoNemico(n, DT, chi(LONTANO + 1, 0), [], caso);
  assert.equal(n.fase, 'gira');
  assert.equal(n.vita, n.vitaMax);
}

// ── nella mappa vera: posti liberi, lontani dalla partenza, e mai un colpo nelle zone sicure
for (let livello = 1; livello <= ultimoCapitolo() + 1; livello++) {
  const g = costruisci(livello);
  const ostacoli = [...g.blocchi, ...g.invisibili, ...g.cancelli]
    .filter((b) => b.solido)
    .map((b): Ostacolo => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, y0: b.y, y1: b.y + b.h }));
  const terreno = suoli(livello);
  for (const t of terreno) ostacoli.push({ x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, y0: FONDO, y1: t.y });
  const [px, , pz] = posizione(MONDO.partenza);
  assert.ok(g.nemici.length > 0);
  for (const { tipo, pos: [x, y, z], raggio } of g.nemici) {
    const dove = `${tipo.nome} in (${x}, ${z})`;
    assert.ok(postoLibero(x, z, ostacoli, y), `${dove}: nasce dentro un ostacolo`);
    assert.ok(Math.hypot(x - px, z - pz) > 20, `${dove}: troppo vicino alla partenza`);
    const n = creaNemico(tipo, x, z, raggio, livello, y);
    let percorsi = 0;
    for (let t = 0; t < 60; t += DT) {
      const prima: [number, number] = [n.x, n.z];
      // una giocatrice che gira intorno al nemico, come farebbe il gioco
      const gx = x + Math.cos(t * 0.7) * 6, gz = z + Math.sin(t * 0.7) * 6;
      const attaccabile = !luogoIn(gx, gz, livello)?.sicuro;
      const colpo = passoNemico(n, DT, chi(gx, gz, attaccabile && t > 20, y), ostacoli, caso);
      assert.ok(!colpo || attaccabile, `${dove}: colpisce in una zona sicura`);
      assert.ok(postoLibero(n.x, n.z, ostacoli, y), `${dove}: è entrato in un ostacolo`);
      assert.ok(terreno.some((s) => s.y === y && n.x >= s.x0 && n.x <= s.x1 && n.z >= s.z0 && n.z <= s.z1), `${dove}: cammina nel vuoto`);
      percorsi += Math.hypot(n.x - prima[0], n.z - prima[1]);
    }
    assert.ok(percorsi > 5, `${dove}: resta bloccato`);
  }
}

// ── visuale: i muri la bloccano, le panchine e gli archi no
assert.equal(lineaLibera(0, 0, 4, 0, [muro]), false);
assert.equal(lineaLibera(0, 0, 1, 0, [muro]), true);
assert.equal(lineaLibera(0, 0, 0, 5, [muro]), true);
assert.equal(lineaLibera(0, 0, 4, 0, [{ ...muro, y1: 0.55 }]), true);
assert.equal(lineaLibera(0, 0, 4, 0, [{ ...muro, y0: 5, y1: 6 }]), true);

// ── mira automatica: il più vicino, visibile, e di notte anche le ombrette
const [fisso, notturno] = [MONDO.nemici.find((t) => t.quando === 'sempre')!, MONDO.nemici.find((t) => t.quando === 'notte')!];
const vicino = creaNemico(notturno, 0, 2, 3, 1), medio = creaNemico(fisso, 0, 5, 3, 1), dietro = creaNemico(fisso, 3, 0, 3, 1);
const tutti = [medio, dietro, vicino];
assert.equal(bersaglio(tutti, chi(0, 0), ARCO.portata, true, [muro]), vicino);
assert.equal(bersaglio(tutti, chi(0, 0), ARCO.portata, false, [muro]), medio);
assert.equal(bersaglio([medio, dietro], chi(0, 0), SPADA.portata, false, [muro]), null);
assert.equal(bersaglio([dietro], chi(0, 0), SPADA.portata, false, []), dietro);

// ── difesa
let ricarica: number | null = null;
const d = new Difesa(() => 3, () => ricarica);
assert.equal(d.subisci(1), 'colpita');
assert.equal(d.subisci(1), 'niente', 'dopo un colpo si è protette');
d.passo(PROTEZIONE + 0.01);
ricarica = 5;
assert.equal(d.subisci(1), 'parato');
assert.equal(d.cuori, 2);
d.passo(PROTEZIONE + 0.01);
assert.equal(d.subisci(1), 'colpita', 'lo scudo si deve ricaricare');
for (let t = 0; t < 5; t += DT) d.passo(DT);
assert.equal(d.scudoPronto, true);
ricarica = null;
assert.equal(d.subisci(5), 'ko');
assert.equal(d.cuori, 0);
d.rialza();
assert.deepEqual([d.cuori, d.subisci(1)], [3, 'niente']);
for (let t = 0; t < 5; t += DT) d.passo(DT);
assert.equal(d.subisci(1), 'colpita');
for (let t = 0; t < CALMA + RECUPERO + 0.1; t += DT) d.passo(DT);
assert.equal(d.cuori, 3, 'restando al sicuro i cuori tornano');
for (let t = 0; t < 60; t += DT) d.passo(DT);
assert.equal(d.cuori, 3, 'mai oltre il massimo');

// ── giorno e notte: si comincia di giorno, senza salti, e la notte dura meno
assert.equal(buio(0), 0);
let notte = 0;
for (let t = 0; t < CICLO * 2; t += 0.1) {
  assert.ok(buio(t) >= 0 && buio(t) <= 1);
  assert.ok(Math.abs(buio(t + 0.1) - buio(t)) < 0.02, `la luce salta a ${t.toFixed(1)} s`);
  if (t < CICLO && eNotte(t)) notte += 0.1;
}
assert.ok(notte > DURATE.notte && notte < CICLO * 0.4);

// ── negozio: ogni acquisto serve e quelli migliori richiedono i precedenti
const s = newState();
assert.deepEqual([swordPower(s), maxHearts(s), ricaricaScudo(s)], [1, 5, null]);
for (const x of SHOP) if (x.requires) assert.ok(SHOP.some((y) => y.id === x.requires), `${x.id}: richiede un oggetto che non esiste`);
s.owned = ['scudo'];
assert.deepEqual([maxHearts(s), ricaricaScudo(s)], [6, 10]);
s.owned = ['scudo', 'scudo-ferro', 'armatura', 'armatura-ferro', 'spada-legno'];
assert.deepEqual([swordPower(s), maxHearts(s), ricaricaScudo(s)], [2, 11, 5]);

console.log(`✓ Combattimento: ${MONDO.nemici.length} tipi di nemici; schivate, muri, zone sicure, difesa e notte a posto.`);
