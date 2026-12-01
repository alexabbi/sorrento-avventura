# 🍋 Sorrento Avventura

Gioco 3D per telefono per Sara e Flavia: si esplora Sorrento, si aiutano i personaggi, si costruisce
e ci si difende, rispondendo a domande sugli argomenti studiati a scuola. Ogni bambina ha il suo
profilo, con le domande della sua classe.

- Istruzioni per lo sviluppo e per aggiungere argomenti: [`CLAUDE.md`](CLAUDE.md)
- Piano di sviluppo: [`docs/PIANO.md`](docs/PIANO.md)

Base di partenza: il motore dell'Isola dei Numeri (Vite + TypeScript + Three.js, PWA statica).

```bash
npm install
npm run dev
npm test
npm run build
```
A ogni push su `main` la action `.github/workflows/deploy.yml` pubblica su GitHub Pages.
