import * as THREE from 'three';
import { Avatar } from './avatar';
import { Controls } from './controls';
import { buildWorld } from './world';
import type { World, Chest, Crystal } from './world';
import { CRYSTALS_NEEDED, FISH_NEEDED, FLOWERS_NEEDED, M, M2, MISSIONS, MISSIONS2, SHELLS_NEEDED, has, raceLimit, saveGame } from './state';
import type { GameState } from './state';
import { el, toast, ui } from '../ui/dom';
import { NOME } from '../config';
import { label } from './world';
import { bossFight, openPause, openShop, quiz, say } from '../ui/menus';

const HALF = 0.4; // mezza larghezza del personaggio
const HEIGHT = 2.4;
const GRAVITY = 32;
const JUMP_V = 11.5;
const REACH = 2.9;

interface Coin { pos: THREE.Vector3; mesh: THREE.Mesh; respawn: number }

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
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
  private coins: Coin[] = [];
  private marker: THREE.Mesh;
  private busy = false;
  private t = 0;
  private saveClock = 0;
  private raf = 0;
  private last = performance.now();
  private hud: { root: HTMLDivElement; coins: HTMLElement; gems: HTMLElement; mission: HTMLElement; arrow: HTMLElement };
  private race: { i: number; start: number; limit: number } | null = null;
  private hiding = false;
  private lampLight: THREE.PointLight | null = null;

  constructor(private s: GameState, private onExit: () => void) {
    const host = document.getElementById('game')!;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x8fd6ff);
    this.scene.fog = new THREE.Fog(0x8fd6ff, 60, 150);
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 400);
    this.scene.add(new THREE.HemisphereLight(0xdff4ff, 0x5a8a4a, 1.4));
    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -32;
    sc.right = sc.top = 32;
    sc.near = 1;
    sc.far = 120;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun, this.sun.target);

    this.world = buildWorld(this.scene);
    this.colliders = [...this.world.colliders];
    this.world.bridge.forEach((b, i) => i < s.bridge && this.addBridge(i));
    if (s.gate >= 3) this.openDoor(true);
    this.world.gate.seals.forEach((m, i) => i < s.gate && this.greenSeal(m));
    this.world.chests.forEach((c) => s.chests.includes(c.id) && this.openLid(c));
    this.world.crystals.forEach((c) => (c.mesh.visible = !s.crystals.includes(c.id)));
    this.world.flowers.forEach((f) => (f.group.visible = !s.flowers.includes(f.id) && !s.flowersDone));
    if (s.lamp) this.lightLamp();
    this.applySouth();

    const coinGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 20);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffcc22, emissive: 0x6a4a00, metalness: 0.6, roughness: 0.3 });
    for (const p of this.world.coins) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.copy(p).add(new THREE.Vector3(0, 1, 0));
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.coins.push({ pos: p, mesh, respawn: 0 });
    }

    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0xffd23c, emissive: 0x806000 }));
    this.marker.rotation.x = Math.PI;
    this.scene.add(this.marker);

    this.player = new Avatar({ skin: 0xf1c39a, shirt: 0xf08a24, pants: 0x2d4a8a, hair: 0x5a3420, shoes: 0xffffff, longHair: true });
    this.player.setHat(s.hat);
    this.scene.add(this.player.root);
    const tag = label(NOME, '#ffd23c', 0.85);
    tag.position.y = 3.25;
    this.player.root.add(tag);
    this.pos = new THREE.Vector3(...s.pos);

    this.controls = new Controls();
    this.hud = this.buildHud();
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.persist);
    this.refreshNpcMarks();
    this.loop();
    if (s.mission === M.TALK) toast(`Ciao ${NOME}! 🕹️ Pollice a sinistra per camminare, a destra per girarti. Vai da <b>Nonna Filomena</b>!`, 5500);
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
    const top = el('div', 'hud3-top');
    top.append(menu, wallet);
    const mbox = el('div', 'mission');
    const arrow = el('span', 'arrow', '➤');
    const mission = el('span');
    mbox.append(arrow, mission);
    root.append(top, mbox);
    ui().appendChild(root);
    return { root, coins, gems, mission, arrow };
  }
  private updateHud() {
    const h = this.hud;
    h.coins.textContent = String(this.s.coins);
    h.gems.textContent = String(this.s.gems);
    const r = this.race;
    const txt = r
      ? `🏁 Anello ${r.i + 1}/${this.world.rings.length} · ⏱️ ${Math.max(0, r.limit - (this.t - r.start)).toFixed(0)} s`
      : this.currentMission().text(this.s);
    if (h.mission.textContent !== txt) h.mission.textContent = txt;
  }

  // ───────── mondo dinamico ─────────
  private addBridge(i: number) {
    const b = this.world.bridge[i];
    if (!b.mesh.parent) this.scene.add(b.mesh);
    if (!this.colliders.includes(b.box)) this.colliders.push(b.box);
  }
  private openDoor(instant = false) {
    const d = this.world.gate.door;
    this.colliders = this.colliders.filter((c) => c !== this.world.gate.box);
    if (instant) d.visible = false;
    else {
      const start = this.t;
      const anim = () => {
        const f = Math.min(1, (this.t - start) / 1.5);
        d.position.y = 3.5 - f * 7.2;
        if (f < 1) requestAnimationFrame(anim);
        else d.visible = false;
      };
      anim();
    }
  }
  private closeDoor() {
    const d = this.world.gate.door;
    d.visible = true;
    d.position.y = 3.5;
    if (!this.colliders.includes(this.world.gate.box)) this.colliders.push(this.world.gate.box);
    this.world.gate.seals.forEach((m) => (m.material = new THREE.MeshStandardMaterial({ color: 0xe0453c, emissive: 0x501010 })));
  }
  private greenSeal(m: THREE.Mesh) {
    m.material = new THREE.MeshStandardMaterial({ color: 0x4ad86a, emissive: 0x106020 });
  }
  private openLid(c: Chest) {
    c.lid.rotation.x = -1.9;
  }
  private currentMission() {
    const s = this.s;
    return s.ch === 2 ? MISSIONS2[Math.min(s.m2, MISSIONS2.length - 1)] : MISSIONS[Math.min(s.mission, MISSIONS.length - 1)];
  }
  private refreshNpcMarks() {
    const s = this.s, m = s.mission, m2 = s.m2;
    const c1 = s.ch === 1, c2 = s.ch === 2;
    const want: Record<string, boolean> = {
      nonna: c1 && (m === M.TALK || (m === M.COINS && s.missionCount >= 10) || (m === M.CAT && s.cat === 1)),
      beppe: c1 && m === M.BRIDGE,
      viola: c1 && m === M.FLOWERS && s.flowers.length >= FLOWERS_NEEDED,
      dino: c1 && m === M.RACE && !this.race,
      guardia: c1 && m === M.GATE,
      gino: s.coins >= 15 && s.owned.length === 0,
      mamma: c2 && m2 === M2.MAMMA,
      emanuele: c2 && m2 === M2.FISH && s.fish === 0,
      neva: c2 && m2 === M2.SHELLS && s.shells.length >= SHELLS_NEEDED,
      samuel: c2 && m2 === M2.HIDE && !this.hiding,
      savio: c2 && m2 === M2.FENCE,
      paolo: c2 && m2 === M2.PARCEL && s.parcel === 0,
      michela: c2 && m2 === M2.PARCEL && s.parcel === 1,
      danilo: c2 && m2 === M2.BALL && s.ball === 1,
      simone: c2 && m2 === M2.BALL && s.ball === 1,
      giorgia: c2 && m2 === M2.TOWER,
      antonino: c2 && m2 === M2.BOSS
    };
    this.world.npcs.forEach((n) => (n.mark.visible = !!want[n.id]));
  }
  private lightLamp() {
    const m = this.world.lamp.material as THREE.MeshStandardMaterial;
    m.color.set(0xfff2a0);
    m.emissive.set(0xffc020);
    if (!this.lampLight) {
      this.lampLight = new THREE.PointLight(0xffd060, 40, 30);
      this.lampLight.position.copy(this.world.lamp.position).add(new THREE.Vector3(0, 1, 0));
      this.scene.add(this.lampLight);
    }
  }

  // ───────── missioni ─────────
  /** Avanza finché la missione corrente è già completata (anche nei giri successivi). */
  private advance() {
    const s = this.s;
    let moved = false;
    if (s.ch === 2) {
      const done2 = (): boolean => {
        switch (s.m2) {
          case M2.MAMMA: return s.southBridge;
          case M2.FISH: return s.fish >= FISH_NEEDED;
          case M2.SHELLS: return s.shellsDone;
          case M2.HIDE: return s.hideDone;
          case M2.FENCE: return s.fence >= 2;
          case M2.PARCEL: return s.parcel >= 2;
          case M2.BALL: return s.ball >= 2;
          case M2.TOWER: return s.beacon;
          default: return false;
        }
      };
      while (done2()) {
        s.m2++;
        moved = true;
      }
    } else {
      const done = (): boolean => {
        switch (s.mission) {
          case M.CHESTS: return s.missionCount >= 2;
          case M.CAT: return s.cat === 2;
          case M.BRIDGE: return s.bridge >= 2;
          case M.FLOWERS: return s.flowersDone;
          case M.CRYSTALS: return s.crystals.length >= CRYSTALS_NEEDED;
          case M.LAMP: return s.lamp;
          case M.RACE: return s.raceDone;
          case M.GATE: return s.gate >= 3;
          default: return false; // TALK, COINS e BOSS si chiudono parlando o combattendo
        }
      };
      while (done()) {
        s.mission++;
        s.missionCount = 0;
        moved = true;
      }
    }
    if (moved) toast(`⭐ Nuova missione: ${this.currentMission().text(s)}`, 4000);
    this.refreshNpcMarks();
    saveGame(s);
  }

  private nearestOf<T extends { pos: THREE.Vector3 }>(list: T[]): THREE.Vector3 | null {
    const p = this.pos;
    return [...list].sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]?.pos ?? null;
  }

  private missionTarget(): THREE.Vector3 | null {
    const s = this.s;
    const t = this.currentMission().target;
    const w = this.world;
    if (s.ch === 2) {
      if (s.m2 > M2.MAMMA && !s.southBridge) return w.points.mamma;
      if (t === 'shell') return s.shells.length >= SHELLS_NEEDED ? w.points.neva : this.nearestOf(w.south.shells.filter((f) => !s.shells.includes(f.id)));
      if (t === 'samuel') return this.hiding ? null : this.samuelPos();
      if (t === 'parcel') return s.parcel === 1 ? w.points.michela : w.points.paolo;
      if (t === 'ball') return s.ball === 1 ? w.points.danilo : w.south.ballHome;
      if (t === 'giorgia') return w.points.towerTop;
    }
    if (t === 'chest') return this.nearestOf(w.chests.filter((c) => !s.chests.includes(c.id)));
    if (t === 'cat') return s.cat === 1 ? w.points.nonna : w.points.catHome;
    if ((t === 'flower' || t === 'crystal') && s.bridge < 2) return w.points.beppe;
    if (t === 'flower') return s.flowers.length >= FLOWERS_NEEDED ? w.points.viola : this.nearestOf(w.flowers.filter((f) => !s.flowers.includes(f.id)));
    if (t === 'crystal') return this.nearestOf(w.crystals.filter((c) => !s.crystals.includes(c.id)));
    if (t === 'lamp') return w.points.lampTop;
    if (t === 'race') return this.race ? w.rings[this.race.i].pos : w.points.dino;
    if (t === 'gate') return w.points.guardia;
    return w.points[t] ?? null;
  }

  // ───────── interazioni ─────────
  private async talkNonna() {
    const s = this.s;
    if (s.mission === M.TALK) {
      await say('👵 Nonna Filomena', `Ciao <b>${NOME}</b>, benvenuta sull'<b>Isola dei Numeri</b>!<br>Il terribile <b>Re Slime</b> si è preso il castello a nord.
        Per arrivarci ti servirà coraggio… e un po' di matematica!<br><br>Intanto raccogli <b>10 monete</b> 🪙 e torna da me.`, ['Ci penso io!']);
      s.mission = M.COINS;
      s.missionCount = 0;
    } else if (s.mission === M.COINS && s.missionCount >= 10) {
      await say('👵 Nonna Filomena', `Brava ${NOME}! Ora vediamo se sai anche contare bene… rispondi a questa e ti dico dove sono i tesori!`, ['Vai!']);
      if (await quiz(s, ['frazioni'], '👵 La domanda di Nonna Filomena')) {
        s.coins += 10;
        s.mission = M.CHESTS;
        s.missionCount = 0;
        await say('👵 Nonna Filomena', 'Perfetto! 🪙 +15<br>Sull\'isola ci sono dei <b>forzieri</b> 📦: si aprono solo a chi risolve il loro problema. Aprine due!', ['Agli ordini!']);
      } else await say('👵 Nonna Filomena', 'Mmm, non proprio. Rileggi la spiegazione e riproviamo quando vuoi!', ['Ok']);
    } else if (s.mission === M.CAT && s.cat === 1) {
      await say('👵 Nonna Filomena', `Briciola! 😻 Grazie ${NOME}, me l'hai riportata! Un'ultima domanda e ti do un regalo speciale…`, ['Vai!']);
      if (await quiz(s, ['frazioni', 'operazioni'], '👵 Il regalo di Nonna Filomena')) {
        s.cat = 2;
        s.coins += 10;
        if (!has(s, 'fiocco')) s.owned.push('fiocco');
        s.hat = 'fiocco';
        this.player.setHat('fiocco');
        await say('👵 Nonna Filomena', 'Ecco il mio <b>fiocco portafortuna</b> 🎀 (puoi toglierlo dal negozio di Gino) e 🪙 +15!<br>Ora vai da Beppe al ponte: ha bisogno di te.', ['Grazie nonna!']);
      } else await say('👵 Nonna Filomena', 'Quasi! Briciola resta con te finché non riprovi 😺', ['Ok']);
    } else {
      const hints: Record<number, string> = {
        [M.COINS]: 'Le monete brillano in giro per il villaggio: passaci sopra!',
        [M.CHESTS]: 'Cerca i forzieri: uno è in cima alla collina, gli altri vicino alla spiaggia e nel bosco.',
        [M.CAT]: 'La mia Briciola è scappata! L\'ho vista salire su una torre di casse dietro la casa viola. Prendila e riportamela!',
        [M.BRIDGE]: 'Beppe è al ponte, verso est. Aiutalo!',
        [M.FLOWERS]: 'Flavia la giardiniera cerca fiori nella foresta oltre il ponte.',
        [M.CRYSTALS]: 'I cristalli sono nella foresta. Alcuni sono in alto, sulle piattaforme colorate!',
        [M.LAMP]: 'Il faro sulla costa a sud-est è spento: sali la scala a chiocciola e accendilo!',
        [M.RACE]: 'Papà ti sfida a una corsa! Lo trovi vicino alla casa bianca.',
        [M.GATE]: 'Il portale del castello è a nord, in fondo al sentiero.',
        [M.BOSS]: 'Il Re Slime ti aspetta nell\'arena del castello. Hai comprato una spada da Gino?'
      };
      await say('👵 Nonna Filomena', hints[s.mission] || `Sei bravissima, ${NOME}!`, ['Grazie!']);
    }
    this.advance();
  }

  private async talkBeppe() {
    const s = this.s;
    if (s.bridge >= 2) return void (await say('🔨 Beppe', 'Il ponte è solido come una roccia! La foresta è tutta tua.', ['Grazie!']));
    if (s.mission < M.BRIDGE) return void (await say('🔨 Beppe', 'Il ponte è crollato… Prima però aiuta Nonna Filomena, poi torna da me!', ['Ok']));
    await say('🔨 Beppe', `Per ricostruire il ponte mi servono i calcoli giusti. Pezzo ${s.bridge + 1} di 2: mi aiuti?`, ['Certo!']);
    if (await quiz(s, ['geometria', 'frazioni'], `🔨 Ponte, pezzo ${s.bridge + 1}/2`)) {
      this.addBridge(s.bridge);
      s.bridge++;
      toast(s.bridge >= 2 ? '🌉 Il ponte è pronto! Vai nella foresta' : '🪵 Primo pezzo costruito! Parla ancora con Beppe');
    } else toast('Il pezzo non si incastra… riprova con Beppe!');
    this.advance();
  }

  private async talkViola() {
    const s = this.s;
    if (s.flowersDone) return void (await say('🌸 Flavia', 'Che profumo! Grazie ancora per i fiori.', ['Prego!']));
    if (s.flowers.length < FLOWERS_NEEDED)
      return void (await say('🌸 Flavia', `Ciao ${NOME}! Sto preparando un mazzo per la festa dell'isola. Mi porti <b>${FLOWERS_NEEDED} fiori</b> 🌸? Sono sparsi nella foresta (ne hai ${s.flowers.length}).`, ['Vado!']));
    await say('🌸 Flavia', 'Meravigliosi! Ora devo dividerli nei vasi… mi aiuti col calcolo?', ['Certo!']);
    if (await quiz(s, ['frazioni'], '🌸 I vasi di Flavia')) {
      s.flowersDone = true;
      s.coins += 10;
      toast('🌸 Mazzo pronto! 🪙 +15');
    } else toast('Il conto dei vasi non torna… riprova con Flavia!');
    this.advance();
  }

  private async lightTheLamp() {
    const s = this.s;
    await say('🗼 Il faro', 'Il faro è spento e le navi non trovano la strada! Per riaccenderlo devi calcolare bene…', ['Accendiamolo!']);
    if (await quiz(s, ['geometria', 'operazioni'], '🔥 Accendi il faro')) {
      s.lamp = true;
      s.coins += 15;
      s.gems++;
      this.lightLamp();
      toast('🔥 Il faro brilla di nuovo! 🪙 +20 💎 +1');
    } else toast('La fiamma si spegne… riprova!');
    this.advance();
  }

  private async talkDino() {
    const s = this.s;
    const limit = raceLimit(s);
    const best = s.raceBest ? ` Il tuo record: <b>${s.raceBest.toFixed(1)} s</b>.` : '';
    const go = await say('🏃 Papà', `Ehi ${NOME}! Scommetto che non mi batti 😎<br>Passa dentro i <b>${this.world.rings.length} anelli</b> 🟡 in ordine in meno di <b>${limit} secondi</b>.${best}<br><small>Segui la freccia gialla!</small>`, ['Pronta, via! 🏁', 'Dopo']);
    if (go !== 0) return;
    this.race = { i: 0, start: this.t, limit };
    this.world.rings.forEach((r) => (r.mesh.visible = true));
    this.refreshNpcMarks();
  }

  private async finishRace(time: number) {
    const s = this.s;
    this.endRace();
    const record = !s.raceBest || time < s.raceBest;
    if (record) s.raceBest = time;
    await say('🏃 Papà', `Incredibile, <b>${time.toFixed(1)} secondi</b>!${record ? ' 🏆 Nuovo record!' : ''}<br>Per la medaglia ti manca solo una domanda veloce…`, ['Vai!']);
    if (await quiz(s, ['veloce'], '🏅 La medaglia di Papà')) {
      if (!s.raceDone) s.coins += 15;
      s.raceDone = true;
      toast('🏅 Medaglia vinta! 🪙 +20');
    } else toast('Niente medaglia per stavolta: rifai la corsa con Papà!');
    this.advance();
  }

  private endRace() {
    this.race = null;
    this.world.rings.forEach((r) => {
      r.mesh.visible = false;
      r.mesh.scale.setScalar(1);
    });
    this.refreshNpcMarks();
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
      if (s.mission === M.CHESTS) s.missionCount++;
    } else toast('🔒 Il forziere resta chiuso… prova di nuovo!');
    this.advance();
  }

  private async talkGuard() {
    const s = this.s;
    if (s.gate >= 3) return void (await say('🛡️ Guardia', `Il portale è aperto. In bocca al lupo col Re Slime, ${NOME}!`, ['Crepi!']));
    if (s.mission < M.GATE) {
      const todo = MISSIONS[s.mission].text(s);
      return void (await say('🛡️ Guardia', `Alt! Il portale ha tre sigilli magici e si apre solo agli eroi dell'isola.<br>Prima finisci le tue missioni (ora: <i>${todo}</i>).`, ['Ok']));
    }
    await say('🛡️ Guardia', `I cristalli brillano… Ora rompi il sigillo ${s.gate + 1} di 3!`, ['Rompilo!']);
    if (await quiz(s, ['veloce'], `🔮 Sigillo ${s.gate + 1}/3`)) {
      this.greenSeal(this.world.gate.seals[s.gate]);
      s.gate++;
      if (s.gate >= 3) {
        this.openDoor();
        toast('🏰 Il portale si apre!');
      } else toast(`🔮 Sigillo spezzato! Ne mancano ${3 - s.gate}`);
    } else toast('Il sigillo resiste… riprova!');
    this.advance();
  }

  private async fightBoss() {
    const s = this.s;
    const win = await bossFight(s, 'slime');
    if (win) {
      s.level++;
      s.bossWins++;
      s.ch = 2;
      s.m2 = M2.MAMMA;
    }
    this.pos.copy(this.world.points.castleSpawn);
    this.vel.set(0, 0, 0);
    this.advance();
  }

  private async fightGolem() {
    const s = this.s;
    const win = await bossFight(s, 'golem');
    if (win) {
      s.level++;
      s.golemWins++;
      // si ricomincia dall'Isola dei Numeri: tornano forzieri, cristalli, fiori, corsa e sigilli
      s.ch = 1;
      s.chests = [];
      s.crystals = [];
      s.flowers = [];
      s.flowersDone = false;
      s.raceDone = false;
      s.gate = 0;
      s.mission = M.CHESTS;
      s.missionCount = 0;
      this.world.chests.forEach((c) => (c.lid.rotation.x = 0));
      this.world.crystals.forEach((c) => (c.mesh.visible = true));
      this.world.flowers.forEach((f) => (f.group.visible = true));
      this.closeDoor();
      // e sull'Isola dei Venti tornano pesci, conchiglie, nascondino, pacco e pallone
      s.m2 = M2.MAMMA;
      s.fish = 0;
      s.shells = [];
      s.shellsDone = false;
      s.hide = 0;
      s.hideDone = false;
      s.parcel = 0;
      s.ball = 0;
      this.applySouth();
    }
    this.pos.copy(this.world.points.southSpawn);
    this.vel.set(0, 0, 0);
    this.advance();
  }

  // ───────── capitolo 2: Isola dei Venti ─────────
  private samuelPos(): THREE.Vector3 {
    const sp = this.world.south.hideSpots;
    const s = this.s;
    if (s.hideDone || (s.hide === 0 && !this.hiding)) return this.world.points.samuel;
    return sp[Math.min(s.hide, 2)];
  }
  private placeSamuel() {
    const n = this.world.npcs.find((x) => x.id === 'samuel')!;
    const p = this.samuelPos();
    n.avatar.root.position.copy(p);
    n.tag.position.set(p.x, p.y + 3.2, p.z);
    n.mark.position.x = p.x;
    n.mark.position.z = p.z;
    n.tag.visible = !this.hiding; // il nome non lo tradisce mentre è nascosto
  }
  private applySouth() {
    const s = this.s, w = this.world.south;
    if (s.southBridge) this.addSouthBridge();
    w.fence.forEach((g, i) => (g.visible = i < s.fence));
    w.shells.forEach((f) => (f.group.visible = !s.shells.includes(f.id) && !s.shellsDone));
    w.parcel.visible = s.parcel < 2;
    if (s.parcel === 0) w.parcel.position.set(9.5, 0.3, 73);
    if (s.ball === 0) w.ball.position.copy(w.ballHome).add(new THREE.Vector3(0, 0.4, 0));
    if (s.ball === 2) w.ball.position.set(22, 0.4, 66);
    const bm = w.beacon.material as THREE.MeshStandardMaterial;
    bm.color.set(s.beacon ? 0xa0f0ff : 0x8a8a9a);
    bm.emissive.set(s.beacon ? 0x40c0ff : 0x000000);
    w.blades.userData.fast = s.beacon;
    this.hiding = !s.hideDone && s.hide > 0 && s.hide < 3;
    this.placeSamuel();
  }
  private addSouthBridge() {
    const b = this.world.south.bridge;
    if (!b.mesh.parent) this.scene.add(b.mesh);
    if (!this.colliders.includes(b.box)) this.colliders.push(b.box);
  }

  private async talkMamma() {
    const s = this.s;
    if (s.ch === 1) {
      return void (await say('👩 Mamma', `Ciao amore! Concentrati sulla tua missione: <i>${this.currentMission().text(s)}</i>.<br>Quando avrai liberato il castello dal Re Slime, ho una sorpresa per te… a sud! 😉`, ['Ok mamma!']));
    }
    if (s.m2 === M2.MAMMA && !s.southBridge) {
      await say('👩 Mamma', `${NOME}, sono fiera di te! 💖<br>Vedi quell'isola a sud? È l'<b>Isola dei Venti</b>: lì vivono i nostri amici e lo zio, e hanno bisogno di aiuto.<br>Per aprire il ponte rispondi a questa…`, ['Vai!']);
      if (await quiz(s, ['frazioni', 'operazioni'], '👩 La domanda della Mamma')) {
        s.southBridge = true;
        this.addSouthBridge();
        s.coins += 10;
        await say('👩 Mamma', 'Brava! Il ponte sud è aperto 🌉 (🪙 +15). Vai a trovare <b>Zio Emanuele</b> sul molo: sta pescando!', ['Ci vado!']);
      } else await say('👩 Mamma', 'Quasi, tesoro! Rileggi la spiegazione e riprova quando vuoi.', ['Ok']);
    } else await say('👩 Mamma', `Ciao ${NOME}! Ora: <i>${this.currentMission().text(s)}</i>. Forza! 💪`, ['Grazie mamma!']);
    this.advance();
  }

  private async fishHere() {
    const s = this.s;
    if (await quiz(s, ['veloce'], `🎣 Pesca ${s.fish + 1}/${FISH_NEEDED}`)) {
      s.fish++;
      this.jumpFish();
      toast(s.fish >= FISH_NEEDED ? '🐟 Tre pesci! Zio Emanuele è felicissimo' : `🐟 Hai pescato un pesce! (${s.fish}/${FISH_NEEDED})`);
      if (s.fish >= FISH_NEEDED) s.coins += 10;
    } else toast('💦 Il pesce è scappato… riprova!');
    this.advance();
  }
  private jumpFish() {
    const f = this.world.south.fish;
    const start = this.t;
    const anim = () => {
      const k = Math.min(1, (this.t - start) / 1.2);
      f.position.set(56 - k * 2, -1 + Math.sin(k * Math.PI) * 3, 80);
      f.rotation.x = -Math.PI / 2 + k * Math.PI;
      if (k < 1) requestAnimationFrame(anim);
      else f.position.y = -2;
    };
    anim();
  }
  private async talkEmanuele() {
    const s = this.s;
    if (s.ch === 2 && s.m2 === M2.FISH)
      return void (await say('🎣 Zio Emanuele', `Ehi ${NOME}! I pesci oggi non abboccano… Vai in fondo al molo e prova tu: per ogni pesce dovrai risolvere un problema. Me ne servono <b>${FISH_NEEDED}</b>!`, ['Ci provo!']));
    await say('🎣 Zio Emanuele', s.fish >= FISH_NEEDED ? 'Che pesca, nipote! Stasera grigliata per tutti 🐟🔥' : `Ciao ${NOME}! Il mare oggi è calmo.`, ['😄']);
  }
  private async talkNeva() {
    const s = this.s;
    if (s.ch !== 2 || s.m2 !== M2.SHELLS || s.shellsDone)
      return void (await say('🐚 Neva', s.shellsDone ? 'La mia collana di conchiglie è bellissima, grazie!' : `Ciao ${NOME}! Che bella giornata di sole ☀️`, ['😊']));
    if (s.shells.length < SHELLS_NEEDED)
      return void (await say('🐚 Neva', `Ciao ${NOME}! Voglio fare una collana: mi porti <b>${SHELLS_NEEDED} conchiglie</b> dalla spiaggia? (ne hai ${s.shells.length})`, ['Vado!']));
    await say('🐚 Neva', 'Sono bellissime! Ora mi aiuti a dividerle per la collana?', ['Certo!']);
    if (await quiz(s, ['frazioni'], '🐚 La collana di Neva')) {
      s.shellsDone = true;
      s.coins += 10;
      toast('🐚 Collana pronta! 🪙 +15');
    } else toast('I conti non tornano… riprova con Neva!');
    this.advance();
  }
  private async talkSamuel() {
    const s = this.s;
    if (s.ch !== 2 || s.m2 !== M2.HIDE || s.hideDone)
      return void (await say('🙈 Samuel', s.hideDone ? 'Sei troppo brava a nascondino! Rivincita la prossima volta 😜' : `Ciao ${NOME}! Dopo giochiamo a nascondino?`, ['Ok!']));
    if (s.hide >= 3) {
      await say('🙈 Samuel', 'Mi hai trovato tre volte! Ultima prova per la vittoria…', ['Vai!']);
      if (await quiz(s, ['veloce'], '🙈 La sfida di Samuel')) {
        s.hideDone = true;
        s.coins += 10;
        this.hiding = false;
        this.placeSamuel();
        toast('🏆 Hai vinto a nascondino! 🪙 +15');
      } else toast('Quasi! Parla di nuovo con Samuel per riprovare');
      this.advance();
      return;
    }
    await say('🙈 Samuel', `Giochiamo a nascondino! Io mi nascondo e tu mi cerchi. Ti do un aiuto: cerca <b>dietro le case, tra gli scogli e nei boschetti</b>. Conta fino a 10… 🙈`, ['1, 2, 3… 10! Arrivo!']);
    this.hiding = true;
    this.placeSamuel();
    this.refreshNpcMarks();
  }
  private async talkSavio() {
    const s = this.s;
    if (s.ch !== 2 || s.m2 !== M2.FENCE)
      return void (await say('🪵 Zio Savio', s.fence >= 2 ? 'Il recinto è perfetto, le galline sono al sicuro! 🐔' : `Ciao ${NOME}! Sto curando il mio orto 🥕`, ['😊']));
    await say('🪵 Zio Savio', `${NOME}, le galline scappano dall'orto! Mi aiuti a fare i calcoli per il recinto? Metà ${s.fence + 1} di 2.`, ['Certo!']);
    if (await quiz(s, ['geometria'], `🪵 Recinto, parte ${s.fence + 1}/2`)) {
      s.fence++;
      this.world.south.fence.forEach((g, i) => (g.visible = i < s.fence));
      toast(s.fence >= 2 ? '🪵 Recinto finito! Grazie dallo zio' : '🪵 Prima metà del recinto montata!');
      if (s.fence >= 2) s.coins += 10;
    } else toast('Le misure non tornano… riprova con Zio Savio!');
    this.advance();
  }
  private async talkPaolo() {
    const s = this.s;
    if (s.ch === 2 && s.m2 === M2.PARCEL && s.parcel === 0) {
      await say('📦 Zio Paolo', `Ciao ${NOME}! Mi fai un favore? Porta questo pacco a <b>Michela</b>, abita nella casa rosa vicino alla torre.`, ['Lo porto io!']);
      s.parcel = 1;
      this.refreshNpcMarks();
      return;
    }
    await say('📦 Zio Paolo', s.parcel === 1 ? 'Michela abita nella casa rosa a ovest! 🏠' : `Grazie ancora, ${NOME}!`, ['Ok!']);
  }
  private async talkMichela() {
    const s = this.s;
    if (s.ch === 2 && s.m2 === M2.PARCEL && s.parcel === 1) {
      await say('🎁 Michela', 'Il pacco di Zio Paolo! Dentro ci sono… dei biscotti 🍪 Ma prima di dividerli facciamo un conto:', ['Vai!']);
      if (await quiz(s, ['frazioni', 'operazioni'], '🎁 I biscotti di Michela')) {
        s.parcel = 2;
        s.coins += 10;
        this.world.south.parcel.visible = false;
        toast('🍪 Consegna completata! 🪙 +15');
      } else toast('Uffa, il conto non torna… riprova con Michela!');
      this.advance();
      return;
    }
    await say('🎁 Michela', `Ciao ${NOME}! Che bello vederti sull'Isola dei Venti 🌬️`, ['😊']);
  }
  private async talkKids(who: string) {
    const s = this.s;
    const name = who === 'danilo' ? 'Danilo' : 'Simone';
    if (s.ch === 2 && s.m2 === M2.BALL && s.ball === 1) {
      await say(`⚽ ${name}`, 'Il nostro pallone! Grazie! Prima di ripartire con la partita… una domanda da campioni:', ['Vai!']);
      if (await quiz(s, ['geometria', 'veloce'], '⚽ La sfida del campo')) {
        s.ball = 2;
        s.coins += 10;
        this.world.south.ball.position.set(22, 0.4, 66);
        toast('⚽ Pallone riconsegnato! 🪙 +15');
      } else toast('Palo! Riprova con Danilo o Simone');
      this.advance();
      return;
    }
    if (s.ch === 2 && s.m2 === M2.BALL)
      return void (await say(`⚽ ${name}`, `${NOME}! Abbiamo tirato troppo forte e il pallone è finito in cima alle <b>rocce</b> vicino al campo! Ce lo riprendi? Devi saltare da una roccia all'altra.`, ['Ci penso io!']));
    await say(`⚽ ${name}`, `Ciao ${NOME}! Giochi con noi dopo? ⚽`, ['Certo!']);
  }
  private async talkGiorgia() {
    const s = this.s;
    if (s.ch === 2 && s.m2 === M2.TOWER && !s.beacon) {
      await say('🌬️ Giorgia Missuri', `Sei arrivata fin quassù, ${NOME}! 🌬️ Il faro del vento si è spento: per riaccenderlo serve il calcolo giusto…`, ['Vai!']);
      if (await quiz(s, ['operazioni', 'geometria'], '🌬️ Il faro del vento')) {
        s.beacon = true;
        s.coins += 15;
        s.gems++;
        this.applySouth();
        toast('🌬️ Il faro del vento brilla! 🪙 +20 💎 +1');
      } else toast('Il vento soffia via la fiamma… riprova!');
      this.advance();
      return;
    }
    await say('🌬️ Giorgia Missuri', `Da quassù si vede tutta l'isola! 🏝️`, ['Che bello!']);
  }
  private async talkAntonino() {
    const s = this.s;
    if (s.ch === 2 && s.m2 === M2.BOSS) {
      const go = await say('🛡️ Antonino', `${NOME}, hai aiutato tutta l'isola! Ma il <b>Golem di Pietra</b> si è svegliato nell'arena… Sei pronta ad affrontarlo?`, ['Sono pronta! ⚔️', 'Non ancora']);
      if (go === 0) await this.fightGolem();
      return;
    }
    await say('🛡️ Antonino', s.ch === 2 ? `Ciao ${NOME}! Prima aiuta gli amici dell'isola, poi ti porterò dal Golem.` : `Ciao ${NOME}!`, ['Ok!']);
  }

  private findInteraction(): { label: string; run: () => Promise<void> } | null {
    const p = this.pos;
    const near = (q: THREE.Vector3) => Math.hypot(q.x - p.x, q.z - p.z) < REACH && Math.abs(q.y - p.y) < 2.5;
    for (const n of this.world.npcs) {
      if (!near(n.id === 'samuel' ? this.samuelPos() : n.pos)) continue;
      if (n.id === 'nonna') return { label: '💬 Parla', run: () => this.talkNonna() };
      if (n.id === 'beppe') return { label: '💬 Parla', run: () => this.talkBeppe() };
      if (n.id === 'viola') return { label: '💬 Parla', run: () => this.talkViola() };
      if (n.id === 'dino') return this.race ? null : { label: '🏁 Sfida', run: () => this.talkDino() };
      if (n.id === 'guardia') return { label: '💬 Parla', run: () => this.talkGuard() };
      if (n.id === 'gino') return { label: '🛒 Negozio', run: () => openShop(this.s, () => this.player.setHat(this.s.hat)) };
      if (n.id === 'mamma') return { label: '💬 Parla', run: () => this.talkMamma() };
      if (n.id === 'emanuele') return { label: '💬 Parla', run: () => this.talkEmanuele() };
      if (n.id === 'neva') return { label: '💬 Parla', run: () => this.talkNeva() };
      if (n.id === 'samuel' && !this.hiding) return { label: '💬 Parla', run: () => this.talkSamuel() };
      if (n.id === 'savio') return { label: '💬 Parla', run: () => this.talkSavio() };
      if (n.id === 'paolo') return { label: '💬 Parla', run: () => this.talkPaolo() };
      if (n.id === 'michela') return { label: '💬 Parla', run: () => this.talkMichela() };
      if (n.id === 'danilo' || n.id === 'simone') return { label: '💬 Parla', run: () => this.talkKids(n.id) };
      if (n.id === 'giorgia') return { label: '💬 Parla', run: () => this.talkGiorgia() };
      if (n.id === 'antonino') return { label: '💬 Parla', run: () => this.talkAntonino() };
    }
    const s2 = this.s.ch === 2;
    if (s2 && this.s.m2 === M2.FISH && this.s.fish < FISH_NEEDED && near(this.world.south.fishSpot)) return { label: '🎣 Pesca', run: () => this.fishHere() };
    for (const c of this.world.chests) if (!this.s.chests.includes(c.id) && near(c.pos)) return { label: '📦 Apri', run: () => this.openChest(c) };
    if (!this.s.lamp && near(this.world.points.lampTop)) return { label: '🔥 Accendi', run: () => this.lightTheLamp() };
    if (this.s.gate < 3 && Math.hypot(p.x, p.z + 38) < 4) return { label: '🔮 Sigilli', run: () => this.talkGuard() };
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
    return this.colliders.filter((c) => c.intersectsBox(box) && c.max.y - box.min.y > 0.001 && box.max.y - c.min.y > 0.001);
  }
  private moveAxis(axis: 'x' | 'y' | 'z', d: number) {
    if (d === 0) return;
    this.pos[axis] += d;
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

  private respawn() {
    const pts = [this.world.points.spawn, this.world.points.forestSpawn, this.world.points.castleSpawn, this.world.points.southSpawn];
    pts.sort((a, b) => a.distanceTo(this.pos) - b.distanceTo(this.pos));
    this.pos.copy(pts[0]).add(new THREE.Vector3(0, 0.5, 0));
    this.vel.set(0, 0, 0);
    toast('💦 Splash! Niente nuoto per ora…', 1800);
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
    this.updateCamera(dt);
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
    if (this.pos.y < -5) this.respawn();

    this.player.root.position.copy(this.pos);
    this.player.root.rotation.y = this.facing;
    this.player.animate(dt, mag, this.onGround);

    // monete
    for (const coin of this.coins) {
      if (coin.respawn > 0) {
        if (this.t >= coin.respawn) {
          coin.respawn = 0;
          coin.mesh.visible = true;
        }
        continue;
      }
      coin.mesh.rotation.y = this.t * 3;
      if (coin.mesh.position.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1, 0))) < 1.4) {
        coin.mesh.visible = false;
        coin.respawn = this.t + 60;
        s.coins++;
        if (s.mission === M.COINS) {
          s.missionCount++;
          if (s.missionCount === 10) {
            toast('🪙 10 monete! Torna da <b>Nonna Filomena</b>', 3500);
            this.refreshNpcMarks();
          }
        }
      }
    }
    // cristalli
    for (const cr of this.world.crystals as Crystal[]) {
      if (!cr.mesh.visible) continue;
      if (cr.mesh.position.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1, 0))) < 1.6) {
        cr.mesh.visible = false;
        s.crystals.push(cr.id);
        toast(`💠 Cristallo trovato! (${s.crystals.length}/${CRYSTALS_NEEDED})`);
        this.advance();
      }
    }
    // gatto: si prende passandoci vicino, poi ti segue
    const cat = this.world.cat;
    if (s.cat === 0) {
      cat.position.copy(this.world.points.catHome);
      cat.rotation.y = Math.sin(this.t * 0.7) * 0.8;
      if (s.mission === M.CAT && cat.position.distanceTo(this.pos) < 2.2) {
        s.cat = 1;
        toast('😺 Hai preso Briciola! Riportala da <b>Nonna Filomena</b>', 3500);
        this.refreshNpcMarks();
      }
    } else if (s.cat === 1) {
      const behind = this.pos.clone().add(new THREE.Vector3(-Math.sin(this.facing) * 1.6, 0, -Math.cos(this.facing) * 1.6));
      cat.position.lerp(behind, Math.min(1, dt * 5));
      cat.position.y = this.pos.y;
      cat.rotation.y = this.facing;
    } else {
      cat.position.set(-5.2, 0, 4.6);
      cat.rotation.y = Math.PI * 0.2;
    }
    // fiori
    if (!s.flowersDone)
      for (const f of this.world.flowers) {
        if (!f.group.visible) continue;
        if (Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) < 1.5 && Math.abs(f.pos.y - this.pos.y) < 2) {
          f.group.visible = false;
          s.flowers.push(f.id);
          toast(s.flowers.length >= FLOWERS_NEEDED ? '🌸 Tutti i fiori! Portali a <b>Flavia</b>' : `🌸 Fiore raccolto (${s.flowers.length}/${FLOWERS_NEEDED})`);
          this.refreshNpcMarks();
        }
      }
    // corsa ad anelli
    if (this.race) {
      const r = this.race;
      const elapsed = this.t - r.start;
      this.world.rings.forEach((ring, i) => {
        ring.mesh.visible = i >= r.i;
        ring.mesh.scale.setScalar(i === r.i ? 1.25 + Math.sin(this.t * 6) * 0.08 : 0.7);
      });
      if (this.world.rings[r.i].mesh.position.distanceTo(this.pos.clone().add(new THREE.Vector3(0, 1.2, 0))) < 2.4) {
        r.i++;
        if (r.i >= this.world.rings.length) {
          this.run(() => this.finishRace(elapsed));
          return;
        }
      } else if (elapsed > r.limit) {
        this.endRace();
        toast('⏱️ Tempo scaduto! Riprova parlando con Papà', 3500);
      }
    }
    // capitolo 2: conchiglie, nascondino, pacco e pallone
    if (s.ch === 2) {
      const so = this.world.south;
      if (s.m2 === M2.SHELLS && !s.shellsDone)
        for (const f of so.shells) {
          if (!f.group.visible) continue;
          if (Math.hypot(f.pos.x - this.pos.x, f.pos.z - this.pos.z) < 1.6 && Math.abs(f.pos.y - this.pos.y) < 2) {
            f.group.visible = false;
            s.shells.push(f.id);
            toast(s.shells.length >= SHELLS_NEEDED ? '🐚 Tutte le conchiglie! Portale a <b>Neva</b>' : `🐚 Conchiglia trovata (${s.shells.length}/${SHELLS_NEEDED})`);
            this.refreshNpcMarks();
          }
        }
      if (this.hiding && s.hide < 3 && this.samuelPos().distanceTo(this.pos) < 2.6) {
        s.hide++;
        if (s.hide >= 3) {
          this.hiding = false;
          toast('🙈 Trovato di nuovo! Parla con Samuel per la sfida finale', 3500);
        } else toast(`🙈 Trovato! (${s.hide}/3) Ora mi nascondo da un'altra parte…`, 3000);
        this.placeSamuel();
        this.refreshNpcMarks();
        saveGame(s);
      }
      if (s.parcel === 1) {
        so.parcel.position.copy(this.pos).add(new THREE.Vector3(0, 3.05, 0));
        so.parcel.rotation.y = this.facing;
      }
      if (s.m2 === M2.BALL && s.ball === 0 && so.ballHome.distanceTo(this.pos) < 1.8) {
        s.ball = 1;
        toast('⚽ Preso il pallone! Riportalo a <b>Danilo e Simone</b>', 3500);
        this.refreshNpcMarks();
      }
      if (s.ball === 1) so.ball.position.copy(this.pos).add(new THREE.Vector3(Math.sin(this.facing) * 0.9, 1.3, Math.cos(this.facing) * 0.9));
    }
    // arena del boss
    if (s.ch === 1 && s.mission === M.BOSS && Math.hypot(this.pos.x - this.world.points.arena.x, this.pos.z - this.world.points.arena.z) < 6.5) {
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
    const tgt = this.missionTarget();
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

  private updateCamera(dt: number) {
    const target = this.pos.clone().add(new THREE.Vector3(0, 2, 0));
    const back = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // se un albero o un muro si mette in mezzo, la telecamera si avvicina
    let dist = 11;
    const ray = new THREE.Ray(target, back);
    const hit = new THREE.Vector3();
    for (const b of this.world.camBlockers) {
      if (Math.abs(b.min.x - target.x) > 16 && Math.abs(b.max.x - target.x) > 16) continue;
      if (Math.abs(b.min.z - target.z) > 16 && Math.abs(b.max.z - target.z) > 16) continue;
      if (b.containsPoint(target)) continue;
      if (ray.intersectBox(b, hit)) dist = Math.min(dist, Math.max(2.2, hit.distanceTo(target) - 0.4));
    }
    const want = target.clone().addScaledVector(back, dist);
    want.y = Math.max(want.y, -0.3);
    this.camera.position.lerp(want, Math.min(1, dt * 12));
    this.camera.lookAt(target);
    this.sun.position.set(this.pos.x + 25, 45, this.pos.z + 18);
    this.sun.target.position.copy(this.pos);
  }

  private resize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  persist = () => {
    this.s.pos = [this.pos.x, this.pos.y + 0.05, this.pos.z];
    saveGame(this.s);
  };

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.persist);
    this.controls.destroy();
    this.hud.root.remove();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
