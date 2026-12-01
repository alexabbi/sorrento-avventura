# Sorrento Avventura — piano di sviluppo

Da fare in Claude Code, una fase alla volta. Alla fine di ogni fase: test, build, push, prova sul telefono.

## Fase 1 — Fondamenta: due profili e contenuti separati
- [ ] Rinominare il progetto in "Sorrento Avventura" (titolo, manifest, README, localStorage).
- [ ] Schermata iniziale: scelta del profilo Sara / Flavia (card con il personaggio).
- [ ] Avatar: Sara capelli neri, Flavia capelli biondi (resto da decidere insieme).
- [ ] Salvataggi separati per profilo, con migrazione e backup in area genitori.
- [ ] Cartella `contenuti/` caricata in automatico (`import.meta.glob`), formato descritto in `CLAUDE.md`.
- [ ] Spostare le domande esistenti:
      Sara → generatori di matematica (frazioni, potenze, aree…);
      Flavia → `contenuti/domande/flavia/storia/era-primaria.json` (da `src/content/banca-flavia.json`).
- [ ] Motore: il pool di domande dipende dal profilo attivo (+ `argomenti-attivi.json`).
- [ ] Test: controllano anche tutti i file in `contenuti/`.

## Fase 2 — Sorrento, primo livello
- [ ] Mappa della prima zona: la scuola, piazza Lauro, la pizzeria, strade e vicoli che le collegano.
- [ ] `luoghi.json` e `personaggi.json` letti dal gioco; personaggi posizionati dai dati.
- [ ] Missioni del primo livello (riprese dalle meccaniche dei giochi precedenti).
- [ ] Boss di fine livello.

## Fase 3 — Costruire
- [ ] Materiali (legno, pietra, mattoni) da raccogliere o comprare.
- [ ] Un terreno personale dove piazzare blocchi; modalità costruzione semplice da telefono.
- [ ] Costruzioni salvate nel profilo.

## Fase 4 — Armi e difesa
- [ ] Nemici in certe zone o di notte; vita, cuori, scudo.
- [ ] Negozio di armi: spade, arco, scudi, armature (con le monete delle risposte giuste).
- [ ] Combattimento semplice adatto al touch.

## Fase 5 — Crescita continua
- [ ] Nuove zone di Sorrento come livelli: piazza Tasso, Marina Piccola, Vallone dei Mulini, Marina Grande…
- [ ] Nuovi personaggi su richiesta (amici e familiari).
- [ ] Nuovi argomenti ogni volta che le bambine studiano qualcosa (procedura in `CLAUDE.md`).

## Decisioni prese
- Un solo gioco, due profili; stesso mondo e obiettivi, domande diverse per classe.
- Contenuti aggiornati da Alessandro via chat (testo o foto del libro) → nuovi file JSON → push → deploy.
- I giochi precedenti (Isola dei Numeri, Isola dei Fossili) sono finiti: il loro codice è la base di questo.
