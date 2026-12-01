/** Stato della partita, negozio e salvataggio. Le regole delle missioni sono in src/missioni.ts. */
import { ediliziaVuota, pulisciEdilizia } from '../costruzione';
import type { Edilizia } from '../costruzione';
import type { Partita } from '../missioni';
import { profilo } from '../profili';
import type { ProfiloId } from '../profili';
import { aggiorna, leggi } from '../salvataggi';

export interface GameState extends Partita, Edilizia {
  v: number; // versione del salvataggio
  coins: number;
  gems: number;
  // level e missioni vengono da Partita: il livello sale dopo ogni boss sconfitto
  chests: string[]; // id dei forzieri aperti in questo livello
  record: Record<string, number>; // miglior tempo di ogni corsa, in secondi
  owned: string[]; // oggetti comprati
  hat: string | null;
  bossWins: number;
  spiegatiNemici: boolean; // ha già visto la spiegazione sui nemici
  pos: [number, number, number] | null; // null = punto di partenza
}

export const SAVE_VERSION = 5;

export function newState(): GameState {
  return {
    v: SAVE_VERSION, coins: 0, gems: 0, level: 1, missioni: {}, chests: [], record: {},
    owned: [], hat: null, bossWins: 0, spiegatiNemici: false, pos: null, ...ediliziaVuota()
  };
}

/** Dopo il boss: livello successivo, con missioni e forzieri di nuovo da fare. Monete, oggetti, materiali e costruzioni restano. */
export function nuovoLivello(s: GameState) {
  s.level++;
  s.bossWins++;
  s.missioni = {};
  s.chests = [];
  s.pos = null;
}

export const has = (s: GameState, id: string) => s.owned.includes(id);
export const swordPower = (s: GameState) => (has(s, 'spada-diamante') ? 5 : has(s, 'spada-ferro') ? 3 : has(s, 'spada-legno') ? 2 : 1);
export const maxHearts = (s: GameState) =>
  5 + (has(s, 'armatura') ? 2 : 0) + (has(s, 'armatura-ferro') ? 2 : 0) + (has(s, 'scudo') ? 1 : 0) + (has(s, 'scudo-ferro') ? 1 : 0);
/** ogni quanti secondi lo scudo para un colpo dei nemici; null = niente scudo */
export const ricaricaScudo = (s: GameState) => (has(s, 'scudo-ferro') ? 5 : has(s, 'scudo') ? 10 : null);
export const qLevel = (s: GameState) => Math.min(3, s.level);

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
  { id: 'spada-legno', nome: 'Spada di legno', icon: '🗡️', desc: 'Colpi da 2', coins: 25, kind: 'power' },
  { id: 'spada-ferro', nome: 'Spada di ferro', icon: '🗡️', desc: 'Colpi da 3', coins: 70, kind: 'power', requires: 'spada-legno' },
  { id: 'spada-diamante', nome: 'Spada di diamante', icon: '⚔️', desc: 'Colpi da 5: la più forte', coins: 120, gems: 3, kind: 'power', requires: 'spada-ferro' },
  { id: 'armatura', nome: 'Armatura', icon: '🛡️', desc: '+2 cuori', coins: 60, kind: 'power' },
  { id: 'armatura-ferro', nome: 'Armatura di ferro', icon: '🛡️', desc: 'Altri +2 cuori', coins: 130, gems: 2, kind: 'power', requires: 'armatura' },
  { id: 'scudo', nome: 'Scudo', icon: '🔰', desc: '+1 cuore e para un colpo dei nemici ogni 10 secondi', coins: 35, kind: 'power' },
  { id: 'scudo-ferro', nome: 'Scudo di ferro', icon: '🔰', desc: 'Altro +1 cuore e para un colpo ogni 5 secondi', coins: 90, kind: 'power', requires: 'scudo' },
  { id: 'arco', nome: 'Arco', icon: '🏹', desc: 'Colpisce i nemici da lontano, frecce infinite', coins: 60, kind: 'power' },
  { id: 'cap', nome: 'Cappellino', icon: '🧢', desc: 'Stile sportivo', coins: 15, kind: 'hat' },
  { id: 'pirata', nome: 'Cappello da pirata', icon: '🏴‍☠️', desc: 'Arrr!', coins: 40, kind: 'hat' },
  { id: 'corona', nome: 'Corona', icon: '👑', desc: 'Da vera regina di Sorrento', coins: 100, gems: 2, kind: 'hat' },
  { id: 'orecchie', nome: 'Orecchie da gatto', icon: '🐱', desc: 'Miao', coins: 45, kind: 'hat' },
  { id: 'fiocco', nome: 'Fiocco portafortuna', icon: '🎀', desc: 'Regalo per aver ritrovato Misù', coins: 0, kind: 'hat', requires: 'fiocco' }
];

/** Porta i salvataggi delle versioni precedenti al formato attuale. */
export function migrate(raw: Partial<GameState>): GameState {
  const nuovo = newState();
  // fino alla versione 3 il mondo era l'isola: si tengono monete e oggetti, le missioni sono tutte nuove
  if ((raw.v ?? 0) < 4)
    return { ...nuovo, coins: raw.coins ?? 0, gems: raw.gems ?? 0, owned: raw.owned ?? [], hat: raw.hat ?? null };
  // versione 5: materiali e costruzioni (chi non li ha parte da vuoto)
  return { ...nuovo, ...raw, ...pulisciEdilizia(raw), v: SAVE_VERSION };
}

export function loadGame(id: ProfiloId = profilo().id): GameState | null {
  const raw = leggi(id).partita;
  return raw ? migrate(raw as Partial<GameState>) : null;
}
export function saveGame(s: GameState, id: ProfiloId = profilo().id) {
  aggiorna(id, { partita: s });
}
export function deleteGame() {
  aggiorna(profilo().id, { partita: null });
}
