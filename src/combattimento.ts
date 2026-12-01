/**
 * Regole di nemici, difesa e notte. Niente grafica qui: le usano sia il gioco sia `npm test`.
 * È pensato anche per la giocatrice più piccola: i nemici sono più lenti di lei,
 * avvisano prima di colpire e restano vicino a casa loro.
 */
export interface TipoNemico {
  id: string; nome: string;
  /** il modello 3D: vedi MODELLI in three/nemici.ts */
  aspetto: string;
  quando: 'sempre' | 'notte';
  vita: number; danno: number; velocita: number;
  /** da che distanza si accorge di chi gioca */
  vista: number;
  /** monete lasciate quando viene sconfitto */
  premio: number;
}

/** Un ostacolo visto dall'alto, con l'altezza a cui comincia e finisce. */
export interface Ostacolo { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

// ─────────────────────────── GIORNO E NOTTE ───────────────────────────

/** secondi: giorno, tramonto, notte, alba */
export const DURATE = { giorno: 200, tramonto: 15, notte: 70, alba: 15 };
export const CICLO = DURATE.giorno + DURATE.tramonto + DURATE.notte + DURATE.alba;

/** Quanto è buio (0 = giorno pieno, 1 = notte fonda) dopo `t` secondi di gioco. Si comincia sempre di giorno. */
export function buio(t: number): number {
  let q = t % CICLO;
  if (q < DURATE.giorno) return 0;
  q -= DURATE.giorno;
  if (q < DURATE.tramonto) return q / DURATE.tramonto;
  q -= DURATE.tramonto;
  if (q < DURATE.notte) return 1;
  return 1 - (q - DURATE.notte) / DURATE.alba;
}
export const eNotte = (t: number) => buio(t) > 0.5;

// ─────────────────────────── NEMICI ───────────────────────────

/** mezza larghezza di un nemico */
export const CORPO = 0.5;
/** da che distanza si ferma e si prepara a colpire */
export const CONTATTO = 1.5;
/** fin dove arriva il colpo: chi si allontana in tempo lo schiva */
export const PORTATA_NEMICO = 2;
/** secondi di preavviso prima del colpo, e di pausa dopo */
export const PREAVVISO = 0.55;
export const PAUSA = 1.3;
/** quanto può allontanarsi dalla sua zona mentre insegue */
export const GUINZAGLIO = 3;
/** secondi prima di ricomparire, e solo se chi gioca è lontano */
export const RICOMPARSA = 45;
export const LONTANO = 14;

export interface Nemico {
  tipo: TipoNemico;
  casaX: number; casaZ: number; raggio: number;
  x: number; z: number;
  /** altezza del suolo su cui vive */
  y: number;
  /** direzione in cui guarda, in radianti */
  verso: number;
  vita: number; vitaMax: number;
  fase: 'gira' | 'insegue' | 'carica' | 'pausa' | 'sconfitto';
  /** secondi che mancano alla fine della fase */
  tempo: number;
  meta: [number, number] | null;
  /** spinta ricevuta da un colpo, in metri al secondo */
  spintaX: number; spintaZ: number;
}

/** Chi gioca, dal punto di vista dei nemici. */
export interface Giocatrice {
  x: number; y: number; z: number;
  /** false nelle zone sicure, durante la corsa e appena rialzata: i nemici la ignorano */
  attaccabile: boolean;
}

/** Ai livelli alti resistono di più, ma mai più del triplo. */
export const vitaNemico = (t: TipoNemico, livello: number) => Math.min(t.vita * 3, t.vita + livello - 1);

export function creaNemico(tipo: TipoNemico, x: number, z: number, raggio: number, livello: number, y = 0): Nemico {
  const vita = vitaNemico(tipo, livello);
  return { tipo, casaX: x, casaZ: z, raggio, x, z, y, verso: 0, vita, vitaMax: vita, fase: 'gira', tempo: 0, meta: null, spintaX: 0, spintaZ: 0 };
}

export const inGioco = (n: Nemico, notte: boolean) => n.fase !== 'sconfitto' && (n.tipo.quando === 'sempre' || notte);

/** Un nemico può stare in questo punto? `y` = altezza del suolo. */
export const postoLibero = (x: number, z: number, ostacoli: Ostacolo[], y = 0) =>
  !ostacoli.some((o) => o.y0 < y + 1.5 && o.y1 > y + 0.3 && x + CORPO > o.x0 && x - CORPO < o.x1 && z + CORPO > o.z0 && z - CORPO < o.z1);

/** Tra due punti non ci sono muri? Gli ostacoli bassi, come le panchine, non contano. */
export function lineaLibera(ax: number, az: number, bx: number, bz: number, ostacoli: Ostacolo[], y = 0): boolean {
  const dx = bx - ax, dz = bz - az;
  return !ostacoli.some((o) => {
    if (o.y0 > y + 1 || o.y1 < y + 1.4) return false;
    let da = 0, a = 1;
    for (const [p, d, min, max] of [[ax, dx, o.x0, o.x1], [az, dz, o.z0, o.z1]]) {
      if (Math.abs(d) < 1e-9) {
        if (p < min || p > max) return false;
        continue;
      }
      const t1 = (min - p) / d, t2 = (max - p) / d;
      da = Math.max(da, Math.min(t1, t2));
      a = Math.min(a, Math.max(t1, t2));
    }
    return da <= a;
  });
}

function muovi(n: Nemico, dx: number, dz: number, ostacoli: Ostacolo[]): boolean {
  let mosso = false;
  for (const [mx, mz] of [[dx, 0], [0, dz]]) {
    const x = n.x + mx, z = n.z + mz;
    if ((mx === 0 && mz === 0) || !postoLibero(x, z, ostacoli, n.y)) continue;
    // non esce dalla sua zona (ma se ne è fuori può sempre rientrare)
    const ora = Math.hypot(n.x - n.casaX, n.z - n.casaZ), poi = Math.hypot(x - n.casaX, z - n.casaZ);
    if (poi > n.raggio + GUINZAGLIO && poi > ora) continue;
    n.x = x;
    n.z = z;
    mosso = true;
  }
  return mosso;
}

function verso(n: Nemico, x: number, z: number, passo: number, ostacoli: Ostacolo[]): boolean {
  const dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz);
  if (d < 0.01) return false;
  n.verso = Math.atan2(dx, dz);
  return muovi(n, (dx / d) * Math.min(passo, d), (dz / d) * Math.min(passo, d), ostacoli);
}

/** Fa avanzare un nemico di `dt` secondi. true = in questo istante il suo colpo va a segno. */
export function passoNemico(n: Nemico, dt: number, g: Giocatrice, ostacoli: Ostacolo[], caso: () => number): boolean {
  n.tempo = Math.max(0, n.tempo - dt);
  const d = Math.hypot(g.x - n.x, g.z - n.z);
  const alta = Math.abs(g.y - n.y);
  if (n.fase === 'sconfitto') {
    if (n.tempo === 0 && Math.hypot(g.x - n.casaX, g.z - n.casaZ) > LONTANO)
      Object.assign(n, { x: n.casaX, z: n.casaZ, vita: n.vitaMax, fase: 'gira', meta: null, spintaX: 0, spintaZ: 0 });
    return false;
  }
  if (n.spintaX || n.spintaZ) {
    muovi(n, n.spintaX * dt, n.spintaZ * dt, ostacoli);
    const resta = Math.max(0, 1 - dt * 7);
    n.spintaX = Math.abs(n.spintaX) < 0.1 ? 0 : n.spintaX * resta;
    n.spintaZ = Math.abs(n.spintaZ) < 0.1 ? 0 : n.spintaZ * resta;
  }
  const vede =
    g.attaccabile && d < n.tipo.vista && alta < 2.5 &&
    Math.hypot(g.x - n.casaX, g.z - n.casaZ) < n.raggio + GUINZAGLIO + CONTATTO && lineaLibera(n.x, n.z, g.x, g.z, ostacoli, n.y);

  if (n.fase === 'carica') {
    if (n.tempo > 0) return false;
    n.fase = 'pausa';
    n.tempo = PAUSA;
    return vede && d < PORTATA_NEMICO && alta < 1.8;
  }
  if (n.fase === 'pausa' && n.tempo > 0) return false;

  if (vede) {
    n.fase = 'insegue';
    if (d < CONTATTO && alta < 1.8) {
      n.verso = Math.atan2(g.x - n.x, g.z - n.z);
      n.fase = 'carica';
      n.tempo = PREAVVISO;
    } else verso(n, g.x, g.z, n.tipo.velocita * dt, ostacoli);
    return false;
  }
  if (n.fase !== 'gira') {
    n.fase = 'gira';
    n.meta = null;
  }
  if (!n.meta || Math.hypot(n.meta[0] - n.x, n.meta[1] - n.z) < 0.4) {
    const a = caso() * Math.PI * 2, r = Math.sqrt(caso()) * n.raggio;
    n.meta = [n.casaX + Math.cos(a) * r, n.casaZ + Math.sin(a) * r];
  }
  if (!verso(n, n.meta[0], n.meta[1], n.tipo.velocita * 0.35 * dt, ostacoli)) n.meta = null;
  return false;
}

/** Colpisce un nemico e lo spinge lontano da (daX, daZ). true = sconfitto. */
export function colpisci(n: Nemico, forza: number, daX: number, daZ: number): boolean {
  if (n.fase === 'sconfitto') return false;
  n.vita = Math.max(0, n.vita - forza);
  const dx = n.x - daX, dz = n.z - daZ, d = Math.hypot(dx, dz) || 1;
  n.spintaX = (dx / d) * 9;
  n.spintaZ = (dz / d) * 9;
  // un colpo interrompe l'attacco che stava preparando
  n.fase = n.vita === 0 ? 'sconfitto' : 'pausa';
  n.tempo = n.vita === 0 ? RICOMPARSA : 0.5;
  return n.vita === 0;
}

// ─────────────────────────── ARMI (mira automatica) ───────────────────────────

export const SPADA = { portata: 3.2, ricarica: 0.45 };
export const ARCO = { portata: 15, ricarica: 0.9, forza: 2 };

/** Il nemico più vicino a portata di mano e non dietro un muro. */
export function bersaglio(nemici: Nemico[], g: Pick<Giocatrice, 'x' | 'y' | 'z'>, portata: number, notte: boolean, ostacoli: Ostacolo[]): Nemico | null {
  let migliore: Nemico | null = null, min = portata;
  for (const n of nemici) {
    const d = Math.hypot(n.x - g.x, n.z - g.z);
    if (d >= min || Math.abs(g.y - n.y) > 5 || !inGioco(n, notte) || !lineaLibera(g.x, g.z, n.x, n.z, ostacoli, n.y)) continue;
    migliore = n;
    min = d;
  }
  return migliore;
}

// ─────────────────────────── DIFESA ───────────────────────────

/** secondi di protezione dopo un colpo, e dopo essersi rialzata */
export const PROTEZIONE = 1.5;
export const PROTEZIONE_RIALZATA = 4;
/** senza colpi per tot secondi i cuori tornano, uno ogni tot */
export const CALMA = 6;
export const RECUPERO = 3;

/** Cuori e scudo durante l'esplorazione. Non si salvano: ogni partita riparte coi cuori pieni. */
export class Difesa {
  cuori: number;
  protetta = 0;
  /** secondi prima che lo scudo pari di nuovo */
  scudo = 0;
  private calma = 0;

  /** massimo: cuori massimi. ricarica: secondi dello scudo, null se non c'è. */
  constructor(private massimo: () => number, private ricarica: () => number | null) {
    this.cuori = massimo();
  }
  get scudoPronto() {
    return this.ricarica() !== null && this.scudo === 0;
  }
  passo(dt: number) {
    this.protetta = Math.max(0, this.protetta - dt);
    this.scudo = Math.max(0, this.scudo - dt);
    if (this.cuori >= this.massimo()) return;
    this.calma += dt;
    if (this.calma >= CALMA + RECUPERO) {
      this.cuori++;
      this.calma -= RECUPERO;
    }
  }
  subisci(danno: number): 'niente' | 'parato' | 'colpita' | 'ko' {
    if (this.protetta > 0 || this.cuori === 0) return 'niente';
    this.protetta = PROTEZIONE;
    this.calma = 0;
    if (this.scudoPronto) {
      this.scudo = this.ricarica()!;
      return 'parato';
    }
    this.cuori = Math.max(0, this.cuori - danno);
    return this.cuori === 0 ? 'ko' : 'colpita';
  }
  /** Cuori di nuovo pieni, e per qualche secondo nessuno può colpirla. */
  rialza() {
    this.riempi();
    this.protetta = PROTEZIONE_RIALZATA;
  }
  riempi() {
    this.cuori = this.massimo();
    this.calma = 0;
  }
}
