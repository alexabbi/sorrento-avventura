# Sorrento Avventura — istruzioni per Claude

Gioco 3D per telefono per le due figlie di Alessandro, **Sara** e **Flavia**. Si gioca a Sorrento
(stilizzata, a blocchi): si esplora la città, si aiutano i personaggi, si costruisce, ci si difende
dai nemici. Ogni missione si chiude con una **domanda sugli argomenti che la bambina sta studiando a scuola**.

Il gioco cresce nel tempo: Alessandro manda (in chat o qui) argomenti nuovi, foto di pagine di libro,
luoghi di Sorrento e personaggi da aggiungere. Il codice deve rendere questi aggiornamenti **solo
aggiunte di file di contenuto**, senza toccare il motore.

Lingua: tutto in italiano (testi del gioco, commenti, commit, README).

## Le due giocatrici

| Profilo | Aspetto | Domande |
|---|---|---|
| Sara | capelli neri | `contenuti/domande/sara/` + generatori di matematica |
| Flavia | capelli biondi | `contenuti/domande/flavia/` |

Il repository è **pubblico**: niente cognomi, classe, scuola, indirizzi o altri dati personali nei file, nei contenuti
(anche in `fonte`) e nei messaggi di commit. Ciò che serve sapere resta in `CLAUDE.local.md`, escluso da Git: se manca
(es. su un altro computer), chiedere ad Alessandro la classe prima di scrivere le domande.

- All'avvio si sceglie chi gioca. **Stesso mondo, stesse missioni, stessi obiettivi**: cambia solo il
  pool di domande (e il nome/aspetto della protagonista).
- **Salvataggi separati per profilo** (livello, monete, inventario, armi, costruzioni, missioni,
  statistiche delle domande e ripassi). Chiave localStorage per profilo, es. `sorrento-v1-sara`.
- Il dettaglio dei personaggi (vestiti, accessori) si decide con Alessandro durante lo sviluppo.

## Struttura dei contenuti

```
contenuti/
  domande/
    sara/<materia>/<argomento>.json      es. sara/storia/rinascimento.json
    flavia/<materia>/<argomento>.json    es. flavia/storia/era-primaria.json
  luoghi.json        zone di Sorrento: id, nome, livello di sblocco, posizione, elementi
  nemici.json        tipi di nemici: vita, danno, velocità, vista, premio, quando (sempre/notte)
  personaggi.json    id, nome, aspetto, luogo, missione, tag delle domande
  argomenti-attivi.json   per profilo: argomenti da far uscire più spesso (es. verifica in arrivo)
```

I file in `contenuti/domande/` sono caricati automaticamente (`import.meta.glob` in
`src/contenuti/index.ts`): aggiungere un file basta, non serve registrarlo nel codice.
Formato e controlli sono in `src/contenuti/formato.ts`, usato sia dal gioco sia da `npm test`.

`argomenti-attivi.json`: per ogni profilo un elenco di id, es. `{ "sara": ["storia/rinascimento"], "flavia": [] }`.
L'id è `<materia>/<argomento>` (il percorso del file, vale per tutte le sue sezioni) oppure l'id di un
generatore di matematica (es. `fr-minimi`). Escono più spesso (`PESO_ARGOMENTI_ATTIVI`), gli altri restano.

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
- `unita` presente = risposta numerica (intero, senza punti, max 7 cifre) che si può anche scrivere col tastierino.
- Le risposte sono sempre 4, tranne nel vero/falso.
- Vero/falso: `"risposte": ["Vero", "Falso"]` (o viceversa), 2 opzioni ammesse.
- `sezione` facoltativa: sotto-argomento della domanda (es. `"sezione": "I pesci"`). Ogni sezione ha
  statistiche e ripasso suoi. Non rinominare file e sezioni già usati: le loro statistiche ripartirebbero da zero.
- Le domande dei file non hanno tag: possono uscire in qualsiasi momento del gioco.
- Se si corregge il testo o le risposte di una domanda, il ripasso di quella domanda in sospeso ne propone un'altra della stessa sezione.
- `spiegazione` facoltativa ma consigliata: è quella che insegna dopo l'errore.

### Luoghi e personaggi
Tipi e controlli sono in `src/contenuti/mondo.ts`, le regole delle missioni in `src/missioni.ts`.
Assi: `x` verso est, `z` verso **sud**, `y` in alto. Le posizioni sono **relative al centro del luogo**.

**`luoghi.json`** — ogni luogo ha `id`, `nome`, `livello` (esiste da quel livello in poi), `pos` (centro),
`area` (per il nome in alto a destra) ed `elementi`. `confini` è un elenco di rettangoli `[x0, x1, z0, z1]`
la cui unione forma la mappa: per allargarla se ne aggiunge uno che tocca gli altri.
- Elementi: `pavimento`, `strisce`, `edificio` (con `insegna` e `tenda` facoltative), `blocco`, `ringhiera`, `cancello`,
  `arco`, `albero`, `limone`, `panchina`, `fontana`, `lampione`, `fioriera`, `tavolo`, `scooter`, `chiosco`, `canestro`,
  `cartello`, `forziere`, `monete`, `materiale` (mucchio di `legno`, `pietra` o `mattoni`),
  `nemico` (`nemico` = id in `nemici.json`, `raggio` della sua zona).
- `"sicuro": true` su un luogo: lì i nemici non attaccano mai. Piazza, scuola e terreno devono restare sicuri. Colori sempre `#rrggbb`; `lato` (n, s, e, o) = verso dove guarda.
- Per i percorsi a salti: blocchi attaccati, al massimo 1,3 più alti del precedente.
- Muri da non scavalcare nemmeno col doppio salto: `"invalicabile": true`.
- Altri elementi: `scala` (`gradini`, scende verso `lato`), `transenna`, `statua`, `barca`.
  `"fino": N` = l'elemento c'è solo fino al livello N (es. la transenna davanti a una zona ancora chiusa).
- `quota`: altezza del suolo del luogo (Marina Piccola è a -13); tutte le `y` del luogo partono da lì.
- `suolo`: pezzi di mappa aggiunti quando il luogo si sblocca (rettangoli relativi al centro). Devono toccare la mappa
  esistente; tra altezze diverse serve una `scala`. I gradini sono alti 0,5 e lunghi 0,8.
- `boss`: **uno per ogni livello**, nel luogo che si sblocca a quel livello. I `cancello` si chiudono solo se sono nel luogo
  del boss del livello, e si aprono a missioni finite. Un nuovo `aspetto` richiede codice: `MODELLI_BOSS` (world.ts) e `RITRATTI` (menus.ts).

- `terreno`: il quadrato dove si costruisce. Ce n'è uno solo. **Non spostarlo e non rimpicciolirlo** dopo la pubblicazione:
  le costruzioni salvate usano le sue celle. Dentro non vanno messi elementi solidi.

**`personaggi.json`** — `id`, `nome`, `icona`, `luogo`, `x`, `z`, `gira` (gradi: 0 = sud, 90 = est), `aspetto`
(colori, oppure `"sorella"`), `frase`, e se serve `ruolo: "negozio"` o una `missione`:
- `ordine` decide la sequenza (unico; usare le decine lascia spazio per inserirne altre).
- `tipo`: `parla`, `raccogli` (`oggetto` + `punti`), `porta` (`oggetto` + `destinatario`),
  `nascondino` (`punti`), `corsa` (`punti` = anelli, `secondi`). L'`oggetto` è un'emoji: non serve un modello 3D.
- Testi: `richiesta`, `obiettivo`, `ritorno` (prima della domanda), `successo`, e se serve `dopo`.
  Segnaposto: `{nome}`, `{sorella}`, `{n}`, `{tot}`, `{secondi}`. Devono andare bene per qualsiasi materia.
- `tag`: servono solo a scegliere gli argomenti di matematica. `domande`: risposte giuste richieste (1 se manca).
- `premio`: `monete`, `cristalli`, `oggetto` (id del negozio).
- Non cambiare l'`id` di personaggi e forzieri già pubblicati: i salvataggi li usano.

`npm test` esplora la mappa con le misure vere del personaggio (`src/fisica.ts`) e segnala personaggi, oggetti,
anelli, forzieri e monete irraggiungibili. Dopo una modifica alla mappa va comunque guardata nel gioco.

### Livelli e zone nuove
- Al livello N si fanno solo le missioni di chi abita nei luoghi con `"livello": N`, poi il boss. Le zone precedenti restano
  aperte. Dopo l'ultimo si ricomincia dal primo capitolo con sfide più difficili (`capitolo()` in `mondo.ts`).
- Per una zona nuova servono: il luogo (con `suolo` e `boss`), almeno una missione e il `livello` successivo all'ultimo.
  Nelle missioni si possono usare anche le zone già aperte.
- Attenzione: aggiungere un livello cambia quale capitolo tocca a chi ha già superato l'ultimo.
- `npm test` controlla tutti i livelli e che **da ogni punto raggiungibile si possa tornare alla partenza**.
- Nuovi personaggi reali (amici, familiari) solo se li indica Alessandro; altrimenti abitanti di fantasia.

### Prestazioni
- Tenere sotto le 250 chiamate grafiche circa per fotogramma (`game.renderer.info.render.calls` con `?debug`).
- `fondi()` (`src/three/fondi.ts`) unisce i pezzi fermi di un modello: usarla per ogni modello nuovo, e animare i gruppi,
  non i singoli pezzi. Monete e blocchi fissi sono `InstancedMesh`; ciò che è lontano viene nascosto (`world.vista`).

### Costruzione
- Regole in `src/costruzione.ts` (materiali, prezzi, kit, limite di blocchi, cella toccata), verificate da `npm test`.
  Vista e comandi in `src/three/cantiere.ts`, texture e icone disegnate in `src/three/materiali.ts` (niente emoji).
- Un materiale nuovo si aggiunge in `MATERIALI`, `ediliziaVuota`, `KIT`, `DISEGNI` e nel conteggio di `ridisegna()`;
  l'`id` di quelli esistenti non va cambiato, perché è nei salvataggi. Non cambiare `LATO` e non abbassare `MAX_BLOCCHI`.
- Togliere un blocco restituisce il materiale. Mentre si costruisce il personaggio aspetta all'`ingresso`, per non restare murato.
- Costruzioni e materiali sono nel profilo e restano dopo il boss; "Nuova partita" li azzera.

### Nemici, armi e notte
- Regole in `src/combattimento.ts` (movimento, schivata, armi, cuori, scudo, durata di giorno e notte), verificate da
  `npm test`. Modelli 3D, frecce e nuvolette in `src/three/nemici.ts`: un nuovo `aspetto` va aggiunto in `MODELLI`.
- Tono **buffo e senza violenza**: i nemici spariscono in una nuvoletta, niente sangue o armi realistiche.
- Deve restare facile anche per Flavia (i test lo controllano): nemici più lenti di chi gioca, preavviso prima del
  colpo, niente colpi attraverso i muri, ognuno resta vicino alla sua zona.
- **Perdere non toglie mai niente**: una risposta giusta fa rialzare sul posto, altrimenti si riparte dalla piazza.
- Durante la corsa i nemici non attaccano; dialoghi, domande e costruzione fermano nemici e orologio.
- Le monete dei nemici sono poche apposta: conviene di più rispondere alle domande.
- Cuori e ora del giorno non si salvano: ogni partita comincia di giorno coi cuori pieni.

## Come aggiungere un argomento nuovo (procedura fissa)

Quando Alessandro manda un argomento o foto di pagine:
1. Leggi tutto il materiale. **Le domande devono basarsi solo su quello che c'è nelle pagine**
   (niente nozioni esterne che la bambina non ha studiato), con il lessico del libro.
2. Livello adatto alla classe (scritta in `CLAUDE.local.md`): per Flavia frasi brevi e semplici; per Sara si può chiedere di più.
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
  Lettura e scrittura passano solo da `src/salvataggi.ts` (chiavi `sorrento-v1-<profilo>`); `npm test` ne controlla
  la separazione tra profili e i backup. Si parte da zero: i dati dei giochi precedenti (stesso dominio su
  GitHub Pages) non si importano e non si toccano.

## Stato attuale

Fasi 1-4 sviluppate; fase 5 avviata e sempre aperta. Fase 1: profili (`src/profili.ts`), salvataggi separati, contenuti in `contenuti/`.
Fase 2: il mondo è Sorrento, costruito dai dati (10 luoghi, 24 personaggi, 22 missioni). Boss: il sindaco (livello 1),
il Grande Timbro (livello 2, piazza Tasso), Polpone (livello 3, Marina Piccola) e Limoncione (livello 4, Vallone dei Mulini,
in basso a ovest di piazza Tasso, con la scala).
Il sindaco è un personaggio comico di fantasia: niente nome, somiglianze o riferimenti a persone reali.
Salendo di livello le domande di matematica diventano più difficili (fino al livello 3).
I blocchi fissi sono una sola `InstancedMesh`, per i telefoni. La mappa è di fantasia: va rivista con Alessandro.
Fase 3: terreno personale in fondo a corso Italia, materiali da raccogliere o comprare (salvataggio versione 5).
Fase 4: Scartoffie, Timbroni e (di notte) Ombrette; spade, arco, scudi e armature; ciclo di giorno e notte.
Con `?prova` nell'indirizzo (solo server locale) si provano subito costruzione e combattimento, senza salvare niente (`src/prova.ts`).
Con `?debug` nell'indirizzo, `game` è disponibile nella console. I vestiti delle due protagoniste e le icone
dell'app sono provvisori. Il piano di sviluppo è in `docs/PIANO.md`.
