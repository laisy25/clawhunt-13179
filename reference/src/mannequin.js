// Stylised atelier mannequin. All geometry is generated here; no model files.

import * as THREE from 'three';
import { armCenters, legRadius } from './fit.js';
import { ellipseShell, legTube, torsoShape } from './geometry.js';

export function buildMannequin({ profile, body, material }) {
  const group = new THREE.Group();
  group.name = 'mannequin';

  const add = (mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const torsoGeometry = ellipseShell({
    y0: 0.86,
    y1: 1.43,
    rows: 56,
    segments: 48,
    shapeAt: torsoShape(profile, () => 0),
    uvU: 1,
    uvV: 1,
  });
  add(new THREE.Mesh(torsoGeometry, material));

  const neck = add(new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.064, 0.15, 28, 1, true), material));
  neck.position.set(0, 1.5, 0.004);
  add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 32), material));
  const head = group.children[group.children.length - 1];
  head.scale.set(0.081, 0.104, 0.089);
  head.position.set(0, 1.625, 0.004);

  // Sleeves always cover the arms in every look, so the mannequin only needs
  // the hands below the cuffs. This avoids body-vs-cloth intersection at the
  // elbow while keeping a clean silhouette for the three garment layers.
  const centers = armCenters(profile);
  for (const side of [-1, 1]) {
    const wrist = [centers.wrist[0] * side, centers.wrist[1], centers.wrist[2]];
    const hand = add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), material));
    hand.scale.set(0.033, 0.058, 0.022);
    hand.position.set(wrist[0] + side * 0.004, wrist[1] - 0.06, wrist[2] + 0.012);
    hand.rotation.z = side * 0.08;

    const legGeometry = legTube({
      cx: side * 0.086,
      yTop: 0.86,
      yBottom: 0.075,
      rows: 44,
      segments: 28,
      radiusAt: (y) => legRadius(profile, body, y),
      uvU: 1,
      uvV: 1,
    });
    add(new THREE.Mesh(legGeometry, material));
    const foot = add(new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), material));
    foot.scale.set(0.046, 0.033, 0.1);
    foot.position.set(side * 0.086, 0.033, 0.052);
  }

  return group;
}

export function disposeMannequin(group) {
  group.traverse((object) => {
    if (object.isMesh) object.geometry.dispose();
  });
}
