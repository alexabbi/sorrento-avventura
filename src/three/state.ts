/** Stato della partita, negozio, missioni e salvataggio. */

export interface GameState {
  v: number; // versione del salvataggio
  coins: number;
  gems: number;
  level: number; // giro del gioco: sale dopo ogni boss sconfitto
  mission: number;
  missionCount: number; // contatore per missioni tipo "raccogli 10 monete"
  bridge: number; // 0..2 pezzi costruiti
  gate: number; // 0..3 sigilli aperti
  chests: string[]; // id dei forzieri aperti in questo giro
  crystals: string[]; // id dei cristalli presi in questo giro
  cat: number; // 0 scappato, 1 in braccio, 2 riportato
  flowers: string[]; // fiori raccolti in questo giro
  flowersDone: boolean;
  lamp: boolean; // faro acceso
  raceDone: boolean; // corsa vinta in questo giro
  raceBest: number | null; // miglior tempo in secondi
  // capitolo 2 (Isola dei Venti)
  ch: number; // capitolo in corso: 1 o 2
  m2: number; // missione del capitolo 2
  southBridge: boolean;
  fish: number;
  shells: string[];
  shellsDone: boolean;
  hide: number; // volte che hai trovato Samuel (0..3)
  hideDone: boolean;
  fence: number; // 0..2 metà del recinto
  parcel: number; // 0 da prendere, 1 in mano, 2 consegnato
  ball: number; // 0 sulle rocce, 1 in mano, 2 riportato
  beacon: boolean;
  golemWins: number;
  owned: string[]; // oggetti comprati
  hat: string | null;
  bossWins: number;
  pos: [number, number, number];
}

export const SAVE_VERSION = 3;

export function newState(): GameState {
  return {
    v: SAVE_VERSION, coins: 0, gems: 0, level: 1, mission: 0, missionCount: 0, bridge: 0, gate: 0,
    chests: [], crystals: [], cat: 0, flowers: [], flowersDone: false, lamp: false, raceDone: false, raceBest: null,
    ch: 1, m2: 0, southBridge: false, fish: 0, shells: [], shellsDone: false, hide: 0, hideDone: false,
    fence: 0, parcel: 0, ball: 0, beacon: false, golemWins: 0,
    owned: [], hat: null, bossWins: 0, pos: [0, 1, 6]
  };
}

export const has = (s: GameState, id: string) => s.owned.includes(id);
export const swordPower = (s: GameState) => (has(s, 'spada-diamante') ? 5 : has(s, 'spada-ferro') ? 3 : has(s, 'spada-legno') ? 2 : 1);
export const maxHearts = (s: GameState) => 5 + (has(s, 'armatura') ? 2 : 0) + (has(s, 'scudo') ? 1 : 0);
export const qLevel = (s: GameState) => Math.min(3, s.level);
export const CRYSTALS_NEEDED = 5;
export const FISH_NEEDED = 3;
export const SHELLS_NEEDED = 6;
export const FLOWERS_NEEDED = 7;
/** secondi per la corsa: si accorcia a ogni livello */
export const raceLimit = (s: GameState) => Math.max(55, 80 - (s.level - 1) * 5);

export interface ShopItem {
  id: string;
  nome: string;
  icon: string;
  desc: string;
  coins: number;
  gems?: number;
  kind: 'power' | 'hat';
  requires?: string;
}

export const SHOP: ShopItem[] = [
  { id: 'stivali', nome: 'Stivali veloci', icon: '👟', desc: 'Corri molto più veloce', coins: 30, kind: 'power' },
  { id: 'doppio-salto', nome: 'Doppio salto', icon: '🪽', desc: 'Salta di nuovo a mezz\'aria', coins: 50, kind: 'power' },
  { id: 'spada-legno', nome: 'Spada di legno', icon: '🗡️', desc: 'Colpi da 2 contro il boss', coins: 25, kind: 'power' },
  { id: 'spada-ferro', nome: 'Spada di ferro', icon: '🗡️', desc: 'Colpi da 3 contro il boss', coins: 70, kind: 'power', requires: 'spada-legno' },
  { id: 'spada-diamante', nome: 'Spada di diamante', icon: '⚔️', desc: 'Colpi da 5: la più forte', coins: 120, gems: 3, kind: 'power', requires: 'spada-ferro' },
  { id: 'armatura', nome: 'Armatura', icon: '🛡️', desc: '+2 cuori contro il boss', coins: 60, kind: 'power' },
  { id: 'scudo', nome: 'Scudo', icon: '🔰', desc: '+1 cuore contro il boss', coins: 35, kind: 'power' },
  { id: 'cap', nome: 'Cappellino', icon: '🧢', desc: 'Stile sportivo', coins: 15, kind: 'hat' },
  { id: 'pirata', nome: 'Cappello da pirata', icon: '🏴‍☠️', desc: 'Arrr!', coins: 40, kind: 'hat' },
  { id: 'corona', nome: 'Corona', icon: '👑', desc: 'Da vera regina dell\'isola', coins: 100, gems: 2, kind: 'hat' },
  { id: 'orecchie', nome: 'Orecchie da gatto', icon: '🐱', desc: 'Miao', coins: 45, kind: 'hat' },
  { id: 'fiocco', nome: 'Fiocco di Nonna Filomena', icon: '🎀', desc: 'Regalo per aver ritrovato Briciola', coins: 0, kind: 'hat', requires: 'fiocco' }
];

/** Missioni in sequenza: testo nella barra in alto e bersaglio indicato dalla freccia. */
export interface Mission {
  text: (s: GameState) => string;
  target: string; // id di un punto del mondo (npc, zona…)
}
export const MISSIONS: Mission[] = [
  { text: () => 'Parla con Nonna Filomena al villaggio', target: 'nonna' },
  { text: (s) => `Raccogli 10 monete 🪙 (${Math.min(10, s.missionCount)}/10), poi torna da Nonna Filomena`, target: 'nonna' },
  { text: (s) => `Apri 2 forzieri 📦 (${Math.min(2, s.missionCount)}/2)`, target: 'chest' },
  { text: (s) => (s.cat === 1 ? 'Riporta Briciola 🐱 da Nonna Filomena' : 'Trova Briciola, il gatto di Nonna Filomena 🐱 (è salito in alto!)'), target: 'cat' },
  { text: (s) => `Aiuta Beppe a ricostruire il ponte (${s.bridge}/2)`, target: 'beppe' },
  { text: (s) => (s.flowers.length >= FLOWERS_NEEDED ? 'Porta i fiori a Flavia 🌸' : `Raccogli ${FLOWERS_NEEDED} fiori 🌸 per Flavia nella foresta (${s.flowers.length}/${FLOWERS_NEEDED})`), target: 'flower' },
  { text: (s) => `Trova i cristalli 💠 nella foresta (${s.crystals.length}/${CRYSTALS_NEEDED})`, target: 'crystal' },
  { text: () => 'Sali in cima al faro e accendilo 🔥', target: 'lamp' },
  { text: () => 'Vinci la corsa ad anelli di Papà 🏁', target: 'race' },
  { text: (s) => `Apri i sigilli del portale del castello (${s.gate}/3)`, target: 'gate' },
  { text: (s) => `Sconfiggi il boss nel castello${s.level > 1 ? ` (livello ${s.level})` : ''}!`, target: 'arena' }
];
export const M = { TALK: 0, COINS: 1, CHESTS: 2, CAT: 3, BRIDGE: 4, FLOWERS: 5, CRYSTALS: 6, LAMP: 7, RACE: 8, GATE: 9, BOSS: 10 } as const;

/** salvataggi della prima versione (7 missioni) → nuova numerazione */
function migrate(raw: Partial<GameState>): GameState {
  const s = { ...newState(), ...raw } as GameState;
  if (!raw.v) {
    const map = [M.TALK, M.COINS, M.CHESTS, M.BRIDGE, M.CRYSTALS, M.GATE, M.BOSS];
    s.mission = map[raw.mission ?? 0] ?? 0;
    // le missioni nuove rimaste "indietro" le ritroverà nel giro successivo
    s.v = SAVE_VERSION;
  }
  return s;
}

/** Capitolo 2: l'Isola dei Venti */
export const MISSIONS2: Mission[] = [
  { text: () => 'Parla con la Mamma al villaggio 👩', target: 'mamma' },
  { text: (s) => `Aiuta Zio Emanuele: pesca ${FISH_NEEDED} pesci dal molo 🎣 (${s.fish}/${FISH_NEEDED})`, target: 'fishSpot' },
  { text: (s) => (s.shells.length >= SHELLS_NEEDED ? 'Porta le conchiglie a Neva 🐚' : `Raccogli ${SHELLS_NEEDED} conchiglie 🐚 sulla spiaggia per Neva (${s.shells.length}/${SHELLS_NEEDED})`), target: 'shell' },
  { text: (s) => (s.hide === 0 ? 'Gioca a nascondino con Samuel 🙈' : `Trova Samuel! (${s.hide}/3)`), target: 'samuel' },
  { text: (s) => `Costruisci il recinto con Zio Savio (${s.fence}/2) 🪵`, target: 'savio' },
  { text: (s) => (s.parcel === 1 ? 'Porta il pacco a Michela 📦' : 'Zio Paolo ha un pacco da consegnare 📦'), target: 'parcel' },
  { text: (s) => (s.ball === 1 ? 'Riporta il pallone a Danilo e Simone ⚽' : 'Il pallone di Danilo e Simone è finito sulle rocce ⚽'), target: 'ball' },
  { text: () => 'Sali sulla Torre del Vento da Giorgia Missuri 🌬️', target: 'giorgia' },
  { text: (s) => `Antonino ti porta dal Golem di Pietra!${s.golemWins ? ` (livello ${s.level})` : ''}`, target: 'antonino' }
];
export const M2 = { MAMMA: 0, FISH: 1, SHELLS: 2, HIDE: 3, FENCE: 4, PARCEL: 5, BALL: 6, TOWER: 7, BOSS: 8 } as const;

const KEY = 'isola-partita-v1';
export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
export function saveGame(s: GameState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignora */
  }
}
export function deleteGame() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignora */
  }
}
