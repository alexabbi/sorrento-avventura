/**
 * Impostazioni principali, pensate per essere cambiate a mano.
 * Le giocatrici sono in src/profili.ts; le domande e gli argomenti da far uscire
 * più spesso (contenuti/argomenti-attivi.json) sono nella cartella contenuti/.
 */

/** Quanto più spesso escono gli argomenti indicati in contenuti/argomenti-attivi.json */
export const PESO_ARGOMENTI_ATTIVI = 4;

/** Secondi per rispondere a una domanda durante il boss */
export const TEMPO_DOMANDA_BOSS_SEC = 45;

/** Dopo quante domande torna una domanda sbagliata */
export const RIPASSO_DOPO = 4;
