# 🍋 Sorrento Avventura

## 🎮 [**GIOCA ORA**](https://alexabbi.github.io/sorrento-avventura/)

**https://alexabbi.github.io/sorrento-avventura/**

Un'avventura 3D per telefono: si esplora Sorrento, si aiutano i personaggi, si costruisce, ci si difende
dai nemici buffi e si sfidano i boss, rispondendo a domande sugli argomenti di scuola.
All'avvio si sceglie chi gioca: ogni profilo ha le sue domande e i suoi progressi.

## 📱 Come aggiungerlo alla schermata Home

**iPhone e iPad (Safari)**
1. Apri il link qui sopra con **Safari**.
2. Tocca **Condividi** (il quadrato con la freccia verso l'alto).
3. Scegli **Aggiungi alla schermata Home** e conferma.

**Android (Chrome)**
1. Apri il link qui sopra con **Chrome**.
2. Tocca il menu **⋮**.
3. Scegli **Installa app** o **Aggiungi a schermata Home** e conferma.

Poi apri il gioco **sempre dalla stessa icona**: i progressi si salvano sul dispositivo e quelli del browser
possono essere separati. Per le novità basta chiudere e riaprire il gioco (a volte serve farlo due volte).

## 🕹️ Comandi

| Azione | Telefono | Computer |
|---|---|---|
| Camminare | Pollice sulla sinistra dello schermo | W A S D o frecce |
| Girare la vista | Trascinare sulla destra | Trascinare col mouse sulla destra |
| Saltare | Pulsante ⤒ | Spazio |
| Parlare, aprire, costruire | Pulsante giallo | E |
| Spada e arco | ⚔️ e 🏹, vicino ai nemici | F e R |

## 💾 Progressi

I progressi restano **solo sul dispositivo**. Per conservarli o portarli su un altro: **Area genitori → Esporta codice**,
poi **Importa codice** sull'altro dispositivo. L'importazione sostituisce i dati dei profili presenti nel codice.
Cancellare i dati del browser può cancellare anche i progressi: conviene esportare il codice ogni tanto.

---

## 🛠️ Per chi sviluppa

- Istruzioni e formato dei contenuti: [`CLAUDE.md`](CLAUDE.md)
- Piano di sviluppo: [`docs/PIANO.md`](docs/PIANO.md)

Vite + TypeScript + Three.js, PWA statica. A ogni push su `main` la action `.github/workflows/deploy.yml`
controlla e pubblica il gioco su GitHub Pages.

```bash
npm install
npm run dev
npm test
npm run build
```
