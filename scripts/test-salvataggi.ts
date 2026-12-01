/**
 * Controllo dei salvataggi: partenza da zero, separazione tra profili, backup.
 * Usa un localStorage finto. Esegui con: npm test
 */
import assert from 'node:assert/strict';

const dati = new Map<string, string>();
let pieno = false;
let scritture = 0;
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => dati.get(k) ?? null,
    setItem: (k: string, v: string) => {
      // "pieno" = la seconda scrittura fallisce, per provare un ripristino a metà
      if (pieno && ++scritture === 2) throw new Error('spazio pieno');
      dati.set(k, v);
    },
    removeItem: (k: string) => dati.delete(k)
  }
});

const { aggiorna, controllaBackup, creaBackup, leggi, ripristinaBackup } = await import('../src/salvataggi');
const { scegliProfilo } = await import('../src/profili');
const { deleteGame, loadGame, migrate, newState, nuovoLivello, saveGame } = await import('../src/three/state');

const partita = (coins: number) => ({ ...newState(), coins });
const progressi = (answered: number) => ({ answered, stats: {}, reviews: [], history: [] });

// ── si parte da zero: i dati dei giochi precedenti (stesso dominio) non vengono letti né toccati
const vecchiaPartita = JSON.stringify(partita(77));
dati.set('isola-partita-v1', vecchiaPartita);
dati.set('miniera-progressi-v1', JSON.stringify(progressi(99)));
for (const id of ['sara', 'flavia'] as const) {
  assert.equal(loadGame(id), null);
  assert.equal(leggi(id).progressi, null);
}
assert.equal(dati.get('isola-partita-v1'), vecchiaPartita);

// ── "Nuova partita" azzera la partita ma lascia le statistiche
scegliProfilo('sara');
saveGame(partita(3));
aggiorna('sara', { progressi: progressi(12) });
deleteGame();
assert.equal(loadGame('sara'), null);
assert.deepEqual(leggi('sara').progressi, progressi(12));

// ── una partita della versione 3 (mondo dell'isola) tiene monete e oggetti e ricomincia le missioni
const v3 = migrate({ v: 3, coins: 50, gems: 2, owned: ['cap'], hat: 'cap', level: 4, pos: [90, 5, 90], mission: 7 } as Parameters<typeof migrate>[0]);
assert.deepEqual(v3, { ...newState(), coins: 50, gems: 2, owned: ['cap'], hat: 'cap' });

// ── dopo il boss: missioni e forzieri da rifare, monete e oggetti restano
const dopoBoss = { ...partita(40), owned: ['cap'], chests: ['piazza'], missioni: { nonna: { fatta: true, presi: [0], giuste: 1 } } };
nuovoLivello(dopoBoss);
assert.deepEqual(dopoBoss, { ...partita(40), owned: ['cap'], level: 2, bossWins: 1 });

// ── profili separati; salvare la partita non tocca i progressi
saveGame(partita(5));
scegliProfilo('flavia');
saveGame(partita(9));
saveGame(partita(6), 'sara'); // ultimo salvataggio di Sara quando è già attiva Flavia
assert.equal(loadGame('sara')?.coins, 6);
assert.equal(loadGame('flavia')?.coins, 9);
assert.deepEqual(leggi('sara').progressi, progressi(12));

// ── salvataggio illeggibile: se ne conserva una copia
const buono = dati.get('sorrento-v1-flavia')!;
dati.set('sorrento-v1-flavia', '{rotto');
assert.equal(loadGame('flavia'), null);
aggiorna('flavia', { progressi: progressi(1) });
assert.equal(dati.get('sorrento-v1-flavia-rovinato'), '{rotto');
dati.set('sorrento-v1-flavia', buono);

// ── backup non validi: rifiutati senza scrivere
const prima = JSON.stringify([...dati]);
for (const x of [null, [], 'ciao', {}, { v: 3, profili: {} }, { v: 3, profili: { sara: 'x' } }, { v: 3, profili: { sara: { partita: 3 } } }, { progress: { answered: 1 } }])
  assert.throws(() => controllaBackup(x, 'sara'), `doveva essere rifiutato: ${JSON.stringify(x)}`);
assert.equal(JSON.stringify([...dati]), prima);

// ── codice di un gioco precedente: va al profilo scelto
const vecchio = controllaBackup({ v: 2, progress: progressi(30), game: null }, 'flavia');
assert.deepEqual(Object.keys(vecchio.profili), ['flavia']);

// ── scrittura fallita a metà: tutto torna com'era
const backup = controllaBackup(JSON.parse(JSON.stringify(creaBackup())), 'sara');
saveGame(partita(100), 'sara');
saveGame(partita(200), 'flavia');
pieno = true;
assert.throws(() => ripristinaBackup(backup));
pieno = false;
assert.equal(loadGame('sara')?.coins, 100);
assert.equal(loadGame('flavia')?.coins, 200);

// ── ripristino completo (per ultimo: poi i salvataggi sono bloccati fino al ricaricamento)
ripristinaBackup(backup);
assert.equal(loadGame('sara')?.coins, 6);
assert.equal(loadGame('flavia')?.coins, 9);
saveGame(partita(999), 'sara');
assert.equal(loadGame('sara')?.coins, 6, 'la partita aperta non deve sovrascrivere il backup importato');

// ── modalità prova: non scrive niente, nemmeno importando un backup
const { attivaModalitaProva } = await import('../src/salvataggi');
attivaModalitaProva();
const primaDellaProva = JSON.stringify([...dati]);
saveGame(partita(12345), 'flavia');
aggiorna('sara', { progressi: progressi(999) });
assert.throws(() => ripristinaBackup(backup));
assert.equal(JSON.stringify([...dati]), primaDellaProva, 'la modalità prova non deve toccare le partite vere');

console.log('✓ Salvataggi: partenza da zero, profili separati e backup a posto.');
