import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeFitRows,
  fitStatus,
  getBody,
  getGarment,
  makeBodyProfile,
  sampleProfile,
  legRadius,
  armCenters,
  summarizeFit,
} from '../src/fit.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.resolve(here, '../../inputs/fitting-data.json'), 'utf8'));
const garmentIds = Object.keys(data.garments);
const rowsFor = (bodyPreset, size, top, bottom, outer = null) =>
  computeFitRows(data, { bodyPreset, size, top, bottom, outer });

const rowFor = (bodyPreset, size, id) => {
  const slot = data.garments[id].slot;
  return rowsFor(
    bodyPreset,
    size,
    slot === 'top' ? id : 'shirt',
    slot === 'bottom' ? id : 'trousers',
    slot === 'outer' ? id : null,
  ).find((row) => row.garmentId === id);
};

test('data shape: three sizes, three body presets, five garments, three colours each', () => {
  assert.deepEqual(data.sizes, ['S', 'M', 'L']);
  assert.equal(Object.keys(data.body.presets).length, 3);
  assert.equal(garmentIds.length, 5);
  for (const id of garmentIds) {
    assert.equal(data.garments[id].colors.length, 3, `${id} colours`);
    for (const size of data.sizes) {
      assert.ok(data.garments[id].measurements[size], `${id}/${size} measurements`);
      assert.ok(Number.isFinite(data.garments[id].hemY[size]), `${id}/${size} hemY`);
    }
  }
});

test('default look: shirt M + trousers M, exact ease values and statuses', () => {
  const rows = rowsFor('standard', 'M', 'shirt', 'trousers');
  assert.equal(rows.length, 2);
  const shirt = rows[0];
  assert.deepEqual(
    shirt.dimensions.map((d) => [d.key, d.easeCm, d.status]),
    [
      ['chest', 12, '合身'],
      ['waist', 16, '宽松'],
    ],
  );
  const trousers = rows[1];
  assert.deepEqual(
    trousers.dimensions.map((d) => [d.key, d.easeCm, d.status]),
    [
      ['waist', 6, '合身'],
      ['hip', 8, '合身'],
    ],
  );
  assert.deepEqual(summarizeFit(rows), { 偏紧: 0, 合身: 3, 宽松: 1, total: 4 });
});

test('fit rule boundaries are inclusive and match the source rule', () => {
  assert.equal(fitStatus(7.99, [8, 14]), '偏紧');
  assert.equal(fitStatus(8, [8, 14]), '合身');
  assert.equal(fitStatus(14, [8, 14]), '合身');
  assert.equal(fitStatus(14.01, [8, 14]), '宽松');
});

test('representative size, body and garment cases', () => {
  const cases = [
    ['standard', 'S', 'shirt', [['chest', 6, '偏紧'], ['waist', 10, '合身']]],
    ['standard', 'M', 'knit', [['chest', 6, '合身'], ['waist', 12, '宽松']]],
    ['standard', 'S', 'trousers', [['waist', -2, '偏紧'], ['hip', 0, '偏紧']]],
    ['standard', 'M', 'skirt', [['waist', 6, '合身'], ['hip', 12, '宽松']]],
    ['standard', 'M', 'trench', [['chest', 20, '宽松'], ['waist', 26, '宽松']]],
    ['slim', 'S', 'shirt', [['chest', 10, '合身'], ['waist', 16, '宽松']]],
    ['curvy', 'M', 'shirt', [['chest', 2, '偏紧'], ['waist', 4, '偏紧']]],
    ['curvy', 'L', 'trousers', [['waist', 2, '合身'], ['hip', 6, '合身']]],
  ];
  for (const [body, size, id, expected] of cases) {
    const row = rowFor(body, size, id);
    const dims = row.dimensions.map((d) => [d.key, d.easeCm, d.status]);
    assert.deepEqual(dims, expected, `${body}/${size}/${id}`);
  }
});

test('all 45 body × garment × size combinations have finite ease and a valid status', () => {
  let combinations = 0;
  for (const bodyPreset of Object.keys(data.body.presets)) {
    for (const id of garmentIds) {
      for (const size of data.sizes) {
        const row = rowFor(bodyPreset, size, id);
        assert.ok(row, `${bodyPreset}/${id}/${size} row`);
        for (const dimension of row.dimensions) {
          assert.ok(Number.isFinite(dimension.easeCm));
          assert.ok(['偏紧', '合身', '宽松'].includes(dimension.status));
          assert.equal(dimension.easeCm, dimension.garmentCm - dimension.bodyCm);
          assert.ok(dimension.easeCm >= dimension.targetMin || dimension.status === '偏紧');
          assert.ok(dimension.easeCm <= dimension.targetMax || dimension.status === '宽松');
        }
        combinations += 1;
      }
    }
  }
  assert.equal(combinations, 3 * 5 * 3);
});

test('garment sizes are strictly increasing for every targeted measurement', () => {
  for (const id of garmentIds) {
    const garment = data.garments[id];
    for (const key of Object.keys(garment.fitTargets)) {
      const values = data.sizes.map((size) => garment.measurements[size][key]);
      assert.ok(values[0] < values[1] && values[1] < values[2], `${id}/${key} should grow S<M<L`);
    }
  }
});

test('outer layer adds a third row and keeps top/bottom rows intact', () => {
  const rows = rowsFor('standard', 'M', 'shirt', 'trousers', 'trench');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((row) => row.garmentId), ['shirt', 'trousers', 'trench']);
  assert.equal(rows[2].slot, 'outer');
  assert.equal(rows[2].dimensions.length, 2);
});

test('every fit target dimension exists on every body preset', () => {
  for (const body of Object.values(data.body.presets)) {
    for (const id of garmentIds) {
      for (const key of Object.keys(data.garments[id].fitTargets)) {
        assert.equal(typeof body[key], 'number', `${id}/${key}`);
        assert.ok(body[key] > 0);
      }
    }
  }
});

test('colour sets are valid unique hex values within each garment', () => {
  for (const id of garmentIds) {
    const hexes = data.garments[id].colors.map((color) => color.hex.toLowerCase());
    assert.equal(new Set(hexes).size, 3);
    for (const hex of hexes) assert.match(hex, /^#[0-9a-f]{6}$/);
  }
});

test('defaults point at real garments, size, body and colour slots', () => {
  assert.ok(data.sizes.includes(data.defaults.size));
  assert.ok(data.body.presets[data.defaults.body]);
  assert.ok(data.slotOrder.top.includes(data.defaults.top));
  assert.ok(data.slotOrder.bottom.includes(data.defaults.bottom));
  assert.equal(data.defaults.outer, null);
  for (const slot of ['top', 'bottom', 'outer']) {
    const id = data.defaults[slot];
    if (id) {
      const garment = getGarment(data, id);
      assert.ok(data.defaults.colorIndex[slot] < garment.colors.length);
    }
  }
});

test('body profile and derived geometry are finite and ordered', () => {
  for (const preset of Object.keys(data.body.presets)) {
    const body = getBody(data, preset);
    const profile = makeBodyProfile(body);
    assert.equal(profile.length, 8);
    for (const node of profile) {
      assert.ok(Number.isFinite(node.a) && Number.isFinite(node.b));
      assert.ok(node.a > 0 && node.b > 0);
      assert.ok(node.a > node.b, 'torso should be wider than deep');
    }
    for (const y of [0.8, 0.9, 1.0, 1.1, 1.26, 1.38, 1.43, 1.5]) {
      const point = sampleProfile(profile, y);
      assert.ok(Number.isFinite(point.a) && Number.isFinite(point.b));
    }
    const centers = armCenters(profile);
    assert.ok(centers.wrist[1] < centers.elbow[1] && centers.elbow[1] < centers.shoulder[1]);
    assert.ok(legRadius(profile, body, 0.8) > legRadius(profile, body, 0.07));
  }
});

test('slender body gives more waist ease in the same trouser size', () => {
  const slim = rowsFor('slim', 'M', 'shirt', 'trousers').find((row) => row.garmentId === 'trousers');
  const curvy = rowsFor('curvy', 'M', 'shirt', 'trousers').find((row) => row.garmentId === 'trousers');
  const slimWaist = slim.dimensions.find((d) => d.key === 'waist');
  const curvyWaist = curvy.dimensions.find((d) => d.key === 'waist');
  assert.ok(slimWaist.easeCm > curvyWaist.easeCm);
  assert.equal(slimWaist.status, '宽松');
  assert.equal(curvyWaist.status, '偏紧');
});
