// Pure fitting math shared by the browser app and the Node unit tests.
// All measurements are centimetres; geometry helpers return metres.

export const SLOT_ORDER = ['top', 'bottom', 'outer'];
export const SLOT_LABELS = { top: '上装', bottom: '下装', outer: '外套' };
export const DIMENSION_LABELS = { chest: '胸围', waist: '腰围', hip: '臀围' };

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export function sizeIndex(data, size) {
  return data.sizes.indexOf(size);
}

export function getBody(data, preset) {
  const body = data.body.presets[preset];
  if (!body) throw new Error(`Unknown body preset: ${preset}`);
  return { id: preset, ...body, heightCm: data.body.heightCm };
}

export function getGarment(data, id) {
  const garment = data.garments[id];
  if (!garment) throw new Error(`Unknown garment: ${id}`);
  return garment;
}

export function dimensionLabel(key) {
  return DIMENSION_LABELS[key] ?? key;
}

export function fitStatus(easeCm, target) {
  if (!Array.isArray(target) || target.length !== 2) return '合身';
  const [min, max] = target;
  if (easeCm < min) return '偏紧';
  if (easeCm > max) return '宽松';
  return '合身';
}

export function computeFitRows(data, { bodyPreset, size, top, bottom, outer }) {
  const body = getBody(data, bodyPreset);
  const active = [
    ['top', top],
    ['bottom', bottom],
  ];
  if (outer) active.push(['outer', outer]);

  return active.filter(([, id]) => Boolean(id)).map(([slot, id]) => {
    const garment = getGarment(data, id);
    const measured = garment.measurements[size];
    if (!measured) throw new Error(`No measurements for ${id}/${size}`);
    const dimensions = Object.entries(garment.fitTargets).map(([key, target]) => {
      const garmentCm = measured[key];
      const bodyCm = body[key];
      if (typeof garmentCm !== 'number' || typeof bodyCm !== 'number') {
        throw new Error(`Missing measurement ${id}/${size}/${key}`);
      }
      const easeCm = Math.round((garmentCm - bodyCm) * 10) / 10;
      return {
        key,
        label: dimensionLabel(key),
        garmentCm,
        bodyCm,
        easeCm,
        targetMin: target[0],
        targetMax: target[1],
        status: fitStatus(easeCm, target),
      };
    });
    return {
      garmentId: id,
      slot,
      name: garment.name,
      en: garment.en,
      size,
      dimensions,
    };
  });
}

export function summarizeFit(rows) {
  const summary = { 偏紧: 0, 合身: 0, 宽松: 0, total: 0 };
  for (const row of rows) {
    for (const dimension of row.dimensions) {
      summary[dimension.status] += 1;
      summary.total += 1;
    }
  }
  return summary;
}

// ---------------------------------------------------------------------------
// Body profile used by the 3D builder. The profile is an elliptical lathe:
// a = half width (x), b = half depth (z), both in metres.
// ---------------------------------------------------------------------------

const girthToHalfWidth = (cm) => (0.1914 * cm) / 100;
const girthToHalfDepth = (cm) => (0.1187 * cm) / 100;

export function makeBodyProfile(body) {
  const chestA = girthToHalfWidth(body.chest);
  const chestB = girthToHalfDepth(body.chest);
  const waistA = girthToHalfWidth(body.waist);
  const waistB = girthToHalfDepth(body.waist);
  const hipA = girthToHalfWidth(body.hip);
  const hipB = girthToHalfDepth(body.hip);
  return [
    { y: 0.78, a: hipA * 0.93, b: hipB * 0.93 },
    { y: 0.88, a: hipA, b: hipB },
    { y: 1.06, a: waistA, b: waistB },
    { y: 1.16, a: chestA * 0.96, b: chestB },
    { y: 1.26, a: chestA, b: chestB },
    { y: 1.38, a: chestA * 1.1, b: chestB * 0.86 },
    { y: 1.43, a: 0.075, b: 0.07 },
    { y: 1.52, a: 0.062, b: 0.058 },
  ];
}

export function sampleProfile(profile, y) {
  if (y <= profile[0].y) return { a: profile[0].a, b: profile[0].b };
  const last = profile[profile.length - 1];
  if (y >= last.y) return { a: last.a, b: last.b };
  for (let index = 0; index < profile.length - 1; index += 1) {
    const lower = profile[index];
    const upper = profile[index + 1];
    if (y <= upper.y) {
      const t = (y - lower.y) / (upper.y - lower.y);
      const s = t * t * (3 - 2 * t);
      return {
        a: lower.a + (upper.a - lower.a) * s,
        b: lower.b + (upper.b - lower.b) * s,
      };
    }
  }
  return { a: last.a, b: last.b };
}

// Arm centre line, in metres. Used by both the mannequin and the sleeve builder.
export function armCenters(profile) {
  const shoulder = sampleProfile(profile, 1.37);
  return {
    shoulder: [shoulder.a + 0.012, 1.37, 0.0],
    elbow: [shoulder.a + 0.03, 1.08, 0.016],
    wrist: [shoulder.a + 0.045, 0.82, 0.038],
    upperRadius: 0.043,
    lowerRadius: 0.034,
  };
}

// Leg radius at a given height, in metres. Scaled gently by hip girth.
export function legRadius(profile, body, y) {
  const scale = Math.sqrt(body.hip / 94);
  const nodes = [
    { y: 0.8, r: 0.082 * scale },
    { y: 0.47, r: 0.056 * scale },
    { y: 0.07, r: 0.043 * scale },
  ];
  if (y >= nodes[0].y) return nodes[0].r;
  if (y <= nodes[nodes.length - 1].y) return nodes[nodes.length - 1].r;
  for (let index = 0; index < nodes.length - 1; index += 1) {
    const upper = nodes[index];
    const lower = nodes[index + 1];
    if (y <= upper.y && y >= lower.y) {
      const t = (upper.y - y) / (upper.y - lower.y);
      const s = t * t * (3 - 2 * t);
      return upper.r + (lower.r - upper.r) * s;
    }
  }
  return nodes[nodes.length - 1].r;
}

export function clampNumber(value, min, max) {
  return clamp(value, min, max);
}
