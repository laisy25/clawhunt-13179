// Reusable procedural geometry builders for the mannequin and garments.

import * as THREE from 'three';
import { sampleProfile } from './fit.js';

const TAU = Math.PI * 2;

/**
 * Elliptical lathe shell. y0 is the bottom hem, y1 the top.
 * shapeAt(y, t) returns the half-width / half-depth in metres.
 */
export function ellipseShell({
  y0,
  y1,
  rows = 40,
  segments = 56,
  shapeAt,
  angleStart = 0,
  angleLength = TAU,
  fold = null,
  uvU = 6,
  uvV = 5,
  diagonalShift = 0,
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const y = y0 + (y1 - y0) * t;
    const shape = shapeAt(y, t);
    for (let column = 0; column <= segments; column += 1) {
      const u = column / segments;
      const theta = angleStart + angleLength * u;
      const foldFactor = fold
        ? 1 + fold.amplitude * Math.pow(1 - t, fold.power ?? 2) * Math.sin(fold.frequency * theta)
        : 1;
      const x = Math.sin(theta) * shape.a * foldFactor;
      const z = Math.cos(theta) * shape.b * foldFactor;
      positions.push(x, y, z);
      uvs.push(u * uvU, (y - y0) * uvV + diagonalShift);
    }
  }
  const stride = segments + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < segments; column += 1) {
      const a = row * stride + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

export function torsoShape(profile, easeAt) {
  return (y) => {
    const body = sampleProfile(profile, y);
    const ease = easeAt(y);
    return { a: body.a + ease, b: body.b + ease };
  };
}

/** Circular tube around a vertical line, for trouser legs and cuffs. */
export function legTube({ cx, yTop, yBottom, rows = 28, segments = 28, radiusAt, uvU = 5, uvV = 6 }) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const y = yTop + (yBottom - yTop) * t;
    const radius = radiusAt(y);
    for (let column = 0; column <= segments; column += 1) {
      const u = column / segments;
      const theta = TAU * u;
      positions.push(cx + Math.sin(theta) * radius, y, Math.cos(theta) * radius);
      uvs.push(u * uvU, (yTop - y) * uvV);
    }
  }
  const stride = segments + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < segments; column += 1) {
      const a = row * stride + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

export function makeArmCurve(centers) {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(...centers.shoulder),
      new THREE.Vector3(...centers.elbow),
      new THREE.Vector3(...centers.wrist),
    ],
    false,
    'centripetal',
    0.5,
  );
}

/** Tapered sleeve around the arm centre line. tStart / tEnd allow cuffs. */
export function sleeveTube({
  curve,
  radiusAt,
  tStart = 0,
  tEnd = 1,
  rows = 34,
  segments = 24,
  uvU = 6,
  uvV = 5,
}) {
  const frames = curve.computeFrenetFrames(rows, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const globalT = tStart + (tEnd - tStart) * (row / rows);
    const point = curve.getPointAt(globalT);
    const frameIndex = Math.round(globalT * rows);
    const normal = frames.normals[Math.min(rows, Math.max(0, frameIndex))];
    const binormal = frames.binormals[Math.min(rows, Math.max(0, frameIndex))];
    const radius = radiusAt(globalT);
    for (let column = 0; column <= segments; column += 1) {
      const theta = TAU * (column / segments);
      const x = point.x + normal.x * Math.cos(theta) * radius + binormal.x * Math.sin(theta) * radius;
      const y = point.y + normal.y * Math.cos(theta) * radius + binormal.y * Math.sin(theta) * radius;
      const z = point.z + normal.z * Math.cos(theta) * radius + binormal.z * Math.sin(theta) * radius;
      positions.push(x, y, z);
      uvs.push((column / segments) * uvU, row / rows * uvV);
    }
  }
  const stride = segments + 1;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < segments; column += 1) {
      const a = row * stride + column;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/** Vertical strip on the front centre line (placket, fly, belt buckle base). */
export function frontStrip({ y0, y1, halfWidth = 0.012, frontZAt, rows = 30, uvV = 5 }) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const y = y0 + (y1 - y0) * t;
    const z = frontZAt(y);
    positions.push(-halfWidth, y, z + 0.002, halfWidth, y, z + 0.002);
    uvs.push(0, (y - y0) * uvV, 1, (y - y0) * uvV);
  }
  for (let row = 0; row < rows; row += 1) {
    const a = row * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}

/** A point on the front surface of a torso at angle theta (0 = front). */
export function surfacePoint(profile, easeAt, y, theta) {
  const body = sampleProfile(profile, y);
  const ease = easeAt(y);
  return new THREE.Vector3(Math.sin(theta) * (body.a + ease), y, Math.cos(theta) * (body.b + ease));
}

export function boxOnSurface(profile, easeAt, y, theta, width, height, depth = 0.006) {
  const point = surfacePoint(profile, easeAt, y, theta);
  const geometry = new THREE.BoxGeometry(width, height, depth);
  return { geometry, point, rotationY: theta };
}

export const TAU_CONST = TAU;
