import './style.css';
import { Game } from './three/Game';
import { newState } from './three/state';
import type { GameState } from './three/state';
import { openTitle } from './ui/menus';
import { ask } from './ui/question';
import { allTopics } from './challenges/engine';
import { Rng } from './rng';

let game: Game | null = null;

function play(save: GameState | null) {
  game = new Game(save ?? newState(), showTitle);
  if (location.search.includes('debug')) Object.assign(window, { game, ask, allTopics, Rng });
}

function showTitle() {
  game = null;
  openTitle(play);
}

showTitle();

// niente menu contestuale o zoom col doppio tocco
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
