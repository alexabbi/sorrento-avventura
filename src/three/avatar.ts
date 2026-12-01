import * as THREE from 'three';

export interface AvatarLook {
  skin: number;
  shirt: number;
  pants: number;
  hair: number;
  shoes?: number;
  longHair?: boolean;
}

const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.05 });

let faceTex: THREE.CanvasTexture | null = null;
function face(): THREE.CanvasTexture {
  if (faceTex) return faceTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  // sfondo bianco opaco: moltiplicato per il colore della pelle dà la pelle (trasparente = nero)
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#1d1d24';
  g.fillRect(18, 22, 8, 12);
  g.fillRect(38, 22, 8, 12);
  g.fillStyle = '#fff';
  g.fillRect(20, 24, 3, 3);
  g.fillRect(40, 24, 3, 3);
  g.strokeStyle = '#1d1d24';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(32, 38, 11, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  g.fillStyle = 'rgba(255,120,120,.45)';
  g.fillRect(10, 38, 8, 5);
  g.fillRect(46, 38, 8, 5);
  faceTex = new THREE.CanvasTexture(c);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.magFilter = THREE.NearestFilter;
  return faceTex;
}

function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.castShadow = true;
  return mesh;
}

/** Personaggio a blocchi con gambe e braccia che oscillano camminando. */
export class Avatar {
  root = new THREE.Group();
  private body = new THREE.Group();
  private legL: THREE.Group;
  private legR: THREE.Group;
  private armL: THREE.Group;
  private armR: THREE.Group;
  private hatSlot = new THREE.Group();
  private phase = 0;
  private arma = new THREE.Group();
  private scudo = new THREE.Group();
  /** secondi che mancano alla fine del colpo */
  private colpo = 0;

  constructor(look: AvatarLook) {
    this.root.add(this.body);
    const skin = mat(look.skin), shirt = mat(look.shirt), pants = mat(look.pants), hair = mat(look.hair);
    const shoes = mat(look.shoes ?? 0x2a2a30);

    const limb = (x: number, y: number, len: number, m: THREE.Material, foot?: THREE.Material) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const part = box(0.42, len, 0.42, m);
      part.position.y = -len / 2;
      g.add(part);
      if (foot) {
        const f = box(0.44, 0.18, 0.5, foot);
        f.position.set(0, -len + 0.09, 0.03);
        g.add(f);
      }
      this.body.add(g);
      return g;
    };
    this.legL = limb(-0.22, 0.85, 0.85, pants, shoes);
    this.legR = limb(0.22, 0.85, 0.85, pants, shoes);
    const torso = box(0.9, 0.85, 0.48, shirt);
    torso.position.y = 1.27;
    this.body.add(torso);
    this.armL = limb(-0.66, 1.66, 0.8, shirt);
    this.armR = limb(0.66, 1.66, 0.8, shirt);
    // mani
    for (const a of [this.armL, this.armR]) {
      const h = box(0.4, 0.18, 0.4, skin);
      h.position.y = -0.88;
      a.add(h);
    }
    const faceMat = new THREE.MeshStandardMaterial({ map: face(), color: look.skin, roughness: 0.6 });
    // il viso è un foglio sottile davanti alla testa: con un materiale per lato la testa costerebbe 6 disegni
    const head = box(0.72, 0.72, 0.72, skin);
    head.position.y = 2.07;
    const viso = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), faceMat);
    viso.position.set(0, 2.07, 0.365);
    this.body.add(head, viso);
    const top = box(0.78, 0.22, 0.78, hair);
    top.position.set(0, 2.47, -0.02);
    this.body.add(top);
    const back = box(0.78, 0.6, 0.2, hair);
    back.position.set(0, 2.15, -0.32);
    this.body.add(back);
    if (look.longHair) {
      const tail = box(0.3, 0.7, 0.22, hair);
      tail.position.set(0, 1.85, -0.5);
      this.body.add(tail);
    }
    this.arma.position.set(0, -0.9, 0.2);
    this.armR.add(this.arma);
    this.scudo.position.set(-0.28, -0.6, 0.1);
    this.armL.add(this.scudo);
    this.hatSlot.position.y = 2.58;
    this.body.add(this.hatSlot);
  }

  /** speed 0..1, onGround: anima camminata o posa di salto */
  animate(dt: number, speed: number, onGround: boolean) {
    if (!onGround) {
      this.legL.rotation.x = 0.5;
      this.legR.rotation.x = -0.3;
      this.armL.rotation.x = this.armR.rotation.x = -2.6;
      return;
    }
    this.phase += dt * 11 * Math.max(speed, 0.001);
    const a = Math.sin(this.phase) * 0.9 * speed;
    this.legL.rotation.x = a;
    this.legR.rotation.x = -a;
    this.armL.rotation.x = -a;
    this.armR.rotation.x = a;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.08 * speed;
  }

  /** Fa vedere l'attacco: il braccio destro scatta in avanti. Va chiamata dopo animate(). */
  fendente(dt: number, via = false) {
    if (via) this.colpo = 0.28;
    if (this.colpo <= 0) return;
    this.colpo = Math.max(0, this.colpo - dt);
    this.armR.rotation.x = -2.6 + (1 - this.colpo / 0.28) * 2.2;
  }

  /** Mostra l'equipaggiamento: id degli oggetti del negozio, null = niente. */
  impugna(spada: string | null, scudo: string | null) {
    const pezzo = (g: THREE.Group, w: number, h: number, d: number, c: number, x = 0, y = 0, z = 0) => {
      const b = box(w, h, d, mat(c));
      b.position.set(x, y, z);
      g.add(b);
    };
    this.arma.clear();
    this.scudo.clear();
    if (spada) {
      const lama = spada === 'spada-diamante' ? 0x5ae2f0 : spada === 'spada-ferro' ? 0xd0d4dc : 0xc08a50;
      pezzo(this.arma, 0.14, 0.14, 0.4, 0x5a3a20);
      pezzo(this.arma, 0.55, 0.14, 0.12, 0xffc928, 0, 0, 0.22);
      pezzo(this.arma, 0.2, 0.1, 1.2, lama, 0, 0, 0.88);
    }
    if (scudo) {
      pezzo(this.scudo, 0.14, 1, 0.85, scudo === 'scudo-ferro' ? 0xb0b6c2 : 0x9a6233);
      pezzo(this.scudo, 0.18, 0.35, 0.35, 0xffc928);
    }
  }

  wave(t: number) {
    this.armR.rotation.x = -2.8;
    this.armR.rotation.z = 0.3 + Math.sin(t * 6) * 0.35;
  }

  setHat(id: string | null) {
    this.hatSlot.clear();
    if (!id) return;
    const add = (w: number, h: number, d: number, c: number, x = 0, y = 0, z = 0) => {
      const b = box(w, h, d, mat(c));
      b.position.set(x, y, z);
      this.hatSlot.add(b);
    };
    if (id === 'cap') {
      add(0.82, 0.25, 0.82, 0xd8343c, 0, 0.02);
      add(0.82, 0.07, 0.4, 0xd8343c, 0, -0.08, 0.55);
    } else if (id === 'pirata') {
      add(1.15, 0.12, 0.6, 0x1a1a1f, 0, 0);
      add(0.75, 0.38, 0.5, 0x1a1a1f, 0, 0.22);
      add(0.16, 0.16, 0.05, 0xffffff, 0, 0.25, 0.27);
    } else if (id === 'corona') {
      add(0.82, 0.22, 0.82, 0xffc928, 0, 0.05);
      for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33], [0, 0.36], [0, -0.36]]) add(0.14, 0.22, 0.14, 0xffc928, x, 0.27, z);
      add(0.14, 0.14, 0.05, 0xd8343c, 0, 0.08, 0.42);
    } else if (id === 'orecchie') {
      add(0.22, 0.3, 0.1, 0x2a2a30, -0.26, 0.1, 0);
      add(0.22, 0.3, 0.1, 0x2a2a30, 0.26, 0.1, 0);
      add(0.12, 0.18, 0.11, 0xffa0b4, -0.26, 0.08, 0.01);
      add(0.12, 0.18, 0.11, 0xffa0b4, 0.26, 0.08, 0.01);
    } else if (id === 'fiocco') {
      add(0.34, 0.3, 0.14, 0xff5a9a, -0.28, 0.06, 0.2);
      add(0.34, 0.3, 0.14, 0xff5a9a, 0.28, 0.06, 0.2);
      add(0.2, 0.18, 0.18, 0xffc0d8, 0, 0.05, 0.2);
    }
  }
}
