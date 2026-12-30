// Procedural garment shells. Every garment is generated from the measurements
// in inputs/fitting-data.json and the current body profile.

import * as THREE from 'three';
import { armCenters, legRadius, sampleProfile } from './fit.js';
import {
  ellipseShell,
  frontStrip,
  legTube,
  makeArmCurve,
  sleeveTube,
  surfacePoint,
  TAU_CONST,
} from './geometry.js';
import { FABRICS, makeClothMaterial } from './fabrics.js';

const TAU = TAU_CONST;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function mix(a, b, t) {
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s;
}

function easeRadiusMeters(diffCm, floor = 0.15) {
  return Math.max(diffCm, floor) / (2 * Math.PI * 100);
}

function easeNodeAt(nodes, y) {
  if (y <= nodes[0].y) return nodes[0].v;
  const last = nodes[nodes.length - 1];
  if (y >= last.y) return last.v;
  for (let index = 0; index < nodes.length - 1; index += 1) {
    const a = nodes[index];
    const b = nodes[index + 1];
    if (y <= b.y) return mix(a.v, b.v, (y - a.y) / (b.y - a.y));
  }
  return last.v;
}

function makeTorsoContext({ profile, body, measurements, garmentId }) {
  const chestEase = easeRadiusMeters(measurements.chest - body.chest);
  const waistEase = easeRadiusMeters(measurements.waist - body.waist);
  const hipEase = easeRadiusMeters(measurements.hip - body.hip);
  const shoulderEase = clamp(chestEase * 0.42, 0.004, 0.012);
  const neckEase = clamp(chestEase * 0.25, 0.003, 0.007);
  const nodes = [
    { y: 0.88, v: hipEase },
    { y: 1.06, v: waistEase },
    { y: 1.26, v: chestEase },
    { y: 1.39, v: shoulderEase },
    { y: 1.44, v: neckEase },
  ];
  const hipPoint = sampleProfile(profile, 0.88);
  const bodyAt = (y) => (y < 0.88 ? { a: hipPoint.a, b: hipPoint.b } : sampleProfile(profile, y));
  const flare = garmentId === 'trench' ? 0.06 : 0;
  const easeAt = (y) => {
    let ease = easeNodeAt(nodes, y);
    if (y < 0.88) ease += flare * (0.88 - y);
    return ease;
  };
  const shapeAt = (y) => {
    const bodyPoint = bodyAt(y);
    const ease = easeAt(y);
    return { a: bodyPoint.a + ease, b: bodyPoint.b + ease };
  };
  const pointAt = (y, theta, offset = 0) => {
    const shape = shapeAt(y);
    return new THREE.Vector3(
      Math.sin(theta) * (shape.a + offset),
      y,
      Math.cos(theta) * (shape.b + offset),
    );
  };
  const frontZAt = (y) => shapeAt(y).b + 0.004;
  const sleeveEase = clamp(chestEase * 0.42, 0.003, 0.012);
  return {
    chestEase,
    waistEase,
    hipEase,
    shoulderEase,
    neckEase,
    nodes,
    easeAt,
    shapeAt,
    pointAt,
    frontZAt,
    sleeveEase,
  };
}

function makeSleeve(context, material, shared) {
  const { profile } = context;
  const centers = armCenters(profile);
  const curve = makeArmCurve(centers);
  const group = new THREE.Group();
  const radiusAt = (t) => {
    const bodyRadius = t < 0.56 ? mix(centers.upperRadius, centers.lowerRadius, t / 0.56) : centers.lowerRadius;
    return bodyRadius + context.torso.sleeveEase + 0.002;
  };
  for (const side of [-1, 1]) {
    const armGroup = new THREE.Group();
    armGroup.scale.x = side;
    const main = new THREE.Mesh(
      sleeveTube({ curve, radiusAt, tStart: 0, tEnd: 0.94, rows: 30, segments: 24, uvU: 6, uvV: 5 }),
      material,
    );
    const cuff = new THREE.Mesh(
      sleeveTube({
        curve,
        radiusAt: (t) => radiusAt(t) - 0.002,
        tStart: 0.93,
        tEnd: 1,
        rows: 4,
        segments: 24,
        uvU: 6,
        uvV: 5,
      }),
      material,
    );
    armGroup.add(main, cuff);
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(radiusAt(0), 28, 20), material);
    shoulderCap.scale.set(0.95, 0.62, 1);
    shoulderCap.position.set(centers.shoulder[0] - 0.018, centers.shoulder[1] + 0.004, centers.shoulder[2]);
    armGroup.add(shoulderCap);
    group.add(armGroup);
    for (const mesh of armGroup.children) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  }
  context.addOwnedGroup(group);
  return group;
}

function addButton(group, point, normal, shared) {
  const mesh = new THREE.Mesh(shared.buttonGeometry, shared.buttonMaterial);
  mesh.position.copy(point);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function buildShirt(context) {
  const { garment, size, profile, material, shared, data } = context;
  const t = context.torso;
  const group = new THREE.Group();
  const hem = garment.hemY[size];
  const fabric = FABRICS[garment.fabric];

  const torso = new THREE.Mesh(
    ellipseShell({
      y0: hem,
      y1: 1.44,
      rows: 44,
      segments: 56,
      shapeAt: t.shapeAt,
      uvU: fabric.uvU,
      uvV: 5.4,
    }),
    material,
  );
  group.add(torso);

  const collarBand = new THREE.Mesh(
    ellipseShell({
      y0: 1.428,
      y1: 1.468,
      rows: 4,
      segments: 48,
      shapeAt: (y) => {
        const p = sampleProfile(profile, y);
        return { a: p.a + t.neckEase + 0.003, b: p.b + t.neckEase + 0.003 };
      },
      uvU: 8,
      uvV: 8,
    }),
    material,
  );
  group.add(collarBand);

  const placket = new THREE.Mesh(
    frontStrip({
      y0: hem + 0.015,
      y1: 1.435,
      halfWidth: 0.011,
      frontZAt: t.frontZAt,
      rows: 34,
      uvV: 5,
    }),
    material,
  );
  group.add(placket);

  const buttonYs = [1.355, 1.25, 1.145, 1.04, 0.935];
  for (const y of buttonYs) {
    if (y < hem + 0.03) continue;
    addButton(group, t.pointAt(y, 0, 0.008), new THREE.Vector3(0, 0, 1), shared);
  }

  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.074, 0.004), material);
  pocket.position.copy(t.pointAt(1.205, 0.47, 0.006));
  pocket.rotation.y = 0.47;
  group.add(pocket);
  const pocketButton = addButton(
    group,
    t.pointAt(1.238, 0.47, 0.012),
    new THREE.Vector3(Math.sin(0.47), 0, Math.cos(0.47)),
    shared,
  );
  pocketButton.scale.setScalar(0.8);

  const sleeve = makeSleeve({ ...context, addOwnedGroup: context.addOwnedGroup }, material, shared);
  group.add(sleeve);
  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return group;
}

function buildKnit(context) {
  const { garment, size, profile, material } = context;
  const t = context.torso;
  const group = new THREE.Group();
  const hem = garment.hemY[size];
  const fabric = FABRICS[garment.fabric];

  const torso = new THREE.Mesh(
    ellipseShell({
      y0: hem,
      y1: 1.44,
      rows: 44,
      segments: 56,
      shapeAt: t.shapeAt,
      uvU: fabric.uvU,
      uvV: 5.8,
    }),
    material,
  );
  group.add(torso);

  const hemBand = new THREE.Mesh(
    ellipseShell({
      y0: hem,
      y1: hem + 0.04,
      rows: 4,
      segments: 56,
      shapeAt: (y) => {
        const shape = t.shapeAt(y);
        return { a: shape.a + 0.0025, b: shape.b + 0.0025 };
      },
      uvU: fabric.uvU,
      uvV: 9,
    }),
    material,
  );
  group.add(hemBand);

  const collarBand = new THREE.Mesh(
    ellipseShell({
      y0: 1.428,
      y1: 1.472,
      rows: 4,
      segments: 48,
      shapeAt: (y) => {
        const p = sampleProfile(profile, y);
        return { a: p.a + t.neckEase + 0.003, b: p.b + t.neckEase + 0.003 };
      },
      uvU: 10,
      uvV: 9,
    }),
    material,
  );
  group.add(collarBand);

  const sleeve = makeSleeve({ ...context }, material, context.shared);
  group.add(sleeve);
  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return group;
}

function buildTrench(context) {
  const { garment, size, profile, material, shared } = context;
  const t = context.torso;
  const group = new THREE.Group();
  const hem = garment.hemY[size];
  const fabric = FABRICS[garment.fabric];
  const gap = 0.47;

  const torso = new THREE.Mesh(
    ellipseShell({
      y0: hem,
      y1: 1.44,
      rows: 52,
      segments: 60,
      shapeAt: t.shapeAt,
      angleStart: gap,
      angleLength: TAU - gap * 2,
      uvU: fabric.uvU,
      uvV: 5.4,
    }),
    material,
  );
  group.add(torso);

  // Front edge piping, both sides.
  for (const theta of [gap, TAU - gap]) {
    const points = [];
    for (let index = 0; index <= 18; index += 1) {
      const y = hem + ((1.43 - hem) * index) / 18;
      points.push(t.pointAt(y, theta, 0.003));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const edge = new THREE.Mesh(new THREE.TubeGeometry(curve, 52, 0.005, 8, false), material);
    group.add(edge);
  }

  const collar = new THREE.Mesh(
    ellipseShell({
      y0: 1.44,
      y1: 1.495,
      rows: 4,
      segments: 48,
      shapeAt: (y) => {
        const p = sampleProfile(profile, y);
        return { a: p.a + t.neckEase + 0.004, b: p.b + t.neckEase + 0.004 };
      },
      angleStart: gap * 0.72,
      angleLength: TAU - gap * 1.44,
      uvU: 8,
      uvV: 8,
    }),
    material,
  );
  group.add(collar);

  // Notch lapels.
  for (const side of [-1, 1]) {
    const sign = side;
    const points = [
      t.pointAt(1.435, sign * (gap * 0.72), 0.012),
      t.pointAt(1.39, sign * (gap + 0.34), 0.016),
      t.pointAt(1.255, sign * (gap + 0.27), 0.018),
      t.pointAt(1.315, sign * (gap + 0.06), 0.014),
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, p.y, p.z]), 3),
    );
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material));
    context.addOwned(geometry);
  }

  // Belt, buckle and belt loops.
  const beltEase = t.waistEase + 0.009;
  const beltShape = (y) => {
    const p = sampleProfile(profile, y);
    return { a: p.a + beltEase, b: p.b + beltEase };
  };
  const belt = new THREE.Mesh(
    ellipseShell({
      y0: 1.032,
      y1: 1.096,
      rows: 4,
      segments: 64,
      shapeAt: beltShape,
      uvU: 10,
      uvV: 6,
    }),
    material,
  );
  group.add(belt);
  const frontZ = beltShape(1.064).b;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.05, 0.008), shared.metalMaterial);
  buckle.position.set(0, 1.064, frontZ + 0.008);
  group.add(buckle);
  const buckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.011), shared.leatherMaterial);
  buckleInner.position.set(0, 1.064, frontZ + 0.01);
  group.add(buckleInner);
  const beltTail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.1, 0.009), material);
  beltTail.position.set(0.045, 1.06, frontZ + 0.007);
  beltTail.rotation.z = -0.18;
  group.add(beltTail);

  for (const theta of [-0.55, 0.55, 2.6, -2.6]) {
    const shape = t.shapeAt(1.064);
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.072, 0.006), material);
    loop.position.set(Math.sin(theta) * (shape.a + 0.012), 1.064, Math.cos(theta) * (shape.b + 0.012));
    loop.rotation.y = theta;
    group.add(loop);
  }

  // Buttons down both front edges.
  for (const side of [-1, 1]) {
    const theta = side === 1 ? gap + 0.06 : TAU - gap - 0.06;
    for (const y of [1.24, 1.1, 0.96, 0.82, 0.68]) {
      if (y > hem + 0.02) {
        addButton(
          group,
          t.pointAt(y, theta, 0.011),
          new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta)),
          shared,
        );
      }
    }
  }

  // Two flap pockets.
  for (const theta of [-0.68, 0.68]) {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.028, 0.008), material);
    pocket.position.copy(t.pointAt(0.93, theta, 0.012));
    pocket.rotation.y = theta;
    pocket.rotation.z = theta > 0 ? 0.02 : -0.02;
    group.add(pocket);
    addButton(
      group,
      t.pointAt(0.93, theta, 0.017),
      new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta)),
      shared,
    );
  }

  const sleeve = makeSleeve({ ...context }, material, shared);
  group.add(sleeve);
  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return group;
}

function buildTrousers(context) {
  const { garment, size, profile, body, material, shared } = context;
  const t = context.torso;
  const group = new THREE.Group();
  const hem = garment.hemY[size];
  const fabric = FABRICS[garment.fabric];
  const waistEase = easeRadiusMeters(garment.measurements[size].waist - body.waist);
  const hipEase = easeRadiusMeters(garment.measurements[size].hip - body.hip);
  const thighBodyCirc = 2 * Math.PI * legRadius(profile, body, 0.78) * 100;
  const thighEase = easeRadiusMeters(garment.measurements[size].thigh - thighBodyCirc, 0.2);

  const hipShape = (y) => {
    const p = sampleProfile(profile, y);
    const ease = y > 1.0 ? mix(waistEase, hipEase, clamp((1.06 - y) / 0.18, 0, 1)) : hipEase;
    return { a: p.a + ease, b: p.b + ease };
  };

  const hipShell = new THREE.Mesh(
    ellipseShell({
      y0: 0.8,
      y1: 1.06,
      rows: 22,
      segments: 56,
      shapeAt: hipShape,
      uvU: fabric.uvU,
      uvV: 5.4,
    }),
    material,
  );
  group.add(hipShell);

  const waistband = new THREE.Mesh(
    ellipseShell({
      y0: 1.036,
      y1: 1.096,
      rows: 4,
      segments: 56,
      shapeAt: (y) => {
        const p = sampleProfile(profile, y);
        return { a: p.a + waistEase + 0.003, b: p.b + waistEase + 0.003 };
      },
      uvU: fabric.uvU,
      uvV: 6,
    }),
    material,
  );
  group.add(waistband);

  const frontZAt = (y) => hipShape(y).b + 0.004;
  const fly = new THREE.Mesh(
    frontStrip({ y0: 0.86, y1: 1.036, halfWidth: 0.011, frontZAt, rows: 18, uvV: 5 }),
    material,
  );
  group.add(fly);

  addButton(group, new THREE.Vector3(0, 1.076, frontZAt(1.076) + 0.004), new THREE.Vector3(0, 0, 1), shared);

  for (const theta of [-0.5, 0.5, 2.65, -2.65]) {
    const shape = hipShape(1.066);
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.066, 0.005), material);
    loop.position.set(
      Math.sin(theta) * (shape.a + 0.006),
      1.066,
      Math.cos(theta) * (shape.b + 0.006),
    );
    loop.rotation.y = theta;
    group.add(loop);
  }

  const radiusAt = (y) => legRadius(profile, body, y) + thighEase + 0.002;
  for (const side of [-1, 1]) {
    const cx = side * 0.086;
    const leg = new THREE.Mesh(
      legTube({
        cx,
        yTop: 0.88,
        yBottom: hem,
        rows: 30,
        segments: 28,
        radiusAt,
        uvU: fabric.uvU,
        uvV: 6,
      }),
      material,
    );
    group.add(leg);
    const cuff = new THREE.Mesh(
      legTube({
        cx,
        yTop: hem + 0.038,
        yBottom: hem,
        rows: 3,
        segments: 28,
        radiusAt: (y) => radiusAt(y) + 0.0035,
        uvU: fabric.uvU,
        uvV: 7,
      }),
      material,
    );
    group.add(cuff);
  }

  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return group;
}

function buildSkirt(context) {
  const { garment, size, profile, body, material } = context;
  const group = new THREE.Group();
  const fabric = FABRICS[garment.fabric];
  const hem = garment.hemY[size];
  const chestEase = easeRadiusMeters(garment.measurements[size].hip - body.hip);
  const waistEase = easeRadiusMeters(garment.measurements[size].waist - body.waist);
  const hipEase = easeRadiusMeters(garment.measurements[size].hip - body.hip);
  const hipPoint = sampleProfile(profile, 0.88);
  const hemCm = garment.measurements[size].hem;
  const hemA = (0.1914 * hemCm) / 100;
  const hemB = (0.1187 * hemCm) / 100;
  const topEase = waistEase;

  const shapeAt = (y) => {
    if (y >= 0.88) {
      const p = sampleProfile(profile, y);
      const ease = y >= 1.0 ? mix(waistEase, hipEase, clamp((1.06 - y) / 0.18, 0, 1)) : hipEase;
      return { a: p.a + ease, b: p.b + ease };
    }
    const s = clamp((0.88 - y) / (0.88 - hem), 0, 1);
    return {
      a: mix(hipPoint.a + chestEase, hemA, s),
      b: mix(hipPoint.b + chestEase, hemB, s),
    };
  };

  const shell = new THREE.Mesh(
    ellipseShell({
      y0: hem,
      y1: 1.06,
      rows: 30,
      segments: 64,
      shapeAt,
      fold: { amplitude: 0.028, frequency: 9, power: 2.2 },
      uvU: fabric.uvU,
      uvV: 5.4,
    }),
    material,
  );
  group.add(shell);

  const waistband = new THREE.Mesh(
    ellipseShell({
      y0: 1.036,
      y1: 1.096,
      rows: 4,
      segments: 56,
      shapeAt: (y) => {
        const p = sampleProfile(profile, y);
        return { a: p.a + topEase + 0.003, b: p.b + topEase + 0.003 };
      },
      uvU: fabric.uvU,
      uvV: 6,
    }),
    material,
  );
  group.add(waistband);

  for (const mesh of group.children) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  return group;
}

const BUILDERS = {
  shirt: buildShirt,
  knit: buildKnit,
  trench: buildTrench,
  trousers: buildTrousers,
  skirt: buildSkirt,
};

export function createGarment(context) {
  const { data, garmentId, size, colorIndex, body, profile, fabricTextures, shared } = context;
  const garment = data.garments[garmentId];
  if (!garment) throw new Error(`Unknown garment: ${garmentId}`);
  const color = garment.colors[colorIndex % garment.colors.length];
  const material = makeClothMaterial(fabricTextures, garment.fabric, color.hex);
  const builder = BUILDERS[garmentId];
  if (!builder) throw new Error(`No builder for garment: ${garmentId}`);

  const ownedGeometries = [];
  const ownedGroups = [];
  const addOwned = (geometry) => {
    ownedGeometries.push(geometry);
  };
  const addOwnedGroup = (group) => {
    ownedGroups.push(group);
    group.traverse((object) => {
      if (object.isMesh && object.geometry && !ownedGeometries.includes(object.geometry)) {
        ownedGeometries.push(object.geometry);
      }
    });
  };

  const fullContext = {
    data,
    garment,
    garmentId,
    size,
    colorIndex,
    body,
    profile,
    material,
    fabricTextures,
    shared,
    torso: makeTorsoContext({ profile, body, measurements: garment.measurements[size], garmentId }),
    addOwned,
    addOwnedGroup,
  };

  const group = builder(fullContext);
  group.name = `garment:${garmentId}`;
  group.userData.garmentId = garmentId;
  group.userData.slot = garment.slot;
  group.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(group);
  const sizeVector = new THREE.Vector3();
  box.getSize(sizeVector);
  let vertexCount = 0;
  let triangleCount = 0;
  let meshCount = 0;
  group.traverse((object) => {
    if (!object.isMesh) return;
    meshCount += 1;
    const position = object.geometry?.attributes?.position;
    if (position) vertexCount += position.count;
    if (object.geometry?.index) triangleCount += object.geometry.index.count / 3;
    else if (position) triangleCount += position.count / 3;
  });

  return {
    id: garmentId,
    slot: garment.slot,
    group,
    material,
    colorHex: color.hex,
    dispose() {
      for (const mesh of [...group.children]) {
        if (mesh.isMesh && mesh.geometry && !ownedGeometries.includes(mesh.geometry)) {
          // shared button/metal geometry is intentionally not disposed
        }
      }
      for (const geometry of ownedGeometries) geometry.dispose();
      for (const owned of ownedGroups) {
        owned.traverse((object) => {
          if (object.isMesh && object.geometry) object.geometry.dispose();
        });
      }
      material.dispose();
    },
    stats: {
      garmentId,
      slot: garment.slot,
      colorHex: color.hex,
      meshCount,
      vertexCount,
      triangleCount: Math.round(triangleCount),
      bbox: {
        min: [box.min.x, box.min.y, box.min.z],
        max: [box.max.x, box.max.y, box.max.z],
        size: [sizeVector.x, sizeVector.y, sizeVector.z],
      },
    },
  };
}

export function garmentSurfacePoint(profile, body, measurements, garmentId, y, theta, offset = 0) {
  const torso = makeTorsoContext({ profile, body, measurements, garmentId });
  return torso.pointAt(y, theta, offset);
}

export { surfacePoint };
