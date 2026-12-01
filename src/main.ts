import './style.css';
import { Game } from './three/Game';
import { newState } from './three/state';
import type { GameState } from './three/state';
import { openProfili, openTitle } from './ui/menus';
import { ask } from './ui/question';
import { attivaProfilo, nextChallenge } from './challenges/engine';
import { argomentiDi } from './contenuti';
import { Rng } from './rng';

let game: Game | null = null;

function play(save: GameState | null) {
  game = new Game(save ?? newState(), showTitle, play);
  if (location.search.includes('debug')) Object.assign(window, { game, ask, argomentiDi, nextChallenge, Rng });
}

function showTitle() {
  game = null;
  openTitle(play, showProfili);
}

function showProfili() {
  openProfili((id) => {
    attivaProfilo(id);
    showTitle();
  });
}

// solo col server locale: nel gioco pubblicato questo pezzo non c'è
if (import.meta.env.DEV && new URLSearchParams(location.search).has('prova')) {
  void import('./prova').then(({ openProve }) => {
    const apri = () =>
      openProve((s, ora, yaw) => {
        game = new Game(s, apri, play);
        game.preparaProva(ora, yaw);
        Object.assign(window, { game });
      });
    apri();
  });
} else showProfili();

// niente menu contestuale o zoom col doppio tocco
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
