import * as THREE from 'three';
import { Rng } from '../rng';
import type { MaterialeId } from '../costruzione';

/**
 * L'aspetto dei materiali, disegnato al volo: la stessa immagine fa da texture e da icona.
 * Niente emoji: quelle di legno e pietra mancano sui telefoni meno recenti.
 */
const DISEGNI: Record<MaterialeId, (g: CanvasRenderingContext2D, rng: Rng) => void> = {
  legno: (g, rng) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#c48a4e', '#b87d43', '#cc9558', '#bd8348'][i];
      g.fillRect(0, i * 16, 64, 16);
      g.fillStyle = '#8f5d2c';
      g.fillRect(0, i * 16 + 14, 64, 2);
      for (let k = 0; k < 3; k++) g.fillRect(rng.int(2, 44), i * 16 + rng.int(3, 11), rng.int(6, 16), 1);
    }
  },
  pietra: (g, rng) => {
    g.fillStyle = '#7d7d88';
    g.fillRect(0, 0, 64, 64);
    for (const [x, y, w, h] of [[1, 1, 28, 19], [31, 1, 32, 19], [1, 22, 18, 20], [21, 22, 42, 20], [1, 44, 36, 19], [39, 44, 24, 19]]) {
      g.fillStyle = rng.pick(['#a9a9b4', '#9c9ca8', '#b5b5be']);
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.fillRect(x, y, w, 2);
    }
  },
  mattoni: (g, rng) => {
    g.fillStyle = '#e0cdb8';
    g.fillRect(0, 0, 64, 64);
    for (let r = 0; r < 4; r++)
      for (let k = -1; k < 2; k++) {
        g.fillStyle = rng.pick(['#c2523a', '#b84a34', '#cc5f45']);
        g.fillRect(k * 32 + (r % 2 ? 17 : 1), r * 16 + 1, 30, 14);
      }
  }
};

const tele = new Map<MaterialeId, HTMLCanvasElement>();
function tela(id: MaterialeId): HTMLCanvasElement {
  let c = tele.get(id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    DISEGNI[id](g, new Rng(7));
    g.strokeStyle = 'rgba(0,0,0,.28)'; // il bordo fa distinguere i blocchi vicini
    g.lineWidth = 2;
    g.strokeRect(1, 1, 62, 62);
    tele.set(id, c);
  }
  return c;
}

export function materiale3d(id: MaterialeId): THREE.MeshStandardMaterial {
  const map = new THREE.CanvasTexture(tela(id));
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0 });
}

export const iconaMateriale = (id: MaterialeId) => tela(id).toDataURL();
