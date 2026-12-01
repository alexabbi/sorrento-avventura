import { attivaProfilo } from './challenges/engine';
import { DURATE } from './combattimento';
import { luogoDelTerreno, posizione } from './contenuti/mondo';
import type { Punto } from './contenuti/mondo';
import { PROFILI } from './profili';
import type { ProfiloId } from './profili';
import { attivaModalitaProva } from './salvataggi';
import { newState } from './three/state';
import type { GameState } from './three/state';
import { button, el, overlay } from './ui/dom';

/**
 * Modalità prova (solo col server locale, aggiungendo ?prova all'indirizzo): porta subito a costruire
 * o a combattere, con tutto l'occorrente. Non salva niente, quindi le partite vere non cambiano.
 */
interface Prova { nome: string; descrizione: string; dove: Punto; ora: number; yaw: number }

const t = luogoDelTerreno();
const PROVE: Prova[] = [
  { nome: '🧱 Costruire', descrizione: 'Sul terreno, con 200 pezzi per ogni materiale', dove: { luogo: t.id, ...t.terreno.ingresso }, ora: 0, yaw: -Math.PI / 2 },
  { nome: '⚔️ Combattere', descrizione: 'Di giorno al belvedere, contro le Scartoffie', dove: { luogo: 'belvedere', x: -8, z: 1 }, ora: 0, yaw: Math.PI / 2 },
  { nome: '🌙 Combattere di notte', descrizione: 'Su corso Italia, contro le Ombrette', dove: { luogo: 'corso-italia', x: 14, z: 0 }, ora: DURATE.giorno + DURATE.tramonto, yaw: -Math.PI / 2 }
];

export function openProve(onVia: (s: GameState, ora: number, yaw: number) => void, scelta: ProfiloId = 'flavia') {
  attivaModalitaProva();
  attivaProfilo(scelta);
  const { panel, close } = overlay();
  panel.classList.add('title');
  panel.innerHTML = '<h1>🧪 Prova</h1><div class="sub">Non salva niente: le partite vere non cambiano</div>';
  const tabs = el('div', 'tabs');
  for (const p of PROFILI)
    tabs.appendChild(
      button(p.nome, p.id === scelta ? '' : 'alt', () => {
        close();
        openProve(onVia, p.id);
      })
    );
  panel.appendChild(tabs);
  for (const p of PROVE) {
    panel.appendChild(
      button(`${p.nome}<br><small>${p.descrizione}</small>`, 'alt', () => {
        close();
        const [x, y, z] = posizione(p.dove);
        onVia(
          {
            ...newState(), coins: 300, gems: 5, kit: true, pos: [x, y + 0.05, z],
            materiali: { legno: 200, pietra: 200, mattoni: 200 }, owned: ['spada-legno', 'scudo', 'arco']
          },
          p.ora,
          p.yaw
        );
      })
    );
  }
}
