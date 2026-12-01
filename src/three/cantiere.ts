import * as THREE from 'three';
import { LATO, MATERIALI, MAX_BLOCCHI, annulla, cellaDa, cellaToccata, metti, nomeMateriale, togli } from '../costruzione';
import type { Cella, MaterialeId, Mossa } from '../costruzione';
import { luogoDelTerreno } from '../contenuti/mondo';
import { negoziante } from '../missioni';
import { button, el, toast, ui } from '../ui/dom';
import { iconaMateriale, materiale3d } from './materiali';
import type { GameState } from './state';

/** oltre questo spostamento (in pixel) non è più un tocco ma un trascinamento */
const SOGLIA_TOCCO = 10;

/**
 * Il terreno personale: disegna la costruzione e gestisce la modalità per costruire.
 * Un tocco mette (o toglie) un blocco, un dito che trascina gira la vista,
 * due dita la spostano e la avvicinano. Col mouse: clic, trascinamento e rotella.
 */
export class Cantiere {
  /** collisioni della costruzione */
  scatole: THREE.Box3[] = [];
  aperto = false;
  readonly ingresso: THREE.Vector3;
  private readonly terreno = luogoDelTerreno().terreno;
  private readonly centro: THREE.Vector3;
  private readonly angolo: THREE.Vector3;
  private readonly meshes: Record<MaterialeId, THREE.InstancedMesh>;
  private readonly griglia: THREE.GridHelper;
  // vista
  private yaw = -0.6;
  private pitch = 0.75;
  private dist = 30;
  private readonly sposta = new THREE.Vector3();
  private chiudi: (() => void) | null = null;

  constructor(scene: THREE.Scene, private s: GameState) {
    const l = luogoDelTerreno();
    const t = this.terreno;
    const lato = t.celle * LATO;
    this.centro = new THREE.Vector3(l.pos[0] + t.x, 0, l.pos[1] + t.z);
    this.angolo = this.centro.clone().add(new THREE.Vector3(-lato / 2, 0, -lato / 2));
    this.ingresso = new THREE.Vector3(l.pos[0] + t.ingresso.x, 0, l.pos[1] + t.ingresso.z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(lato + 0.6, 0.2, lato + 0.6), new THREE.MeshStandardMaterial({ color: 0xb98a5a, roughness: 0.9 }));
    base.position.copy(this.centro).setY(0.1);
    const prato = new THREE.Mesh(new THREE.BoxGeometry(lato, 0.04, lato), new THREE.MeshStandardMaterial({ color: 0xa8dc7c, roughness: 0.9 }));
    prato.position.copy(this.centro).setY(0.21);
    base.receiveShadow = prato.receiveShadow = true;
    this.griglia = new THREE.GridHelper(lato, t.celle, 0xffffff, 0xffffff);
    this.griglia.position.copy(this.centro).setY(0.26);
    this.griglia.visible = false;
    scene.add(base, prato, this.griglia);

    const cubo = new THREE.BoxGeometry(LATO, LATO, LATO);
    this.meshes = {} as Record<MaterialeId, THREE.InstancedMesh>;
    for (const { id } of MATERIALI) {
      const m = new THREE.InstancedMesh(cubo, materiale3d(id), MAX_BLOCCHI);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false;
      scene.add(m);
      this.meshes[id] = m;
    }
    this.ridisegna();
  }

  /** Il personaggio è sul terreno o lì accanto? */
  vicino(p: THREE.Vector3): boolean {
    const r = (this.terreno.celle * LATO) / 2 + 7;
    return Math.abs(p.x - this.centro.x) < r && Math.abs(p.z - this.centro.z) < r;
  }

  private ridisegna() {
    const quanti: Record<MaterialeId, number> = { legno: 0, pietra: 0, mattoni: 0 };
    const m4 = new THREE.Matrix4();
    this.scatole = [];
    for (const [k, m] of Object.entries(this.s.costruzione)) {
      const [x, y, z] = cellaDa(k);
      const min = this.angolo.clone().add(new THREE.Vector3(x * LATO, y * LATO, z * LATO));
      const max = min.clone().addScalar(LATO);
      this.scatole.push(new THREE.Box3(min, max));
      m4.makeTranslation(min.x + LATO / 2, min.y + LATO / 2, min.z + LATO / 2);
      this.meshes[m].setMatrixAt(quanti[m]++, m4);
    }
    for (const { id } of MATERIALI) {
      this.meshes[id].count = quanti[id];
      this.meshes[id].instanceMatrix.needsUpdate = true;
    }
  }

  /** La telecamera mentre si costruisce: gira intorno al terreno. */
  inquadra(camera: THREE.PerspectiveCamera) {
    const guarda = this.centro.clone().add(this.sposta).setY(2);
    const r = Math.cos(this.pitch) * this.dist;
    camera.position.set(guarda.x + Math.sin(this.yaw) * r, guarda.y + Math.sin(this.pitch) * this.dist, guarda.z + Math.cos(this.yaw) * r);
    camera.lookAt(guarda);
    camera.updateMatrixWorld();
  }

  /** Apre la modalità costruzione; si risolve quando si tocca "Fine". `salva` viene chiamata a ogni modifica. */
  apri(camera: THREE.PerspectiveCamera, salva: () => void): Promise<void> {
    return new Promise((fine) => {
      const { s } = this;
      const g = this.terreno;
      let scelto: MaterialeId | 'togli' = MATERIALI.find((m) => s.materiali[m.id] > 0)?.id ?? 'legno';
      const mosse: Mossa[] = [];
      this.aperto = true;
      this.griglia.visible = true;
      this.sposta.set(0, 0, 0);
      this.dist = camera.aspect < 1 ? 50 : 28;
      ui().classList.add('costruendo');

      // ── pulsanti
      const root = el('div', 'cantiere');
      const area = el('div', 'cantiere-area');
      const aiuto = el('div', 'cantiere-aiuto');
      const barra = el('div', 'cantiere-barra');
      root.append(area, aiuto, barra);
      ui().appendChild(root);

      const scelte = el('div', 'cantiere-riga');
      const bottoni = MATERIALI.map(({ id, nome }) => {
        const b = el('button', 'pezzo', `<img src="${iconaMateriale(id)}" alt=""><span>${nome}</span><b></b>`);
        b.addEventListener('click', () => {
          scelto = id;
          aggiorna();
        });
        scelte.appendChild(b);
        return { id, b, conto: b.querySelector('b')! };
      });
      const bTogli = el('button', 'pezzo', '<i>🧹</i><span>Togli</span>');
      bTogli.addEventListener('click', () => {
        scelto = 'togli';
        aggiorna();
      });
      scelte.appendChild(bTogli);

      const azioni = el('div', 'cantiere-riga');
      const bAnnulla = button('↩️ Annulla', 'alt', () => {
        const m = mosse.pop();
        if (!m) return;
        annulla(s, g, m);
        cambiato();
      });
      const zoom = (f: number) => (this.dist = THREE.MathUtils.clamp(this.dist * f, 10, 60));
      azioni.append(bAnnulla, button('−', 'alt piccolo', () => zoom(1.2)), button('+', 'alt piccolo', () => zoom(1 / 1.2)), button('✔ Fine', '', () => this.chiudi?.()));
      barra.append(scelte, azioni);

      const aggiorna = () => {
        for (const { id, b, conto } of bottoni) {
          conto.textContent = String(s.materiali[id]);
          b.classList.toggle('scelto', scelto === id);
          b.classList.toggle('vuoto', s.materiali[id] === 0);
        }
        bTogli.classList.toggle('scelto', scelto === 'togli');
        bAnnulla.disabled = mosse.length === 0;
        aiuto.innerHTML = `${scelto === 'togli' ? 'Tocca un blocco per <b>toglierlo</b>' : 'Tocca per <b>mettere</b> un blocco'} · trascina per girare · due dita per spostarti<br><small>${Object.keys(s.costruzione).length}/${MAX_BLOCCHI} blocchi</small>`;
      };
      const cambiato = () => {
        this.ridisegna();
        aggiorna();
        salva();
      };

      // ── tocco su una cella
      const tocca = (px: number, py: number) => {
        const r = area.getBoundingClientRect();
        this.inquadra(camera);
        const raggio = new THREE.Raycaster();
        raggio.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), camera);
        const o = raggio.ray.origin.clone().sub(this.angolo).divideScalar(LATO);
        const t = cellaToccata(o.toArray() as Cella, raggio.ray.direction.toArray() as Cella, g, s.costruzione);
        if (scelto === 'togli') {
          const m = t?.colpita && togli(s, t.colpita);
          if (!m) return;
          mosse.push({ tipo: 'tolto', cella: t!.colpita!, materiale: m });
          cambiato();
          return;
        }
        if (!t) return;
        if (!t.davanti) return toast('Qui finisce il tuo terreno', 1500);
        const esito = metti(s, g, t.davanti, scelto);
        if (esito === 'ok') {
          mosse.push({ tipo: 'messo', cella: t.davanti, materiale: scelto });
          cambiato();
        } else if (esito === 'finito') toast(`${nomeMateriale(scelto)}: non ne hai più! Cercalo in città o compralo da <b>${negoziante()}</b>`, 3000);
        else if (esito === 'pieno') toast(`Hai già usato ${MAX_BLOCCHI} blocchi: togline qualcuno per continuare`, 3000);
      };

      // ── dita e mouse
      const dita = new Map<number, { x: number; y: number }>();
      let tocco: { x: number; y: number } | null = null;
      const coppia = () => {
        const [a, b] = [...dita.values()];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
      };
      area.addEventListener('pointerdown', (e) => {
        area.setPointerCapture(e.pointerId);
        dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
        // con il secondo dito non è più un tocco, nemmeno quando se ne alza uno
        tocco = dita.size === 1 ? { x: e.clientX, y: e.clientY } : null;
      });
      area.addEventListener('pointermove', (e) => {
        const p = dita.get(e.pointerId);
        if (!p) return;
        if (dita.size === 2) {
          const prima = coppia();
          p.x = e.clientX;
          p.y = e.clientY;
          const dopo = coppia();
          zoom(prima.d / dopo.d);
          const k = this.dist * 0.0018;
          const dx = (dopo.x - prima.x) * k, dy = (dopo.y - prima.y) * k;
          const max = (g.celle * LATO) / 2;
          this.sposta.x = THREE.MathUtils.clamp(this.sposta.x - dx * Math.cos(this.yaw) - dy * Math.sin(this.yaw), -max, max);
          this.sposta.z = THREE.MathUtils.clamp(this.sposta.z + dx * Math.sin(this.yaw) - dy * Math.cos(this.yaw), -max, max);
          return;
        }
        if (tocco) {
          if (Math.hypot(e.clientX - tocco.x, e.clientY - tocco.y) < SOGLIA_TOCCO) return;
          tocco = null; // da qui è un trascinamento, senza scatti rispetto a dove si era
          p.x = e.clientX;
          p.y = e.clientY;
        }
        this.yaw -= (e.clientX - p.x) * 0.008;
        this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - p.y) * 0.006, 0.15, 1.5);
        p.x = e.clientX;
        p.y = e.clientY;
      });
      area.addEventListener('pointerup', (e) => {
        dita.delete(e.pointerId);
        if (tocco && dita.size === 0) tocca(e.clientX, e.clientY);
        tocco = null;
      });
      area.addEventListener('pointercancel', (e) => {
        dita.delete(e.pointerId);
        tocco = null;
      });
      area.addEventListener('wheel', (e) => zoom(e.deltaY > 0 ? 1.1 : 1 / 1.1), { passive: true });

      this.chiudi = () => {
        this.chiudi = null;
        this.aperto = false;
        this.griglia.visible = false;
        ui().classList.remove('costruendo');
        root.remove();
        fine();
      };
      aggiorna();
    });
  }
}
