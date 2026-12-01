/** Nome della protagonista: compare sopra la sua testa e nei dialoghi */
export const NOME = 'Sara';

/**
 * Impostazioni principali, pensate per essere cambiate a mano.
 */

/** Materie che il gioco usa. 'matematica' ha i generatori; le altre prendono le domande da content/banca.json */
export const MATERIE_ATTIVE: string[] = ['matematica'];

/**
 * Argomenti di matematica attivi (vuoto = tutti).
 * Utile per concentrarsi sulla verifica della settimana, es. ['op-moltiplicazione', 'op-divisione'].
 * Gli id sono in src/challenges/topics-math.ts
 */
export const ARGOMENTI_ATTIVI: string[] = [];

/** Secondi per rispondere a una domanda durante il boss */
export const TEMPO_DOMANDA_BOSS_SEC = 45;

/** Dopo quante domande torna una domanda sbagliata */
export const RIPASSO_DOPO = 4;
