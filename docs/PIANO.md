# Sorrento Avventura — piano di sviluppo

Da fare in Claude Code, una fase alla volta. Alla fine di ogni fase: test, build, push, prova sul telefono.

## Fase 1 — Fondamenta: due profili e contenuti separati
- [x] Rinominare il progetto in "Sorrento Avventura" (titolo, manifest, README, localStorage).
- [x] Schermata iniziale: scelta del profilo Sara / Flavia (card con il personaggio).
- [x] Avatar: Sara capelli neri, Flavia capelli biondi (vestiti provvisori: resto da decidere insieme).
- [x] Salvataggi separati per profilo, con backup in area genitori (si parte da zero).
- [x] Cartella `contenuti/` caricata in automatico (`import.meta.glob`), formato descritto in `CLAUDE.md`.
- [x] Spostare le domande esistenti:
      Sara → generatori di matematica (frazioni, potenze, aree…);
      Flavia → `contenuti/domande/flavia/storia/era-primaria.json` (da `src/content/banca-flavia.json`).
- [x] Motore: il pool di domande dipende dal profilo attivo (+ `argomenti-attivi.json`).
- [x] Test: controllano anche tutti i file in `contenuti/`.
- [ ] Pubblicazione (push) e prova sul telefono.
- [ ] Icone dell'app: sono ancora quelle del gioco precedente (da decidere insieme).

## Fase 2 — Sorrento, primo livello
- [x] Mappa della prima zona: la scuola, piazza Lauro, la pizzeria, strade e vicoli che le collegano.
- [x] `luoghi.json` e `personaggi.json` letti dal gioco; personaggi posizionati dai dati.
- [x] Missioni del primo livello (riprese dalle meccaniche dei giochi precedenti).
- [x] Boss di fine livello: il sindaco (personaggio comico di fantasia), nella limonaia (zona aggiunta, come il corso e il belvedere).
- [ ] Pubblicazione (push) e prova di fluidità sul telefono.
- [ ] Rivedere con Alessandro luoghi, personaggi e dialoghi (la mappa è di fantasia, da avvicinare a quella vera con foto o indicazioni).

## Fase 3 — Costruire
- [x] Materiali (legno, pietra, mattoni) da raccogliere o comprare.
- [x] Un terreno personale dove piazzare blocchi; modalità costruzione semplice da telefono.
- [x] Costruzioni salvate nel profilo.
- [ ] Pubblicazione (push) e prova sul telefono: tocchi, due dita e fluidità con tanti blocchi.

## Fase 4 — Armi e difesa
- [x] Nemici in certe zone o di notte; vita, cuori, scudo.
- [x] Negozio di armi: spade, arco, scudi, armature (con le monete delle risposte giuste).
- [x] Combattimento semplice adatto al touch.
- [ ] Pubblicazione (push) e prova sul telefono: pulsanti, difficoltà per Flavia, visibilità di notte.

## Fase 5 — Crescita continua
- [x] Motore pronto a crescere: ogni livello ha zone, missioni e boss suoi; terreno ad altezze diverse.
- [x] Livello 2: piazza Tasso (4 missioni, boss il Grande Timbro).
- [x] Livello 3: Marina Piccola, in basso, con la scalinata (4 missioni, boss Polpone).
- [x] Livello 4: Vallone dei Mulini, in basso a ovest di piazza Tasso (4 missioni con abitanti di fantasia, boss Limoncione).
- [ ] Prossime zone: Marina Grande, via San Cesareo…
- [x] Personaggi delle zone nuove scelti da Alessandro: Samuel, Simone, Serena e Zia Anna.
- [ ] Altri personaggi su richiesta (amici e familiari).
- [ ] Nuovi argomenti ogni volta che le bambine studiano qualcosa (procedura in `CLAUDE.md`).
- [ ] Pubblicazione (push) e prova sul telefono: fluidità nelle zone nuove e scalinata.

## Decisioni prese
- Si parte da zero: i progressi dei giochi precedenti non vengono importati.
- Un solo gioco, due profili; stesso mondo e obiettivi, domande diverse per classe.
- Contenuti aggiornati da Alessandro via chat (testo o foto del libro) → nuovi file JSON → push → deploy.
- I giochi precedenti (Isola dei Numeri, Isola dei Fossili) sono finiti: il loro codice è la base di questo.
