import * as THREE from 'three';
import { Avatar } from './avatar';
import type { AvatarLook } from './avatar';

/** Disegna una volta sola i personaggi e li restituisce come immagini (per le card dei profili). */
export function ritratti(looks: AvatarLook[], w = 240, h = 300): string[] {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 50);
  camera.position.set(0, 2, 6.6);
  camera.lookAt(0, 1.35, 0);
  const immagini = looks.map((look) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9ab0, 2.2));
    const sole = new THREE.DirectionalLight(0xfff2dd, 2);
    sole.position.set(3, 5, 6);
    scene.add(sole);
    const avatar = new Avatar(look);
    avatar.root.rotation.y = 0.45;
    avatar.wave(0);
    scene.add(avatar.root);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL();
  });
  // i telefoni ammettono pochi contesti WebGL: questo va liberato subito per lasciare posto al gioco
  renderer.dispose();
  renderer.forceContextLoss();
  return immagini;
}
