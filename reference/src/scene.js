// Studio stage, camera and lighting. No external HDRIs, models or images.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const CAMERA_PRESETS = {
  front: { position: [0, 1.18, 4.18], target: [0, 0.98, 0] },
  side: { position: [4.18, 1.18, 0.02], target: [0, 0.98, 0] },
  back: { position: [0, 1.18, -4.18], target: [0, 0.98, 0] },
  reset: { position: [0.76, 1.27, 4.1], target: [0, 0.98, 0] },
};

export const LOOK_CAMERA = {
  width: 1200,
  height: 1500,
  fov: 28,
  position: [0.9, 1.26, 4.55],
  target: [0, 0.98, 0],
};

function archGeometry(width, straightHeight) {
  const radius = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-radius, 0);
  shape.lineTo(-radius, straightHeight);
  shape.absarc(0, straightHeight, radius, Math.PI, 0, true);
  shape.lineTo(radius, 0);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 48);
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dcd2c1');

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment;
  scene.environmentIntensity = 0.36;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 60);
  camera.position.set(...CAMERA_PRESETS.reset.position);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...CAMERA_PRESETS.reset.target);
  controls.enableDamping = false;
  controls.enablePan = false;
  controls.rotateSpeed = 0.62;
  controls.zoomSpeed = 0.6;
  controls.minDistance = 2.35;
  controls.maxDistance = 6.4;
  controls.minPolarAngle = 0.86;
  controls.maxPolarAngle = 1.72;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 0.9;
  controls.update();

  const hemi = new THREE.HemisphereLight('#fff5e4', '#8d8172', 0.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#fff1dc', 3.35);
  key.position.set(2.7, 4.4, 3.4);
  key.target.position.set(0, 0.95, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.camera.left = -2.3;
  key.shadow.camera.right = 2.3;
  key.shadow.camera.top = 2.7;
  key.shadow.camera.bottom = -2.1;
  key.shadow.bias = -0.00035;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight('#d7e2f1', 0.72);
  fill.position.set(-3.2, 2.2, 2.5);
  scene.add(fill);

  const rim = new THREE.DirectionalLight('#ffd7b1', 1.35);
  rim.position.set(-1.6, 2.9, -3.3);
  rim.target.position.set(0, 1.0, 0);
  scene.add(rim, rim.target);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(7, 64),
    new THREE.MeshStandardMaterial({ color: '#c6b8a4', roughness: 0.9, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 9),
    new THREE.MeshStandardMaterial({ color: '#e1d7c5', roughness: 0.96, metalness: 0 }),
  );
  wall.position.set(0, 4.5, -2.65);
  wall.receiveShadow = true;
  scene.add(wall);

  const archOuter = new THREE.Mesh(
    archGeometry(1.42, 1.36),
    new THREE.MeshStandardMaterial({ color: '#c3a98f', roughness: 0.9 }),
  );
  archOuter.position.set(0, 0.03, -1.68);
  scene.add(archOuter);
  const archInner = new THREE.Mesh(
    archGeometry(1.1, 1.34),
    new THREE.MeshStandardMaterial({ color: '#8e957e', roughness: 0.92 }),
  );
  archInner.position.set(0, 0.03, -1.66);
  scene.add(archInner);

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.59, 0.08, 72),
    new THREE.MeshStandardMaterial({ color: '#bcae99', roughness: 0.72, metalness: 0 }),
  );
  plinth.position.y = 0.04;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  scene.add(plinth);

  const inlay = new THREE.Mesh(
    new THREE.TorusGeometry(0.705, 0.004, 8, 128),
    new THREE.MeshStandardMaterial({ color: '#b1966a', roughness: 0.35, metalness: 0.82 }),
  );
  inlay.rotation.x = Math.PI / 2;
  inlay.position.y = 0.005;
  scene.add(inlay);

  // A quiet pendant lamp at the left edge of the composition.
  const pendant = new THREE.Group();
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.003, 0.003, 1.1, 8),
    new THREE.MeshStandardMaterial({ color: '#9d8259', roughness: 0.35, metalness: 0.8 }),
  );
  rod.position.y = 2.5;
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 0.12, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: '#f2e5d0', roughness: 0.8, side: THREE.DoubleSide }),
  );
  shade.position.y = 1.93;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 24, 16),
    new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffd99a', emissiveIntensity: 1.4 }),
  );
  bulb.position.y = 1.91;
  pendant.add(rod, shade, bulb);
  pendant.position.set(-0.68, 0, -0.72);
  scene.add(pendant);

  function setCamera(name, immediate = true) {
    const preset = CAMERA_PRESETS[name];
    if (!preset) throw new Error(`Unknown camera preset: ${name}`);
    camera.position.set(...preset.position);
    controls.target.set(...preset.target);
    controls.update();
  }

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, controls, key, fill, rim, hemi, environment, setCamera, resize };
}
