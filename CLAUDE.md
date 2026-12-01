# Sorrento Avventura — istruzioni per Claude

Gioco 3D per telefono per le due figlie di Alessandro, **Sara** e **Flavia**. Si gioca a Sorrento
(stilizzata, a blocchi): si esplora la città, si aiutano i personaggi, si costruisce, ci si difende
dai nemici. Ogni missione si chiude con una **domanda sugli argomenti che la bambina sta studiando a scuola**.

Il gioco cresce nel tempo: Alessandro manda (in chat o qui) argomenti nuovi, foto di pagine di libro,
luoghi di Sorrento e personaggi da aggiungere. Il codice deve rendere questi aggiornamenti **solo
aggiunte di file di contenuto**, senza toccare il motore.

Lingua: tutto in italiano (testi del gioco, commenti, commit, README).

## Le due giocatrici

| Profilo | Aspetto | Classe (a.s. 2026/27) | Domande |
|---|---|---|---|
| Sara | capelli neri | seconda media | `contenuti/domande/sara/` + generatori di matematica |
| Flavia | capelli biondi | terza elementare | `contenuti/domande/flavia/` |

- All'avvio si sceglie chi gioca. **Stesso mondo, stesse missioni, stessi obiettivi**: cambia solo il
  pool di domande (e il nome/aspetto della protagonista).
- **Salvataggi separati per profilo** (livello, monete, inventario, armi, costruzioni, missioni,
  statistiche delle domande e ripassi). Chiave localStorage per profilo, es. `sorrento-v1-sara`.
- Il dettaglio dei personaggi (vestiti, accessori) si decide con Alessandro durante lo sviluppo.

## Struttura dei contenuti (obiettivo della fase 1)

```
contenuti/
  domande/
    sara/<materia>/<argomento>.json      es. sara/storia/rinascimento.json
    flavia/<materia>/<argomento>.json    es. flavia/storia/era-primaria.json
  luoghi.json        zone di Sorrento: id, nome, livello di sblocco, posizione, elementi
  personaggi.json    id, nome, aspetto, luogo, missione, tag delle domande
  argomenti-attivi.json   per profilo: argomenti da far uscire più spesso (es. verifica in arrivo)
```

I file in `contenuti/` vanno caricati automaticamente (es. `import.meta.glob`): aggiungere un file
basta, non serve registrarlo nel codice.

### Formato di un file di domande
```json
{
  "materia": "storia",
  "argomento": "Il Rinascimento",
  "fonte": "libro di storia, pag. 40-43",
  "aggiunto": "2026-12-01",
  "domande": [
    {
      "domanda": "In quale città nacque il Rinascimento?",
      "risposte": ["Firenze", "Napoli", "Venezia", "Milano"],
      "spiegazione": "Il Rinascimento nacque a <b>Firenze</b> nel Quattrocento."
    },
    {
      "domanda": "In che secolo iniziò?",
      "risposte": ["1400", "1200", "1600", "1800"],
      "unita": "",
      "spiegazione": "..."
    }
  ]
}
```
- La **prima risposta è quella giusta**; il gioco mescola le opzioni.
- `unita` presente = risposta numerica che si può anche scrivere col tastierino.
- Vero/falso: `"risposte": ["Vero", "Falso"]` (o viceversa), 2 opzioni ammesse.
- `spiegazione` facoltativa ma consigliata: è quella che insegna dopo l'errore.

## Come aggiungere un argomento nuovo (procedura fissa)

Quando Alessandro manda un argomento o foto di pagine:
1. Leggi tutto il materiale. **Le domande devono basarsi solo su quello che c'è nelle pagine**
   (niente nozioni esterne che la bambina non ha studiato), con il lessico del libro.
2. Livello adatto alla classe: per Flavia frasi brevi e semplici; per Sara si può chiedere di più.
3. Circa 25-50 domande per argomento, varie: definizioni, cause/effetti, date, ordine cronologico,
   vero/falso, "quale NON…". Distrattori plausibili, una sola risposta giusta senza ambiguità.
   Se nelle pagine ci sono esercizi già risolti, controlla che le domande siano coerenti con le soluzioni.
4. Crea il file in `contenuti/domande/<profilo>/<materia>/<argomento>.json`.
5. Luoghi e personaggi nuovi richiesti: aggiungili in `luoghi.json` / `personaggi.json` con una
   missione che si chiude con una domanda.
6. `npm test` e `npm run build` devono passare.
7. Commit in italiano, push su `main`: la action pubblica da sola su GitHub Pages.
8. Rispondi ad Alessandro con un riepilogo breve: quante domande, quali sotto-argomenti, cosa è
   cambiato nel mondo. Le bambine vedono le novità chiudendo e riaprendo il gioco.

## Mondo: Sorrento

Stilizzata a blocchi, riconoscibile da pochi elementi. Ogni zona è un livello che si sblocca.
Zone iniziali: **la scuola**, **piazza Lauro**, **la pizzeria**. Poi, man mano: piazza Tasso, il porto
(Marina Piccola), il Vallone dei Mulini, via San Cesareo, Marina Grande… (decise con Alessandro).

## Meccaniche

Riprese dai giochi precedenti (L'Isola dei Numeri, L'Isola dei Fossili), più costruzione e armi:
- esplorazione 3D, joystick a sinistra, visuale a destra, salto; tasto azione contestuale
- monete e cristalli; risposte giuste = monete; negozio
- missioni dei personaggi, forzieri, boss di zona: risposta giusta = colpo, errore = un cuore
- **costruire**: materiali raccolti → blocchi piazzati nel proprio terreno/casa; costruzioni salvate
- **armi e difesa**: nemici in certe zone o di notte; spade, archi, scudi comprati con le monete
- livelli: a ogni giro le sfide si fanno un po' più difficili
- ripetizione dilazionata: le domande sbagliate tornano dopo qualche domanda (`RIPASSO_DOPO`)
- area genitori: statistiche per argomento, esportazione/importazione dei progressi

## Tecnica

- PWA statica: Vite + TypeScript + Three.js, nessun server, nessun costo.
- Deve girare fluida su telefoni Android di fascia media: geometrie semplici, poche luci, niente
  texture pesanti.
- `npm test` genera e controlla migliaia di domande (generatori di matematica + tutti i file JSON):
  una sola risposta giusta, opzioni diverse, niente `undefined`/`NaN`.
- Deploy: `.github/workflows/deploy.yml` su GitHub Pages a ogni push su `main`.
- Aggiornamenti: `registerType: 'autoUpdate'`; il gioco installato riceve le novità al riavvio.
  Non cambiare le impostazioni del manifest (orientamento, icone) senza motivo: Android le aggiorna lentamente.
- I salvataggi non vanno mai persi con un aggiornamento: se cambia la struttura dei dati, scrivi una migrazione.

## Stato attuale

Il codice è ancora quello dell'**Isola dei Numeri** (gioco di Sara), usato come base: motore delle
domande (`src/challenges/`), personaggi a blocchi, controlli, salvataggi, PWA. Le domande di Flavia
sull'era primaria sono in `src/content/banca-flavia.json`. Il piano di sviluppo è in `docs/PIANO.md`.
