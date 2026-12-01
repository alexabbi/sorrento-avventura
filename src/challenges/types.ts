import type { Rng } from '../rng';

export interface Option {
  html: string;
  correct: boolean;
}

/** Una sfida pronta da mostrare. Il gioco non sa di che materia sia. */
export interface Challenge {
  topic: string;
  seed: number;
  level: number;
  /** quale domanda scritta a mano è (assente per i generatori) */
  item?: string;
  prompt: string; // HTML
  options: Option[];
  explanation: string; // HTML, mostrata dopo la risposta
  /** se presente, la risposta si scrive col tastierino invece di sceglierla */
  input?: { answer: string; exact: boolean; unit: string };
}

export type Generated = Omit<Challenge, 'topic' | 'seed' | 'level' | 'input'> & {
  /** risposta canonica ("3/4" o "12"): permette la modalità tastierino */
  answer?: string;
  /** true = va scritta esattamente così (es. ridotta ai minimi termini); false = basta lo stesso valore */
  exact?: boolean;
  unit?: string;
};

/** Un argomento: genera domande sempre diverse a partire da un seme. */
export interface Topic {
  id: string;
  materia: string;
  nome: string;
  /** etichette usate dal gioco per chiedere "una domanda adatta a questo momento"; nessuna = va sempre bene */
  tags: string[];
  /** `item`: se indicato (ripasso) ripropone proprio quella domanda, anche se il file è cambiato */
  generate(rng: Rng, level: number, item?: string): Generated;
}
