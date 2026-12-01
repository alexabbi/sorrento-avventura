import * as THREE from 'three';
import { Avatar } from './avatar';
import { Controls } from './controls';
import { Cantiere } from './cantiere';
import { Nemici } from './nemici';
import { buildWorld, label, oggetto } from './world';
import type { Chest, Npc, World } from './world';
import { has, maxHearts, nuovoLivello, qLevel, ricaricaScudo, saveGame, swordPower } from './state';
import type { GameState } from './state';
import { ARCO, Difesa, SPADA, buio, eNotte } from '../combattimento';
import type { Giocatrice, Nemico, Ostacolo } from '../combattimento';
import { nextChallenge } from '../challenges/engine';
import { MATERIALI, PEZZI_MUCCHIO, RICOMPARSA_MUCCHIO, nomeMateriale, regalaKit } from '../costruzione';
import { bossDietroCancello, dentroMappa, luogoIn, posizione, suoli } from '../contenuti/mondo';
import { ANELLO, GRAVITY, HALF, HEIGHT, JUMP_V, PRESA, REACH } from '../fisica';
import { chiChiude, comincia, corrente, daPrendere, domandeRichieste, inFrase, nomeDi, prendi, pronta, riempi, rispostaGiusta, secondiCorsa, testoObiettivo } from '../missioni';
import type { ConMissione } from '../missioni';
import { el, toast, ui } from '../ui/dom';
import { nome, profilo } from '../profili';
import { bossFight, openPause, openShop, quiz, say } from '../ui/menus';
import { ask } from '../ui/question';

const CIELO = { giorno: new THREE.Color(0x9adcff), notte: new THREE.Color(0x1c2a5a) };
const SOLE = { giorno: new THREE.Color(0xfff0d0), notte: new THREE.Color(0x9ab0ff) };
/** a questa distanza da un nemico compaiono i pulsanti per combattere */
const ALLERTA = 16;

/** centro = dove si vede; respawn = quando ricompare (0 = è lì) */
interface Coin { centro: THREE.Vector3; respawn: number }
/** un oggetto della missione in corso, ancora da raccogliere */
interface DaRaccogliere { i: number; pos: THREE.Vector3; sprite: THREE.Sprite }

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private cielo: THREE.HemisphereLight;
  private world: World;
  private player: Avatar;
  private controls: Controls;
  private pos: THREE.Vector3;
  private vel = new THREE.Vector3();
  private onGround = false;
  private jumpsLeft = 1;
  private yaw = 0; // telecamera dietro al personaggio, guarda verso nord
  private pitch = 0.5;
  private facing = Math.PI;
  private colliders: THREE.Box3[];
  private terreno: ReturnType<typeof suoli>;
  private coins: Coin[] = [];
  /** tutte le monete in un solo disegno */
  private moneteMesh: THREE.InstancedMesh;
  private cantiere: Cantiere;
  private nemici: Nemici;
  private difesa: Difesa;
  /** gli stessi ostacoli di `colliders`, nel formato usato dai nemici */
  private ostacoli: Ostacolo[] = [];
  /** secondi di gioco: dialoghi e domande non fanno passare il tempo */
  private orologio = 0;
  private notte = false;
  private buioMostrato = -1;
  private attesaSpada = 0;
  private attesaArco = 0;
  /** quando ricompare ogni mucchio di materiale raccolto (0 = è lì) */
  private mucchiPresi: number[];
  private marker: THREE.Mesh;
  private busy = false;
  private t = 0;
  private saveClock = 0;
  private raf = 0;
  private last = performance.now();
  private hud: { root: HTMLDivElement; cuori: HTMLElement; coins: HTMLElement; gems: HTMLElement; luogo: HTMLElement; mission: HTMLElement; arrow: HTMLElement };
  /** oggetti visibili nel mondo per la missione in corso */
  private oggetti: DaRaccogliere[] = [];
  /** oggetto portato sopra la testa */
  private inMano: THREE.Sprite | null = null;
  private corsa: { chi: ConMissione; i: number; start: number; limite: number; anelli: THREE.Mesh[] } | null = null;
  /** dopo destroy() questa partita non deve più salvare */
  private chiusa = false;
  /** fissato all'avvio: l'ultimo salvataggio arriva quando si è già tornati al menu */
  private readonly profiloId = profilo().id;

  /** onRicomincia: dopo il boss il mondo si ricostruisce per il livello nuovo */
  constructor(private s: GameState, private onExit: () => void, private onRicomincia: (s: GameState) => void) {
    const host = document.getElementById('game')!;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x9adcff);
    this.scene.fog = new THREE.Fog(0x9adcff, 90, 260);
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.4, 450);
    this.cielo = new THREE.HemisphereLight(0xe6f6ff, 0xb09a70, 1.5);
    this.scene.add(this.cielo);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -32;
    sc.right = sc.top = 32;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.terreno = suoli(s.level);
    this.world = buildWorld(this.scene, s.level);
    this.colliders = [...this.world.colliders, ...this.world.cancello.scatole];
    this.world.chests.forEach((c) => s.chests.includes(c.id) && this.openLid(c));

    this.cantiere = new Cantiere(this.scene, s);
    this.nemici = new Nemici(this.scene, s.level);
    this.difesa = new Difesa(() => maxHearts(s), () => ricaricaScudo(s));
    this.mucchiPresi = this.world.mucchi.map(() => 0);

    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcc22, emissive: 0x6a4a00, metalness: 0.6, roughness: 0.3 });
    this.moneteMesh = new THREE.InstancedMesh(coinGeo, coinMat, this.world.coins.length);
    this.moneteMesh.frustumCulled = false;
    this.scene.add(this.moneteMesh);
    this.coins = this.world.coins.map((p) => ({ centro: p.clone().setY(p.y + 1), respawn: 0 }));

    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x806000 }));
    this.marker.rotation.x = Math.PI;
    this.scene.add(this.marker);

    this.player = new Avatar(profilo().look);
    this.equipaggia();
    this.scene.add(this.player.root);
    const tag = label(nome(), profilo().colore, 0.85);
    tag.position.y = 3.25;
    this.player.root.add(tag);
    this.pos = s.pos ? new THREE.Vector3(...s.pos) : this.world.partenza.clone();
    // la mappa può cambiare con un aggiornamento: se ora lì c'è un muro, si riparte dalla piazza
    if (this.sottoTerra() || !dentroMappa(this.pos.x, this.pos.z, HALF, this.terreno) || this.hits(this.playerBox()).length > 0) this.pos.copy(this.world.partenza);

    this.controls = new Controls();
    this.hud = this.buildHud();
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.persist);
    this.aggiornaMissione();
    this.world.update(0);
    this.camera.position.copy(this.pos).add(new THREE.Vector3(0, 7, 10));
    this.updateHud(); // se al primo istante si apre una finestra, dietro i numeri ci sono già
    this.loop();
    const prima = corrente(s);
    if (prima && Object.keys(s.missioni).length === 0 && s.level > 1) toast(`🗺️ <b>Livello ${s.level}</b>! Vai da <b>${nomeDi(prima)}</b>: segui la freccia gialla`, 5500);
    else if (prima && Object.keys(s.missioni).length === 0)
      toast(`Ciao ${nome()}! 🕹️ Pollice a sinistra per camminare, a destra per girarti. Vai da <b>${nomeDi(prima)}</b>!`, 5500);
  }

  // ───────── HUD ─────────
  private buildHud() {
    const root = el('div', 'hud3');
    const menu = el('button', 'icon-btn', '⚙️');
    menu.addEventListener('click', () => this.pause());
    const wallet = el('div', 'wallet3');
    const coins = el('b');
    const gems = el('b');
    wallet.append('🪙 ', coins, '  💎 ', gems);
    const luogo = el('div', 'luogo3');
    const top = el('div', 'hud3-top');
    top.append(menu, wallet, luogo);
    const cuori = el('div', 'cuori3');
    const mbox = el('div', 'mission');
    const arrow = el('span', 'arrow', '➤');
    const mission = el('span');
    mbox.append(arrow, mission);
    root.append(top, mbox, cuori);
    ui().appendChild(root);
    return { root, cuori, coins, gems, luogo, mission, arrow };
  }
  private updateHud() {
    const h = this.hud;
    const scrivi = (e: HTMLElement, t: string) => e.textContent !== t && (e.textContent = t);
    scrivi(h.coins, String(this.s.coins));
    scrivi(h.gems, String(this.s.gems));
    const qui = this.luogo();
    scrivi(h.luogo, `${this.notte ? '🌙' : '☀️'} ${qui?.nome ?? ''}`);
    const { cuori, scudoPronto } = this.difesa;
    const scudo = ricaricaScudo(this.s) === null ? '' : scudoPronto ? ' 🔰' : ' ⏳';
    scrivi(h.cuori, `${'❤️'.repeat(cuori)}${'🖤'.repeat(Math.max(0, maxHearts(this.s) - cuori))}${scudo}`);
    const c = this.corsa;
    scrivi(h.mission, c ? `🏁 Anello ${c.i + 1}/${c.anelli.length} · ⏱️ ${Math.max(0, c.limite - (this.t - c.start)).toFixed(0)} s` : this.obiettivo());
  }
  private obiettivo(): string {
    const m = corrente(this.s);
    if (m) return testoObiettivo(this.s, m);
    const { nome: boss, icona } = this.world.boss.dati;
    return `Sconfiggi ${inFrase(boss)} ${icona}${this.s.level > 1 ? ` (livello ${this.s.level})` : ''}!`;
  }

  private luogo() {
    return luogoIn(this.pos.x, this.pos.z, this.s.level);
  }

  /** Cappello, spada e scudo comprati si vedono addosso. */
  private equipaggia() {
    const migliore = (ids: string[]) => ids.find((id) => has(this.s, id)) ?? null;
    this.player.setHat(this.s.hat);
    this.player.impugna(migliore(['spada-diamante', 'spada-ferro', 'spada-legno']), migliore(['scudo-ferro', 'scudo']));
  }

  private openLid(c: Chest) {
    c.lid.rotation.x = -1.9;
  }

  // ───────── missioni ─────────
  private togli(o: THREE.Object3D) {
    this.scene.remove(o);
    if (o instanceof THREE.Sprite) {
      o.material.map?.dispose();
      o.material.dispose();
    }
  }

  /** Mette il mondo in accordo con la missione in corso: oggetti, nascondigli, cancello e punti esclamativi. */
  private aggiornaMissione() {
    const s = this.s;
    const m = corrente(s);
    const st = m ? s.missioni[m.id] : undefined;

    this.oggetti.forEach((o) => this.togli(o.sprite));
    this.oggetti = [];
    if (this.inMano) this.togli(this.inMano);
    this.inMano = null;
    if (m && st) {
      const { tipo, oggetto: cosa, punti } = m.missione;
      if (tipo === 'raccogli')
        punti!.forEach((p, i) => {
          if (st.presi.includes(i)) return;
          const pos = new THREE.Vector3(...posizione(p));
          const sprite = oggetto(cosa!.icona);
          sprite.position.copy(pos).setY(pos.y + 1.1);
          this.scene.add(sprite);
          this.oggetti.push({ i, pos, sprite });
        });
      // con un oggetto solo (il pallone, il gatto) lo si vede anche mentre lo si riporta
      if (tipo === 'porta' || (tipo === 'raccogli' && punti!.length === 1 && pronta(s, m))) {
        this.inMano = oggetto(cosa!.icona, 1.2);
        this.scene.add(this.inMano);
      }
    }

    for (const n of this.world.npcs) {
      const nascosto = n.id === m?.id && m.missione.tipo === 'nascondino' && st && !pronta(s, m);
      if (nascosto) n.pos.set(...posizione(m.missione.punti![st.presi.length]));
      else n.pos.copy(n.casa);
      // il nome si vedrebbe da lontano e svelerebbe il nascondiglio
      n.tag.visible = !nascosto;
      const tocca = !!m && !this.corsa && (!st || (pronta(s, m) ? false : m.missione.tipo === 'corsa')) && n.id === m.id;
      const chiude = !!m && pronta(s, m) && chiChiude(m).id === n.id;
      const regalo = n.dati.ruolo === 'negozio' && s.coins >= 15 && s.owned.length === 0;
      n.mark.visible = tocca || chiude || regalo;
    }

    const aperto = !m || !bossDietroCancello(s.level);
    this.world.cancello.gruppo.visible = !aperto;
    this.colliders = this.colliders.filter((c) => !this.world.cancello.scatole.includes(c));
    if (!aperto) this.colliders.push(...this.world.cancello.scatole);
    this.ostacoli = this.colliders.map(({ min, max }) => ({ x0: min.x, x1: max.x, z0: min.z, z1: max.z, y0: min.y, y1: max.y }));
  }

  /** Dopo ogni progresso: salva, aggiorna il mondo e, se la missione è cambiata, lo annuncia. */
  private avanza(finita = false) {
    this.aggiornaMissione();
    if (finita) toast(`⭐ ${this.obiettivo()}`, 4000);
    this.persist();
  }

  private bersaglio(): THREE.Vector3 | null {
    const s = this.s;
    const m = corrente(s);
    const npc = (id: string) => this.world.npcs.find((n) => n.id === id)?.pos ?? null;
    if (!m) return this.world.boss.pos;
    if (this.corsa) {
      const a = this.corsa.anelli[this.corsa.i].position;
      return a.clone().setY(a.y - 1.6);
    }
    const st = s.missioni[m.id];
    if (!st) return npc(m.id);
    if (pronta(s, m)) return npc(chiChiude(m).id);
    if (m.missione.tipo === 'nascondino') return null; // va trovato da sole
    if (m.missione.tipo === 'raccogli') {
      const p = this.pos;
      return [...this.oggetti].sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]?.pos ?? null;
    }
    return npc(m.id);
  }

  // ───────── interazioni ─────────
  private async parla(n: Npc) {
    const s = this.s;
    const p = n.dati;
    const chi = `${p.icona} ${nomeDi(p)}`;
    const m = corrente(s);

    if (m && pronta(s, m) && chiChiude(m).id === p.id) return this.chiudi(m, chi);
    if (m && m.id === p.id) {
      const q = m.missione;
      const st = s.missioni[p.id];
      if (q.tipo === 'corsa') return this.sfida(m, chi);
      const primaVolta = !st;
      const risposta = await say(chi, riempi(primaVolta || q.tipo !== 'porta' ? q.richiesta : q.obiettivo), primaVolta ? ['Ci penso io!', 'Più tardi'] : ['Ok!']);
      if (!primaVolta || risposta !== 0) return;
      comincia(s, m);
      this.avanza();
      if (pronta(s, m) && q.tipo === 'parla') return this.domande(m, chi);
      if (q.tipo !== 'parla') toast(`⭐ ${this.obiettivo()}`, 3500);
      return;
    }
    const fatta = p.missione && s.missioni[p.id]?.fatta;
    const aiuto = m ? `<br><br><small>⭐ ${testoObiettivo(s, m)}</small>` : '';
    await say(chi, riempi((fatta && p.missione!.dopo) || p.frase) + aiuto, ['Ok!']);
  }

  private async chiudi(m: ConMissione, chi: string) {
    if ((await say(chi, riempi(m.missione.ritorno), ['Vai!', 'Dopo'])) === 0) await this.domande(m, chi);
  }

  /** Le domande che chiudono la missione: si va avanti finché si risponde bene. */
  private async domande(m: ConMissione, chi: string) {
    const s = this.s;
    const q = m.missione;
    const tot = domandeRichieste(q);
    for (;;) {
      const conto = tot > 1 ? ` ${s.missioni[m.id].giuste + 1}/${tot}` : '';
      if (!(await quiz(s, q.tag, `${chi}${conto}`))) {
        await say(chi, 'Non era quella giusta, ma adesso sai la spiegazione. Riprova quando vuoi!', ['Ok']);
        this.avanza();
        return;
      }
      if (rispostaGiusta(s, m)) break;
      this.avanza();
    }
    const { monete, cristalli = 0, oggetto: regalo } = q.premio;
    s.coins += monete;
    s.gems += cristalli;
    if (regalo && !has(s, regalo)) {
      s.owned.push(regalo);
      s.hat = regalo;
      this.player.setHat(regalo);
    }
    // si salva prima del dialogo: se il gioco si chiude qui, il premio non si perde
    this.avanza();
    await say(chi, `${riempi(q.successo)}<br><br>🪙 +${monete}${cristalli ? ` &nbsp; 💎 +${cristalli}` : ''}`, ['Evviva!']);
    this.avanza(true);
  }

  private async sfida(m: ConMissione, chi: string) {
    if (this.corsa) return;
    const s = this.s;
    const limite = secondiCorsa(m.missione, s.level);
    const record = s.record[m.id] ? `<br>Il tuo record: <b>${s.record[m.id].toFixed(1)} s</b>.` : '';
    if ((await say(chi, riempi(m.missione.richiesta, { secondi: limite }) + record, ['Pronta, via! 🏁', 'Dopo'])) !== 0) return;
    comincia(s, m);
    const geo = new THREE.TorusGeometry(1.7, 0.22, 8, 24);
    const anelli = m.missione.punti!.map((p) => {
      const [x, y, z] = posizione(p);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x806000 }));
      mesh.position.set(x, y + 1.6, z);
      this.scene.add(mesh);
      return mesh;
    });
    this.corsa = { chi: m, i: 0, start: this.t, limite, anelli };
    this.aggiornaMissione();
  }

  private finisciCorsa() {
    this.corsa?.anelli.forEach((a) => {
      this.scene.remove(a);
      (a.material as THREE.Material).dispose();
    });
    this.corsa?.anelli[0].geometry.dispose();
    this.corsa = null;
  }

  private passoCorsa() {
    const c = this.corsa;
    if (!c) return;
    const tempo = this.t - c.start;
    c.anelli.forEach((a, i) => {
      a.visible = i >= c.i;
      a.rotation.y = this.t * 1.2;
      a.scale.setScalar(i === c.i ? 1.25 + Math.sin(this.t * 6) * 0.08 : 0.7);
    });
    if (c.anelli[c.i].position.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < ANELLO) {
      c.i++;
      if (c.i < c.anelli.length) return;
      const s = this.s;
      const record = !s.record[c.chi.id] || tempo < s.record[c.chi.id];
      if (record) s.record[c.chi.id] = tempo;
      prendi(s, c.chi, 0);
      this.finisciCorsa();
      toast(`🏁 <b>${tempo.toFixed(1)} secondi!</b>${record ? ' 🏆 Record!' : ''} Torna da <b>${nomeDi(c.chi)}</b>`, 4000);
      this.avanza();
    } else if (tempo > c.limite) {
      const chi = nomeDi(c.chi);
      this.finisciCorsa();
      toast(`⏱️ Tempo scaduto! Riprova parlando con ${chi}`, 3500);
      this.avanza();
    }
  }

  private async openChest(c: Chest) {
    const s = this.s;
    if (await quiz(s, c.tags, '📦 Il forziere ti mette alla prova')) {
      s.chests.push(c.id);
      this.openLid(c);
      const gem = Math.random() < 0.35;
      s.coins += 12;
      if (gem) s.gems++;
      toast(`📦 Forziere aperto! 🪙 +17${gem ? ' &nbsp;💎 +1' : ''}`);
    } else toast('🔒 Il forziere resta chiuso… prova di nuovo!');
    this.avanza();
  }

  private async fightBoss() {
    const { dati, fuori } = this.world.boss;
    const win = await bossFight(this.s, dati);
    this.pos.copy(fuori);
    this.vel.set(0, 0, 0);
    if (win) {
      nuovoLivello(this.s);
      saveGame(this.s, this.profiloId);
      this.destroy();
      this.onRicomincia(this.s);
    } else this.avanza();
  }

  // ───────── combattimento ─────────
  private giocatrice(): Giocatrice {
    const { x, y, z } = this.pos;
    return { x, y, z, attaccabile: !this.corsa && this.difesa.protetta === 0 && !this.luogo()?.sicuro };
  }

  private attacca(n: Nemico | null, arco: boolean) {
    this.player.fendente(0, true);
    if (!n) return;
    this.facing = Math.atan2(n.x - this.pos.x, n.z - this.pos.z);
    if (arco) this.nemici.scocca(this.pos, n);
    else if (this.nemici.colpisci(n, swordPower(this.s), this.pos.x, this.pos.z)) this.sconfitto(n);
  }

  private sconfitto(n: Nemico) {
    this.s.coins += n.tipo.premio;
    toast(`✨ ${n.tipo.nome} via! 🪙 +${n.tipo.premio}`, 1800);
  }

  /** La prima volta: una finestra che ferma il gioco, perché un messaggio veloce si perderebbe. */
  private async spiegaNemici() {
    this.s.spiegatiNemici = true;
    this.persist();
    await say('⚔️ Attenta, un nemico!', `Quando è vicino tocca <b>⚔️</b>: la mira è automatica.<br>
      Se <b>si gonfia e trema</b> sta per colpire: <b>allontanati!</b><br><br>
      Puoi anche scappare: in <b>piazza</b>, a <b>scuola</b> e nel <b>tuo terreno</b> nessuno può colpirti. Se finisci i ❤️ non perdi niente.`, ['Ho capito!']);
  }

  /** Luce, nemici e attacchi. true = si è aperta una finestra (spiegazione o domanda per rialzarsi): ci si ferma qui. */
  private passoCombattimento(dt: number): boolean {
    this.orologio += dt;
    const f = buio(this.orologio);
    if (f !== this.buioMostrato) this.illumina(f);
    const notte = eNotte(this.orologio);
    if (notte !== this.notte) {
      this.notte = notte;
      toast(notte ? '🌙 È notte: attenta alle <b>Ombrette</b>! Piazza, scuola e il tuo terreno sono sicuri' : '☀️ È tornato il giorno!', 4000);
    }

    this.difesa.passo(dt);
    this.attesaSpada = Math.max(0, this.attesaSpada - dt);
    this.attesaArco = Math.max(0, this.attesaArco - dt);
    const g = this.giocatrice();
    const c = this.controls;
    const allerta = !this.corsa && this.nemici.vicino(g, ALLERTA, notte);
    const conArco = has(this.s, 'arco');
    c.setCombat(allerta, allerta && conArco);
    if (allerta && !this.s.spiegatiNemici && g.attaccabile) {
      this.run(() => this.spiegaNemici());
      return true;
    }
    if (c.swordPressed && allerta && this.attesaSpada === 0) {
      this.attesaSpada = SPADA.ricarica;
      this.attacca(this.nemici.bersaglio(g, SPADA.portata, notte, this.ostacoli), false);
    }
    if (c.bowPressed && allerta && conArco && this.attesaArco === 0) {
      const n = this.nemici.bersaglio(g, ARCO.portata, notte, this.ostacoli);
      if (n) {
        this.attesaArco = ARCO.ricarica;
        this.attacca(n, true);
      }
    }
    c.swordPressed = c.bowPressed = false;

    for (const e of this.nemici.passo(dt, this.t, g, notte, this.ostacoli)) {
      if (e.tipo === 'sconfitto') {
        this.sconfitto(e.n);
        continue;
      }
      const esito = this.difesa.subisci(e.n.tipo.danno);
      if (esito === 'niente') continue;
      if (esito === 'parato') {
        toast('🔰 Parato!', 1200);
        continue;
      }
      const lampo = el('div', 'colpita');
      lampo.addEventListener('animationend', () => lampo.remove());
      ui().appendChild(lampo);
      navigator.vibrate?.(60);
      if (esito === 'ko') {
        this.run(() => this.rialzati());
        return true;
      }
    }
    this.player.fendente(dt);
    return false;
  }

  /** Finiti i cuori: con una risposta giusta ci si rialza lì, altrimenti in piazza. Non si perde niente. */
  private async rialzati() {
    this.updateHud();
    await say('😵 Che stanchezza!', `Hai finito i cuori, ${nome()}, ma <b>non perdi niente</b>.<br>Rispondi bene a una domanda e ti rialzi proprio qui. Altrimenti riparti dalla piazza.`, ['Proviamo!']);
    const ok = await ask(nextChallenge(['veloce'], qLevel(this.s)), { title: '💪 Rialzati!' });
    if (!ok) {
      this.pos.copy(this.world.partenza);
      this.vel.set(0, 0, 0);
    }
    this.difesa.rialza();
    toast(ok ? '💪 Di nuovo in piedi! Per qualche secondo nessuno può colpirti' : '⛲ Si riparte dalla piazza, coi cuori pieni', 3000);
  }

  private illumina(f: number) {
    this.buioMostrato = f;
    const cielo = this.scene.background as THREE.Color;
    cielo.lerpColors(CIELO.giorno, CIELO.notte, f);
    (this.scene.fog as THREE.Fog).color.copy(cielo);
    this.sun.color.lerpColors(SOLE.giorno, SOLE.notte, f);
    // la notte resta abbastanza chiara da vederci bene anche su uno schermo poco luminoso
    this.sun.intensity = 2.3 - f * 1.4;
    this.cielo.intensity = 1.5 - f * 0.6;
    this.world.setBuio(f);
  }

  private async costruisci() {
    const s = this.s;
    const kit = regalaKit(s);
    if (kit) {
      this.persist();
      await say('🧱 Il mio terreno', `Questo posto è tutto tuo, ${nome()}! Qui puoi costruire quello che vuoi.<br><br>
        Ecco un regalo per cominciare: ${MATERIALI.map((m) => `<b>${kit[m.id]}</b> ${m.nome.toLowerCase()}`).join(', ')}.<br>
        Altri materiali si trovano in città, oppure nel negozio.`, ['Costruiamo!']);
    }
    // si aspetta fuori dal quadrato, così non si resta murati dentro
    this.pos.copy(this.cantiere.ingresso);
    this.vel.set(0, 0, 0);
    this.player.root.position.copy(this.pos);
    await this.cantiere.apri(this.camera, this.persist);
  }

  private findInteraction(): { label: string; run: () => Promise<void> } | null {
    const p = this.pos;
    const near = (q: THREE.Vector3) => Math.hypot(q.x - p.x, q.z - p.z) < REACH && Math.abs(q.y - p.y) < 2.5;
    if (this.corsa) return null; // durante la corsa niente chiacchiere
    const m = corrente(this.s);
    const vicini = this.world.npcs.filter((n) => near(n.pos)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
    for (const n of vicini) {
      if (n.dati.ruolo === 'negozio')
        return {
          label: '🛒 Negozio',
          run: async () => {
            const prima = maxHearts(this.s);
            await openShop(this.s, () => this.equipaggia());
            if (maxHearts(this.s) > prima) this.difesa.riempi(); // i cuori nuovi arrivano già pieni
            this.aggiornaMissione();
          }
        };
      // chi è nascosto va trovato, non ci si parla
      if (n.id === m?.id && m.missione.tipo === 'nascondino' && this.s.missioni[n.id] && !pronta(this.s, m)) continue;
      return { label: n.id === m?.id && m.missione.tipo === 'corsa' && !pronta(this.s, m) ? '🏁 Sfida' : '💬 Parla', run: () => this.parla(n) };
    }
    for (const c of this.world.chests) if (!this.s.chests.includes(c.id) && near(c.pos)) return { label: '📦 Apri', run: () => this.openChest(c) };
    if (this.cantiere.vicino(p)) return { label: '🧱 Costruisci', run: () => this.costruisci() };
    return null;
  }

  private async run(f: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.controls.enabled = false;
    this.controls.reset();
    this.controls.setAction(null);
    try {
      await f();
    } finally {
      this.busy = false;
      this.controls.enabled = true;
      this.controls.reset();
      this.persist();
    }
  }

  private pause() {
    this.run(
      () =>
        new Promise<void>((res) =>
          openPause(res, () => {
            res();
            this.persist();
            this.destroy();
            this.onExit();
          })
        )
    );
  }

  // ───────── fisica ─────────
  private playerBox(at = this.pos) {
    return new THREE.Box3(new THREE.Vector3(at.x - HALF, at.y, at.z - HALF), new THREE.Vector3(at.x + HALF, at.y + HEIGHT, at.z + HALF));
  }
  private hits(box: THREE.Box3) {
    return [...this.colliders, ...this.cantiere.scatole].filter((c) => c.intersectsBox(box) && c.max.y - box.min.y > 0.001 && box.max.y - c.min.y > 0.001);
  }
  private moveAxis(axis: 'x' | 'y' | 'z', d: number) {
    if (d === 0) return;
    this.pos[axis] += d;
    if (axis !== 'y' && !dentroMappa(this.pos.x, this.pos.z, HALF, this.terreno)) {
      this.pos[axis] -= d;
      return;
    }
    const box = this.playerBox();
    for (const c of this.hits(box)) {
      if (axis === 'y') {
        if (d < 0) {
          this.pos.y = c.max.y;
          this.onGround = true;
        } else this.pos.y = c.min.y - HEIGHT;
        this.vel.y = 0;
      } else {
        // gradino: se il blocco è basso, ci sali sopra
        const step = c.max.y - this.pos.y;
        if (step > 0 && step <= 0.6) {
          const up = this.pos.clone();
          up.y = c.max.y + 0.001;
          if (this.hits(this.playerBox(up)).length === 0) {
            this.pos.y = up.y;
            continue;
          }
        }
        this.pos[axis] = d > 0 ? c.min[axis] - HALF - 0.001 : c.max[axis] + HALF + 0.001;
      }
    }
  }

  /** Per la modalità prova: ora del giorno (in secondi) e direzione in cui si guarda. */
  preparaProva(ora: number, yaw: number) {
    this.orologio = ora;
    this.yaw = yaw;
    this.facing = yaw + Math.PI;
  }

  private sottoTerra() {
    return this.pos.y < Math.min(...this.terreno.map((t) => t.y)) - 3;
  }

  private respawn() {
    this.pos.copy(this.world.partenza);
    this.vel.set(0, 0, 0);
    toast('💦 Splash! Si riparte dalla piazza', 1800);
  }

  // ───────── ciclo ─────────
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.t += dt;
    this.world.update(this.t);
    if (!this.busy) this.step(dt);
    if (this.cantiere.aperto) {
      this.cantiere.inquadra(this.camera);
      this.player.root.visible = true;
    }
    else this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private step(dt: number) {
    const s = this.s;
    const c = this.controls;
    // telecamera
    this.yaw -= c.look.dx * 0.0065;
    this.pitch = THREE.MathUtils.clamp(this.pitch + c.look.dy * 0.004, 0.08, 1.2);
    c.look.dx = c.look.dy = 0;

    // movimento relativo alla telecamera
    const a = c.axis();
    const speed = has(s, 'stivali') ? 11 : 7.5;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const dir = fwd.multiplyScalar(-a.y).add(right.multiplyScalar(a.x));
    const mag = Math.min(1, dir.length());
    this.vel.x = dir.x * speed;
    this.vel.z = dir.z * speed;
    if (mag > 0.05) {
      const target = Math.atan2(dir.x, dir.z);
      let diff = target - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.facing += diff * Math.min(1, dt * 14);
    }
    if (c.jumpPressed) {
      if (this.onGround) {
        this.vel.y = JUMP_V;
        this.jumpsLeft = has(s, 'doppio-salto') ? 1 : 0;
      } else if (this.jumpsLeft > 0) {
        this.vel.y = JUMP_V * 0.9;
        this.jumpsLeft--;
      }
      c.jumpPressed = false;
    }
    this.vel.y -= GRAVITY * dt;
    this.onGround = false;
    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.z * dt);
    this.moveAxis('y', this.vel.y * dt);
    if (this.sottoTerra()) this.respawn();

    this.player.root.position.copy(this.pos);
    this.player.root.rotation.y = this.facing;
    this.player.animate(dt, mag, this.onGround);
    if (this.passoCombattimento(dt)) return;

    // monete
    for (const coin of this.coins) {
      if (coin.respawn > 0) {
        if (this.t >= coin.respawn) {
          coin.respawn = 0;
        }
        continue;
      }
      if (coin.centro.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1, 0))) < 1.4) {
        coin.respawn = this.t + 60;
        s.coins++;
        // con le prime 15 monete il negozio ha qualcosa da proporre
        if (s.coins === 15) this.aggiornaMissione();
      }
    }
    // mucchi di materiale
    this.world.mucchi.forEach((mucchio, i) => {
      if (this.mucchiPresi[i] > this.t) return;
      mucchio.gruppo.visible = mucchio.pos.distanceTo(this.pos) < 45;
      if (Math.hypot(mucchio.pos.x - this.pos.x, mucchio.pos.z - this.pos.z) >= PRESA || Math.abs(mucchio.pos.y - this.pos.y) >= 1.5) return;
      mucchio.gruppo.visible = false;
      this.mucchiPresi[i] = this.t + RICOMPARSA_MUCCHIO;
      s.materiali[mucchio.materiale] += PEZZI_MUCCHIO;
      toast(`🧱 ${nomeMateriale(mucchio.materiale)} +${PEZZI_MUCCHIO} (ne hai ${s.materiali[mucchio.materiale]})`);
    });
    // oggetti della missione
    const m = corrente(s);
    const vicino = (q: THREE.Vector3) => Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < PRESA && Math.abs(q.y - this.pos.y) < 1.5;
    this.oggetti.forEach((o) => (o.sprite.position.y = o.pos.y + 1.1 + Math.sin(this.t * 3 + o.i) * 0.15));
    const preso = m && this.oggetti.find((o) => vicino(o.pos));
    if (m && preso) {
      prendi(s, m, preso.i);
      const { icona, nome: cosa } = m.missione.oggetto!;
      const tot = daPrendere(m.missione);
      toast(pronta(s, m) ? `${icona} Fatto! Torna da <b>${nomeDi(m)}</b>` : `${icona} ${cosa} (${s.missioni[m.id].presi.length}/${tot})`);
      this.avanza();
    }
    // nascondino
    if (m?.missione.tipo === 'nascondino' && s.missioni[m.id] && !pronta(s, m)) {
      const n = this.world.npcs.find((x) => x.id === m.id)!;
      if (vicino(n.pos)) {
        const st = s.missioni[m.id];
        prendi(s, m, st.presi.length);
        toast(pronta(s, m) ? `🙈 Trovato ancora! Torna da <b>${nomeDi(m)}</b>` : `🙈 Trovato! (${st.presi.length}/${daPrendere(m.missione)}) Ora si nasconde da un'altra parte…`, 3500);
        this.avanza();
      }
    }
    if (this.inMano) this.inMano.position.copy(this.pos).add(new THREE.Vector3(0, 4.3, 0));
    this.passoCorsa();

    // arena del boss
    const b = this.world.boss;
    if (!m && Math.abs(this.pos.y - b.pos.y) < 4 && Math.hypot(this.pos.x - b.pos.x, this.pos.z - b.pos.z) < b.dati.raggio) {
      this.run(() => this.fightBoss());
      return;
    }

    // azione vicina
    const it = this.findInteraction();
    c.setAction(it?.label ?? null);
    if (c.actionPressed) {
      c.actionPressed = false;
      if (it) this.run(it.run);
    }

    // freccia missione
    const tgt = this.bersaglio();
    this.marker.visible = !!tgt;
    if (tgt) {
      this.marker.position.set(tgt.x, tgt.y + 5.8 + Math.sin(this.t * 4) * 0.3, tgt.z);
      this.marker.rotation.y = this.t * 2;
      const ang = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z) - this.yaw;
      this.hud.arrow.style.transform = `rotate(${-ang * (180 / Math.PI) + 90}deg)`;
      this.hud.arrow.style.opacity = Math.hypot(tgt.x - this.pos.x, tgt.z - this.pos.z) < 4 ? '0.3' : '1';
    }

    this.saveClock += dt;
    if (this.saveClock > 5) {
      this.saveClock = 0;
      this.persist();
    }
    this.updateHud();
  }

  private disegnaMonete() {
    const m = new THREE.Matrix4().makeRotationY(this.t * 3);
    const nascosta = new THREE.Matrix4().makeScale(0, 0, 0);
    this.coins.forEach((c, i) => this.moneteMesh.setMatrixAt(i, c.respawn > 0 ? nascosta : m.setPosition(c.centro)));
    this.moneteMesh.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(dt: number) {
    this.world.vista(this.pos);
    this.disegnaMonete();
    const target = this.pos.clone().add(new THREE.Vector3(0, 2, 0));
    const back = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // se un albero o un muro si mette in mezzo, la telecamera si avvicina
    let dist = 11;
    const ray = new THREE.Ray(target, back);
    const hit = new THREE.Vector3();
    for (const b of [...this.world.camBlockers, ...this.cantiere.scatole]) {
      if (b.min.x > target.x + 16 || b.max.x < target.x - 16 || b.min.z > target.z + 16 || b.max.z < target.z - 16) continue;
      if (b.containsPoint(target)) continue;
      if (ray.intersectBox(b, hit)) dist = Math.min(dist, Math.max(0.6, hit.distanceTo(target) - 0.2));
    }
    const want = target.clone().addScaledVector(back, dist);
    want.y = Math.max(want.y, this.pos.y - 0.3);
    // verso un muro ci si avvicina subito (altrimenti ci si guarderebbe dentro), ci si riallontana con calma
    const ora = this.camera.position.distanceTo(target);
    this.camera.position.lerp(want, dist < ora - 0.5 && dist < 10 ? 1 : Math.min(1, dt * 12));
    this.camera.lookAt(target);
    // nei passaggi stretti la telecamera le arriva addosso: lì la si nasconde.
    // Appena colpita o rialzata invece lampeggia (non nei dialoghi): in quel momento nessuno può colpirla.
    const addosso = this.camera.position.distanceTo(target) < 1.6;
    const spenta = !this.busy && this.difesa.protetta > 0 && Math.floor(this.t * 10) % 2 === 1;
    this.player.root.visible = !addosso && !spenta;
    this.sun.position.set(this.pos.x + 25, this.pos.y + 45, this.pos.z + 18);
    this.sun.target.position.copy(this.pos);
  }

  private resize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  persist = () => {
    if (this.chiusa) return;
    this.s.pos = [this.pos.x, this.pos.y + 0.05, this.pos.z];
    saveGame(this.s, this.profiloId);
  };

  destroy() {
    this.chiusa = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.persist);
    this.controls.destroy();
    this.hud.root.remove();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // i telefoni ammettono pochi contesti WebGL
    this.renderer.domElement.remove();
  }
}
