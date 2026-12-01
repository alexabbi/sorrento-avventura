import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Unisce i pezzi di un modello in poche forme, per alleggerire il disegno sui telefoni.
 * Ogni sottogruppo resta separato, quindi si può ancora muovere (braccia, tentacoli…);
 * i singoli pezzi invece no: va chiamata solo se a muoversi sono i gruppi.
 */
export function fondi(gruppo: THREE.Object3D) {
  const gruppi = new Map<string, { pezzi: THREE.Mesh[]; mat: THREE.MeshStandardMaterial }>();
  for (const figlio of [...gruppo.children]) {
    if (!(figlio instanceof THREE.Mesh)) {
      if (!(figlio instanceof THREE.Sprite)) fondi(figlio);
      continue;
    }
    const mat = figlio.material as THREE.MeshStandardMaterial;
    if (Array.isArray(mat) || figlio.children.length > 0) continue;
    // i colori diversi finiscono nei vertici; texture, luci proprie e trasparenze restano separate
    const chiave = mat.map ? mat.uuid : `${mat.emissive.getHex()}-${mat.opacity}-${figlio.castShadow}`;
    if (!gruppi.has(chiave)) gruppi.set(chiave, { pezzi: [], mat });
    gruppi.get(chiave)!.pezzi.push(figlio);
  }
  for (const { pezzi, mat } of gruppi.values()) {
    if (pezzi.length < 2) continue;
    const forme = pezzi.map((p) => {
      p.updateMatrix();
      const g = p.geometry.clone().applyMatrix4(p.matrix);
      const n = g.getAttribute('position').count;
      const c = mat.map ? new THREE.Color(1, 1, 1) : (p.material as THREE.MeshStandardMaterial).color;
      const colori = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(colori, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(colori, 3));
      return g;
    });
    const unica = mergeGeometries(forme);
    if (!unica) continue; // forme non compatibili: si lasciano i pezzi come sono
    const m = mat.clone();
    m.vertexColors = true;
    if (!mat.map) m.color.set(0xffffff);
    const mesh = new THREE.Mesh(unica, m);
    mesh.castShadow = pezzi[0].castShadow;
    mesh.receiveShadow = pezzi[0].receiveShadow;
    gruppo.remove(...pezzi);
    gruppo.add(mesh);
  }
}
