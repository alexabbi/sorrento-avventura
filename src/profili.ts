import type { AvatarLook } from './three/avatar';

/** Le due giocatrici: stesso mondo e stesse missioni, cambiano le domande, il nome e l'aspetto. */
export type ProfiloId = 'sara' | 'flavia';

export interface Profilo {
  id: ProfiloId;
  nome: string;
  /** colore della card e del nome sopra la testa */
  colore: string;
  look: AvatarLook;
  /** true = oltre ai file in contenuti/ usa i generatori di matematica */
  generatoriMatematica: boolean;
}

// Capelli decisi; vestiti e accessori sono provvisori (da scegliere con Alessandro).
export const PROFILI: readonly Profilo[] = [
  {
    id: 'sara',
    nome: 'Sara',
    colore: '#ffd23c',
    look: { skin: 0xf1c39a, shirt: 0xf08a24, pants: 0x2d4a8a, hair: 0x17171c, shoes: 0xffffff, longHair: true },
    generatoriMatematica: true
  },
  {
    id: 'flavia',
    nome: 'Flavia',
    colore: '#7fe0ff',
    look: { skin: 0xf6c8a0, shirt: 0x2fb5a8, pants: 0x6a4ab0, hair: 0xf2cf63, shoes: 0xffffff, longHair: true },
    generatoriMatematica: false
  }
];

export const profiloById = (id: ProfiloId): Profilo => PROFILI.find((p) => p.id === id)!;

let attivo: Profilo | null = null;

export function scegliProfilo(id: ProfiloId) {
  attivo = profiloById(id);
}

/** Il profilo di chi sta giocando. Va scelto prima: meglio un errore che salvare sul profilo sbagliato. */
export function profilo(): Profilo {
  if (!attivo) throw new Error('Nessun profilo scelto');
  return attivo;
}

/** Nome della protagonista, per i dialoghi */
export const nome = () => profilo().nome;

/** L'altra sorella: compare nel mondo come personaggio */
export const sorella = () => PROFILI.find((p) => p.id !== profilo().id)!;
