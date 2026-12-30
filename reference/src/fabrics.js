// Procedural fabric textures. No external images, fonts or models are used.
// Each cloth gets a tiling albedo map and a normal map derived from the same
// height field, so the weave reads in both colour and light.

import * as THREE from 'three';

const SIZE = 256;

export const FABRICS = {
  poplin: {
    name: '细密府绸',
    en: 'POPLIN',
    roughness: 0.82,
    sheen: 0.16,
    normalScale: 0.55,
    heightStrength: 3.2,
    uvU: 8,
    uvV: 6,
  },
  rib: {
    name: '细罗纹',
    en: 'RIB KNIT',
    roughness: 0.94,
    sheen: 0.3,
    normalScale: 0.9,
    heightStrength: 5.2,
    uvU: 11,
    uvV: 7,
  },
  twill: {
    name: '斜纹棉',
    en: 'TWILL',
    roughness: 0.8,
    sheen: 0.2,
    normalScale: 0.8,
    heightStrength: 4.2,
    uvU: 9,
    uvV: 7,
  },
  crepe: {
    name: '细绉呢',
    en: 'CREPE',
    roughness: 0.9,
    sheen: 0.34,
    normalScale: 0.7,
    heightStrength: 3.4,
    uvU: 10,
    uvV: 8,
  },
};

function mulberry32(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp255 = (value) => Math.max(0, Math.min(255, Math.round(value)));

function heightField(kind) {
  const random = mulberry32(
    { poplin: 0x51a7, rib: 0x2c11, twill: 0x7d3c, crepe: 0x9e21 }[kind],
  );
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const noise = (random() - 0.5) * 2;
      let value = 0;
      if (kind === 'poplin') {
        const plain = ((x >> 1) + (y >> 1)) & 1 ? 1 : -1;
        const warp = x % 8 < 2 ? -1 : 0;
        const weft = y % 8 < 2 ? -1 : 0;
        value = 200 + plain * 13 + (warp + weft) * 11 + noise * 7;
      } else if (kind === 'rib') {
        const rib = Math.pow(Math.sin((Math.PI * x) / 13), 2);
        const course = Math.sin((Math.PI * 2 * y) / 17) * 6;
        value = 168 + rib * 64 + course + noise * 4;
      } else if (kind === 'twill') {
        const diagonal = (x + y * 2) % 16 < 8 ? 1 : -1;
        value = 190 + diagonal * 27 + noise * 8;
      } else {
        // Crepe: two interleaved irregular grains.
        const grain = Math.sin(x * 0.33 + noise * 1.7) + Math.cos(y * 0.29 - noise * 1.1);
        value = 198 + grain * 16 + noise * 11;
      }
      height[y * SIZE + x] = Math.max(0, Math.min(255, value));
    }
  }
  return height;
}

function makeAlbedoCanvas(height) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIZE, SIZE);
  for (let index = 0; index < height.length; index += 1) {
    // The material colour multiplies this near-white weave map.
    const value = clamp255(228 + (height[index] - 200) * 0.38);
    image.data[index * 4] = value;
    image.data[index * 4 + 1] = value;
    image.data[index * 4 + 2] = value;
    image.data[index * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function makeNormalCanvas(height, strength) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIZE, SIZE);
  const at = (x, y) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) / 255;
      const dy = (at(x, y + 1) - at(x, y - 1)) / 255;
      const nx = -dx * strength;
      const ny = -dy * strength;
      const nz = 1;
      const length = Math.hypot(nx, ny, nz);
      const index = (y * SIZE + x) * 4;
      image.data[index] = clamp255(((nx / length) * 0.5 + 0.5) * 255);
      image.data[index + 1] = clamp255(((ny / length) * 0.5 + 0.5) * 255);
      image.data[index + 2] = clamp255(((nz / length) * 0.5 + 0.5) * 255);
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export function createFabricTextures(renderer) {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const result = {};
  for (const [kind, spec] of Object.entries(FABRICS)) {
    const height = heightField(kind);
    const map = new THREE.CanvasTexture(makeAlbedoCanvas(height));
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
    const normalMap = new THREE.CanvasTexture(makeNormalCanvas(height, spec.heightStrength));
    normalMap.colorSpace = THREE.NoColorSpace;
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.anisotropy = anisotropy;
    result[kind] = { map, normalMap, spec };
  }
  return result;
}

export function makeClothMaterial(fabricTextures, fabricKind, colorHex) {
  const fabric = fabricTextures[fabricKind];
  if (!fabric) throw new Error(`Unknown fabric: ${fabricKind}`);
  const color = new THREE.Color(colorHex);
  const sheenColor = color.clone().lerp(new THREE.Color('#fff7ea'), 0.34);
  const material = new THREE.MeshPhysicalMaterial({
    color,
    map: fabric.map,
    normalMap: fabric.normalMap,
    normalScale: new THREE.Vector2(fabric.spec.normalScale, fabric.spec.normalScale),
    roughness: fabric.spec.roughness,
    metalness: 0,
    sheen: fabric.spec.sheen,
    sheenColor,
    sheenRoughness: 0.72,
    side: THREE.DoubleSide,
    envMapIntensity: 0.7,
  });
  material.userData.fabricKind = fabricKind;
  material.userData.colorHex = colorHex;
  return material;
}

export function updateClothColor(material, colorHex) {
  const color = new THREE.Color(colorHex);
  material.color.copy(color);
  if (material.sheenColor) {
    material.sheenColor.copy(color.clone().lerp(new THREE.Color('#fff7ea'), 0.34));
  }
  material.userData.colorHex = colorHex;
  material.needsUpdate = false;
}
