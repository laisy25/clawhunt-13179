import * as THREE from 'three';
import fittingData from '../../inputs/fitting-data.json';
import './style.css';
import { createStage, CAMERA_PRESETS, LOOK_CAMERA } from './scene.js';
import { createFabricTextures } from './fabrics.js';
import { buildMannequin, disposeMannequin } from './mannequin.js';
import { createGarment } from './garments.js';
import {
  SLOT_LABELS,
  SLOT_ORDER,
  computeFitRows,
  getBody,
  getGarment,
  makeBodyProfile,
  summarizeFit,
} from './fit.js';

const data = fittingData;
const BUILD = '1.0.0';
const SLOT_NAMES = { top: '上装', bottom: '下装', outer: '外套' };
const STATUS_CLASS = { 合身: 'status-fit', 偏紧: 'status-tight', 宽松: 'status-loose' };
const FLAT_GARMENT_ORDER = ['shirt', 'knit', 'trousers', 'skirt', 'trench'];

const app = document.getElementById('app');
const dom = {
  canvas: document.getElementById('scene'),
  loader: document.getElementById('loader'),
  fatal: document.getElementById('fatal'),
  fatalMessage: document.getElementById('fatalMessage'),
  helpButton: document.getElementById('helpButton'),
  helpDialog: document.getElementById('helpDialog'),
  helpClose: document.getElementById('helpClose'),
  sheet: document.getElementById('sheet'),
  sheetHead: document.querySelector('.sheet-head'),
  openSheet: document.getElementById('openSheet'),
  closeSheet: document.getElementById('closeSheet'),
  topOptions: document.getElementById('topOptions'),
  bottomOptions: document.getElementById('bottomOptions'),
  topSwatches: document.getElementById('topSwatches'),
  bottomSwatches: document.getElementById('bottomSwatches'),
  outerSwatches: document.getElementById('outerSwatches'),
  topValue: document.getElementById('topValue'),
  bottomValue: document.getElementById('bottomValue'),
  sizeValue: document.getElementById('sizeValue'),
  bodyValue: document.getElementById('bodyValue'),
  outerToggle: document.getElementById('outerToggle'),
  outerToggleLabel: document.getElementById('outerToggleLabel'),
  sizeOptions: document.getElementById('sizeOptions'),
  bodyOptions: document.getElementById('bodyOptions'),
  cameraOptions: document.getElementById('cameraOptions'),
  cameraValue: document.getElementById('cameraValue'),
  autoRotateButton: document.getElementById('autoRotateButton'),
  fitSummary: document.getElementById('fitSummary'),
  fitList: document.getElementById('fitList'),
  fabricNote: document.getElementById('fabricNote'),
  bodyReadout: document.getElementById('bodyReadout'),
  saveLookButton: document.getElementById('saveLookButton'),
  saveLookMobile: document.getElementById('saveLookMobile'),
  toast: document.getElementById('toast'),
};

const mobileMedia = window.matchMedia('(max-width: 860px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  ready: false,
  error: null,
  readyMs: null,
  startedAt: performance.now(),
  build: BUILD,
  size: data.defaults.size,
  bodyPreset: data.defaults.body,
  look: {
    top: data.defaults.top,
    bottom: data.defaults.bottom,
    outer: data.defaults.outer,
  },
  colorIndex: { ...data.defaults.colorIndex },
  fitRows: [],
  fitSummary: { 偏紧: 0, 合身: 0, 宽松: 0, total: 0 },
  autoRotate: false,
  cameraPreset: 'reset',
  sheetOpen: false,
  lastLook: null,
  frame: 0,
  avgFrameMs: 16.7,
  fps: 60,
  renderInfo: null,
  model: null,
};

const stage = {
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  key: null,
};
let fabricTextures = null;
let bodyMaterial = null;
let shared = null;
let mannequinRoot = null;
let garmentRoot = null;
let currentMannequin = null;
let currentGarments = [];
let currentBody = null;
let currentProfile = null;
let currentGarmentStats = [];
let tween = null;
let toastTimer = null;
let optionRefs = { top: new Map(), bottom: new Map() };
let swatchCache = { top: '', bottom: '', outer: '' };

const optionButtons = { top: new Map(), bottom: new Map() };
const sizeButtons = new Map();
const bodyButtons = new Map();
const cameraButtons = new Map();

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const round2 = (value) => Math.round(value * 100) / 100;

function sideOf(slot) {
  return ['top', 'bottom', 'outer'].includes(slot);
}

function selectedGarment(slot) {
  if (slot === 'outer') return state.look.outer;
  return state.look[slot];
}

function colorOf(slot) {
  const id = selectedGarment(slot);
  if (!id) return null;
  const garment = getGarment(data, id);
  return garment.colors[(state.colorIndex[slot] ?? 0) % garment.colors.length];
}

function activeSlots() {
  const slots = ['top', 'bottom'];
  if (state.look.outer) slots.push('outer');
  return slots;
}

function getCameraState() {
  if (!stage.camera || !stage.controls) {
    return { azimuth: 0, polar: 0, distance: 0, position: [0, 0, 0], target: [0, 0, 0] };
  }
  const target = stage.controls.target;
  const offset = stage.camera.position.clone().sub(target);
  return {
    azimuth: round2(Math.atan2(offset.x, offset.z)),
    polar: round2(Math.acos(clamp(offset.y / Math.max(offset.length(), 1e-6), -1, 1))),
    distance: round2(offset.length()),
    position: stage.camera.position.toArray().map(round2),
    target: target.toArray().map(round2),
  };
}

// --------------------------------------------------------------------- UI setup

function makeOption(slot, id) {
  const garment = getGarment(data, id);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'option';
  button.dataset.slot = slot;
  button.dataset.garment = id;
  button.setAttribute('aria-pressed', 'false');
  const index = FLAT_GARMENT_ORDER.indexOf(id) + 1;
  button.innerHTML = `<span class="option-index">${String(index).padStart(2, '0')}</span>
    <span class="option-text">
      <span class="option-name">${garment.name}</span>
      <span class="option-en">${garment.en} · ${garment.fabricName}</span>
    </span>`;
  button.addEventListener('click', () => selectGarment(slot, id));
  return button;
}

function buildOptions() {
  for (const slot of ['top', 'bottom']) {
    const container = slot === 'top' ? dom.topOptions : dom.bottomOptions;
    for (const id of data.slotOrder[slot]) {
      const button = makeOption(slot, id);
      container.appendChild(button);
      optionButtons[slot].set(id, button);
    }
  }

  for (const size of data.sizes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.size = size;
    button.textContent = size;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => setSize(size));
    dom.sizeOptions.appendChild(button);
    sizeButtons.set(size, button);
  }

  for (const [preset, body] of Object.entries(data.body.presets)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'body-option';
    button.dataset.body = preset;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = `<strong>${body.label}</strong><small>${body.chest} / ${body.waist} / ${body.hip}</small>`;
    button.setAttribute('aria-label', `${body.label}体型：胸围 ${body.chest}、腰围 ${body.waist}、臀围 ${body.hip} 厘米`);
    button.addEventListener('click', () => setBody(preset));
    dom.bodyOptions.appendChild(button);
    bodyButtons.set(preset, button);
  }

  const cameraOrder = [
    ['front', '正面'],
    ['side', '侧面'],
    ['back', '背面'],
    ['reset', '复位'],
  ];
  for (const [name, label] of cameraOrder) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.camera = name;
    button.textContent = label;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => setCameraPreset(name));
    dom.cameraOptions.appendChild(button);
    cameraButtons.set(name, button);
  }
}

function makeSwatch(slot, index, color) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'swatch';
  button.dataset.slot = slot;
  button.dataset.color = String(index);
  button.style.setProperty('--swatch', color.hex);
  button.setAttribute('aria-label', `${SLOT_NAMES[slot]}颜色：${color.name} ${color.en}`);
  button.title = `${color.name} ${color.en}`;
  button.addEventListener('click', () => setColor(slot, index));
  return button;
}

function syncSwatches(slot) {
  const id = slot === 'outer' ? state.look.outer ?? data.slotOrder.outer[0] : selectedGarment(slot);
  const garment = id ? getGarment(data, id) : null;
  const container =
    slot === 'top' ? dom.topSwatches : slot === 'bottom' ? dom.bottomSwatches : dom.outerSwatches;
  if (!garment) {
    container.innerHTML = '';
    swatchCache[slot] = '';
    return;
  }
  const cacheKey = `${slot}:${garment.name}:${garment.colors.map((color) => color.hex).join(',')}`;
  if (swatchCache[slot] !== cacheKey) {
    container.innerHTML = '';
    garment.colors.forEach((color, index) => {
      container.appendChild(makeSwatch(slot, index, color));
    });
    swatchCache[slot] = cacheKey;
  }
  const activeIndex = state.colorIndex[slot] ?? 0;
  for (const button of container.querySelectorAll('.swatch')) {
    const index = Number(button.dataset.color);
    button.setAttribute('aria-pressed', String(index === activeIndex));
    button.disabled = slot === 'outer' && !state.look.outer;
  }
}

function buildFitPanel() {
  const rows = state.fitRows;
  const summary = state.fitSummary;
  const chips = [
    `<span class="count-chip"><b>${rows.length}</b> 件</span>`,
    `<span class="count-chip"><b>${summary.合身}</b> 合身</span>`,
    `<span class="count-chip ${summary.偏紧 ? 'tight' : ''}"><b>${summary.偏紧}</b> 偏紧</span>`,
    `<span class="count-chip"><b>${summary.宽松}</b> 宽松</span>`,
  ];
  dom.fitSummary.innerHTML = chips.join('');

  dom.fitList.innerHTML = rows
    .map((row) => {
      const garment = getGarment(data, row.garmentId);
      const color = colorOf(row.slot);
      const dimensions = row.dimensions
        .map(
          (dimension) => `<div class="dim-row">
            <span class="dim-label">${dimension.label}</span>
            <span class="dim-values"><b>${dimension.garmentCm}</b> / ${dimension.bodyCm}</span>
            <span class="dim-ease">${dimension.easeCm > 0 ? '+' : ''}${dimension.easeCm}</span>
            <span class="status ${STATUS_CLASS[dimension.status]}">${dimension.status}</span>
          </div>`,
        )
        .join('');
      return `<div class="fit-item" data-fit-slot="${row.slot}" data-fit-garment="${row.garmentId}">
        <div class="fit-head">
          <span class="fit-swatch" style="--swatch:${color?.hex ?? '#888'}"></span>
          <span class="fit-name">${garment.name}</span>
          <span class="fit-meta">${row.size} · ${color?.name ?? ''}</span>
        </div>
        ${dimensions}
      </div>`;
    })
    .join('');

  const topGarment = getGarment(data, state.look.top);
  const topColor = colorOf('top');
  dom.fabricNote.innerHTML = `<b>${SLOT_LABELS.top}</b> ${topGarment.name} · ${topGarment.fabricName} / ${topGarment.fabric.toUpperCase()} · ${topColor?.name ?? ''}<br />
    版型阈值与全部 45 组试穿读数来自同一份 <code>fitting-data.json</code>。`;
  const body = getBody(data, state.bodyPreset);
  dom.bodyReadout.innerHTML = `体型 ${body.label} · 胸围 ${body.chest} / 腰围 ${body.waist} / 臀围 ${body.hip} cm · 身高 ${data.body.heightCm} cm（固定）`;
}

function updateUI() {
  for (const slot of ['top', 'bottom']) {
    for (const [id, button] of optionButtons[slot]) {
      button.setAttribute('aria-pressed', String(selectedGarment(slot) === id));
    }
  }
  for (const slot of ['top', 'bottom', 'outer']) syncSwatches(slot);

  dom.topValue.textContent = selectedGarment('top') ? getGarment(data, state.look.top).name : '—';
  dom.bottomValue.textContent = selectedGarment('bottom') ? getGarment(data, state.look.bottom).name : '—';
  dom.sizeValue.textContent = state.size;
  dom.bodyValue.textContent = getBody(data, state.bodyPreset).label;
  dom.outerToggle.setAttribute('aria-pressed', String(Boolean(state.look.outer)));
  dom.outerToggleLabel.textContent = state.look.outer ? '已叠穿' : '不穿';

  for (const [size, button] of sizeButtons) {
    button.setAttribute('aria-pressed', String(size === state.size));
  }
  for (const [preset, button] of bodyButtons) {
    button.setAttribute('aria-pressed', String(preset === state.bodyPreset));
  }
  const cameraLabel = { front: '正面', side: '侧面', back: '背面', reset: '斜侧', custom: '自由' };
  for (const [name, button] of cameraButtons) {
    button.setAttribute('aria-pressed', String(name === state.cameraPreset));
  }
  dom.cameraValue.textContent = cameraLabel[state.cameraPreset] ?? '自由';
  dom.autoRotateButton.setAttribute('aria-pressed', String(state.autoRotate));
  buildFitPanel();
  syncSheet();
}

// --------------------------------------------------------------- 3D construction

function disposeLook() {
  for (const garment of currentGarments) {
    garmentRoot.remove(garment.group);
    garment.dispose();
  }
  currentGarments = [];
  currentGarmentStats = [];
}

function buildLook() {
  disposeLook();
  const body = currentBody;
  const profile = currentProfile;
  for (const slot of activeSlots()) {
    const id = selectedGarment(slot);
    if (!id) continue;
    const garment = createGarment({
      data,
      garmentId: id,
      size: state.size,
      colorIndex: state.colorIndex[slot] ?? 0,
      body,
      profile,
      fabricTextures,
      shared,
    });
    garmentRoot.add(garment.group);
    currentGarments.push(garment);
    currentGarmentStats.push(garment.stats);
  }
  state.fitRows = computeFitRows(data, {
    bodyPreset: state.bodyPreset,
    size: state.size,
    top: state.look.top,
    bottom: state.look.bottom,
    outer: state.look.outer,
  });
  state.fitSummary = summarizeFit(state.fitRows);
  if (stage.renderer) stage.renderer.shadowMap.needsUpdate = true;
  updateUI();
}

function buildBody() {
  currentBody = getBody(data, state.bodyPreset);
  currentProfile = makeBodyProfile(currentBody);
  if (currentMannequin) {
    mannequinRoot.remove(currentMannequin);
    disposeMannequin(currentMannequin);
  }
  currentMannequin = buildMannequin({
    profile: currentProfile,
    body: currentBody,
    material: bodyMaterial,
  });
  mannequinRoot.add(currentMannequin);
  if (stage.renderer) stage.renderer.shadowMap.needsUpdate = true;
  buildLook();
}

// ------------------------------------------------------------------ state changes

function selectGarment(slot, id) {
  if (!['top', 'bottom'].includes(slot)) return;
  if (!data.slotOrder[slot].includes(id)) return;
  state.look[slot] = id;
  buildLook();
}

function setOuter(enabled) {
  state.look.outer = enabled ? data.slotOrder.outer[0] : null;
  buildLook();
}

function setSize(size) {
  if (!data.sizes.includes(size)) return;
  state.size = size;
  buildLook();
}

function setBody(preset) {
  if (!data.body.presets[preset]) return;
  state.bodyPreset = preset;
  buildBody();
}

function setColor(slot, index) {
  const id = selectedGarment(slot);
  if (!id) return;
  const garment = getGarment(data, id);
  if (!Number.isInteger(index) || index < 0 || index >= garment.colors.length) return;
  state.colorIndex[slot] = index;
  buildLook();
}

function setAutoRotate(enabled) {
  state.autoRotate = Boolean(enabled);
  if (stage.controls) stage.controls.autoRotate = state.autoRotate;
  updateUI();
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function cancelTween() {
  tween = null;
}

function setCameraPreset(name, animate = true) {
  if (!CAMERA_PRESETS[name]) return;
  cancelTween();
  state.autoRotate = false;
  if (stage.controls) stage.controls.autoRotate = false;
  state.cameraPreset = name;
  const preset = CAMERA_PRESETS[name];
  if (!animate || reducedMotion) {
    stage.camera.position.set(...preset.position);
    stage.controls.target.set(...preset.target);
    stage.controls.update();
  } else {
    const target = new THREE.Vector3(...preset.target);
    tween = {
      name,
      start: performance.now(),
      duration: 620,
      fromPosition: stage.camera.position.clone(),
      toPosition: new THREE.Vector3(...preset.position),
      fromTarget: stage.controls.target.clone(),
      toTarget: target,
    };
  }
  updateUI();
}

function updateTween(now) {
  if (!tween) return;
  const progress = clamp((now - tween.start) / tween.duration, 0, 1);
  const eased = easeInOutCubic(progress);
  stage.camera.position.lerpVectors(tween.fromPosition, tween.toPosition, eased);
  stage.controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
  if (progress >= 1) tween = null;
}

// -------------------------------------------------------------------- look PNG

function triggerDownload(dataUrl, filename) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function saveLook() {
  if (!state.ready || !stage.renderer) return null;
  const renderer = stage.renderer;
  const camera = stage.camera;
  const controls = stage.controls;
  const previous = {
    width: window.innerWidth,
    height: window.innerHeight,
    pixelRatio: renderer.getPixelRatio(),
    aspect: camera.aspect,
    fov: camera.fov,
    position: camera.position.clone(),
    target: controls.target.clone(),
    autoRotate: controls.autoRotate,
    autoRotateState: state.autoRotate,
  };

  controls.autoRotate = false;
  renderer.setPixelRatio(1);
  renderer.setSize(LOOK_CAMERA.width, LOOK_CAMERA.height, false);
  camera.aspect = LOOK_CAMERA.width / LOOK_CAMERA.height;
  camera.fov = LOOK_CAMERA.fov;
  camera.position.set(...LOOK_CAMERA.position);
  camera.lookAt(new THREE.Vector3(...LOOK_CAMERA.target));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  renderer.render(stage.scene, camera);

  let dataUrl = null;
  try {
    dataUrl = dom.canvas.toDataURL('image/png');
  } catch (error) {
    console.error('Look export failed', error);
  }

  renderer.setPixelRatio(previous.pixelRatio);
  renderer.setSize(previous.width, previous.height, false);
  camera.aspect = previous.aspect;
  camera.fov = previous.fov;
  camera.position.copy(previous.position);
  controls.target.copy(previous.target);
  controls.autoRotate = previous.autoRotate;
  state.autoRotate = previous.autoRotateState;
  controls.update();
  camera.updateMatrixWorld(true);
  renderer.render(stage.scene, camera);

  if (!dataUrl) {
    showToast('造型导出失败，请重试。');
    return null;
  }

  const bytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const filename = `MARGIN03_${state.look.top}-${state.look.bottom}${state.look.outer ? '-trench' : ''}_${state.size}_${stamp}.png`;
  state.lastLook = {
    width: LOOK_CAMERA.width,
    height: LOOK_CAMERA.height,
    bytes,
    filename,
    at: Date.now(),
  };
  triggerDownload(dataUrl, filename);
  showToast(`已保存 ${LOOK_CAMERA.width} × ${LOOK_CAMERA.height} PNG · ${Math.round(bytes / 1024)} KB`);
  return state.lastLook;
}

function showToast(message) {
  dom.toast.textContent = message;
  dom.toast.classList.add('is-visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('is-visible');
  }, 2800);
}

// ---------------------------------------------------------------------- sheet/UI

function syncSheet() {
  const mobile = mobileMedia.matches;
  const open = mobile && state.sheetOpen;
  dom.sheet.classList.toggle('is-open', open);
  dom.sheet.setAttribute('aria-hidden', mobile && !open ? 'true' : 'false');
  // inert is supported in current Chromium; assigning it is harmless elsewhere.
  dom.sheet.inert = mobile && !open;
}

function openSheet() {
  state.sheetOpen = true;
  syncSheet();
  requestAnimationFrame(() => dom.closeSheet?.focus());
}

function closeSheet() {
  state.sheetOpen = false;
  syncSheet();
  dom.openSheet?.focus();
}

function cycleBody() {
  const presets = Object.keys(data.body.presets);
  const current = presets.indexOf(state.bodyPreset);
  setBody(presets[(current + 1) % presets.length]);
}

// ----------------------------------------------------------------------- events

function bindEvents() {
  dom.outerToggle.addEventListener('click', () => setOuter(!state.look.outer));
  dom.autoRotateButton.addEventListener('click', () => setAutoRotate(!state.autoRotate));
  dom.saveLookButton.addEventListener('click', saveLook);
  dom.saveLookMobile.addEventListener('click', saveLook);
  dom.openSheet.addEventListener('click', openSheet);
  dom.closeSheet.addEventListener('click', closeSheet);
  dom.helpButton.addEventListener('click', () => {
    if (dom.helpDialog.open) dom.helpDialog.close();
    else dom.helpDialog.showModal();
  });
  dom.helpClose.addEventListener('click', () => dom.helpDialog.close());
  dom.helpDialog.addEventListener('click', (event) => {
    if (event.target === dom.helpDialog) dom.helpDialog.close();
  });

  window.addEventListener('resize', () => {
    if (!stage.renderer) return;
    stage.resize();
    syncSheet();
  });

  mobileMedia.addEventListener('change', () => {
    state.sheetOpen = false;
    syncSheet();
  });

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (dom.helpDialog.open) return;
    const target = event.target;
    if (target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    const key = event.key.toLowerCase();
    const actions = {
      1: () => selectGarment('top', 'shirt'),
      2: () => selectGarment('top', 'knit'),
      3: () => selectGarment('bottom', 'trousers'),
      4: () => selectGarment('bottom', 'skirt'),
      o: () => setOuter(!state.look.outer),
      v: cycleBody,
      f: () => setCameraPreset('front'),
      x: () => setCameraPreset('side'),
      b: () => setCameraPreset('back'),
      r: () => setCameraPreset('reset'),
      a: () => setAutoRotate(!state.autoRotate),
      p: saveLook,
      '?': () => {
        if (!dom.helpDialog.open) dom.helpDialog.showModal();
      },
      escape: () => {
        if (state.sheetOpen) closeSheet();
      },
    };
    const action = actions[key];
    if (action) {
      event.preventDefault();
      action();
    }
  });
}

// --------------------------------------------------------------------- rendering

function frame(now) {
  const deltaMs = Math.min(now - (frame.last ?? now), 100);
  frame.last = now;
  state.frame += 1;
  if (state.frame > 8) {
    state.avgFrameMs += (deltaMs - state.avgFrameMs) * 0.05;
    state.fps = 1000 / Math.max(state.avgFrameMs, 0.001);
  }
  updateTween(now);
  if (!tween) stage.controls.update(deltaMs / 1000);
  else stage.controls.update(0);
  stage.renderer.render(stage.scene, stage.camera);
  const info = stage.renderer.info;
  state.renderInfo = {
    calls: info.render.calls,
    triangles: info.render.triangles,
    points: info.render.points,
    lines: info.render.lines,
    geometries: info.memory.geometries,
    textures: info.memory.textures,
  };
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------- public API

function buildApi() {
  const api = {
    getState() {
      const camera = getCameraState();
      const info = state.renderInfo ?? {};
      return {
        name: 'MARGIN 03',
        build: state.build,
        ready: state.ready,
        error: state.error,
        readyMs: state.readyMs,
        look: {
          top: state.look.top,
          bottom: state.look.bottom,
          outer: state.look.outer,
        },
        size: state.size,
        bodyPreset: state.bodyPreset,
        body: currentBody ? { ...currentBody } : getBody(data, state.bodyPreset),
        sizes: [...data.sizes],
        fit: state.fitRows.map((row) => ({
          ...row,
          dimensions: row.dimensions.map((dimension) => ({ ...dimension })),
        })),
        fitSummary: { ...state.fitSummary },
        colors: Object.fromEntries(
          activeSlots().map((slot) => [
            slot,
            {
              index: state.colorIndex[slot] ?? 0,
              ...colorOf(slot),
            },
          ]),
        ),
        garments: currentGarments.map((garment) => ({
          id: garment.id,
          ...garment.stats,
          bbox: {
            ...garment.stats.bbox,
            min: [...garment.stats.bbox.min],
            max: [...garment.stats.bbox.max],
            size: [...garment.stats.bbox.size],
          },
        })),
        garmentIds: currentGarments.map((garment) => garment.id),
        camera,
        cameraPreset: state.cameraPreset,
        autoRotate: state.autoRotate,
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          dpr: Math.min(window.devicePixelRatio || 1, 2),
        },
        renderer: {
          calls: info.calls ?? 0,
          triangles: info.triangles ?? 0,
          geometries: info.geometries ?? 0,
          textures: info.textures ?? 0,
          pixelRatio: stage.renderer?.getPixelRatio?.() ?? 0,
          webgl2: stage.renderer ? Boolean(stage.renderer.capabilities?.isWebGL2 ?? true) : false,
          shadows: Boolean(stage.renderer?.shadowMap?.enabled),
        },
        quality: {
          shadowMapSize: 2048,
          environment: 'RoomEnvironment (PMREM)',
          toneMapping: 'ACESFilmic',
        },
        fps: round2(state.fps),
        avgFrameMs: round2(state.avgFrameMs),
        frame: state.frame,
        lastLook: state.lastLook,
        reducedMotion,
        mobile: mobileMedia.matches,
        sheetOpen: state.sheetOpen,
        geometry: {
          sharedButtonGeometry: shared?.buttonGeometry?.attributes?.position?.count ?? 0,
        },
      };
    },
    setTop(id) {
      selectGarment('top', id);
    },
    setBottom(id) {
      selectGarment('bottom', id);
    },
    setOuter(enabled) {
      setOuter(Boolean(enabled));
    },
    setSize(size) {
      setSize(size);
    },
    setColor(slot, index) {
      setColor(slot, Number(index));
    },
    setBody(preset) {
      setBody(preset);
    },
    setCameraPreset(name, animate = true) {
      setCameraPreset(name, animate);
    },
    resetCamera() {
      setCameraPreset('reset', false);
    },
    setAutoRotate(enabled) {
      setAutoRotate(Boolean(enabled));
    },
    saveLook() {
      return saveLook();
    },
    getFitRows() {
      return this.getState().fit;
    },
    getCamera: getCameraState,
  };
  window.__MARGIN__ = api;
  return api;
}

// ------------------------------------------------------------------------- boot

function showFatal(error) {
  state.error = String(error?.message ?? error);
  state.ready = false;
  app.dataset.ready = 'error';
  if (dom.loader) dom.loader.hidden = true;
  if (dom.fatal) {
    dom.fatal.hidden = false;
    if (dom.fatalMessage) {
      dom.fatalMessage.textContent = `${dom.fatalMessage.textContent} (${state.error})`;
    }
  }
  console.error(error);
}

function start() {
  buildApi();
  if (!window.WebGL2RenderingContext) {
    throw new Error('WebGL2RenderingContext is not available');
  }
  const s = createStage(dom.canvas);
  stage.renderer = s.renderer;
  stage.scene = s.scene;
  stage.camera = s.camera;
  stage.controls = s.controls;
  stage.key = s.key;
  stage.resize = s.resize;

  fabricTextures = createFabricTextures(stage.renderer);
  bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: '#d8ccba',
    roughness: 0.58,
    metalness: 0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.62,
    envMapIntensity: 0.8,
  });
  shared = {
    buttonGeometry: new THREE.CylinderGeometry(0.0052, 0.0052, 0.0024, 16),
    buttonMaterial: new THREE.MeshStandardMaterial({
      color: '#4b4136',
      roughness: 0.42,
      metalness: 0.25,
    }),
    metalMaterial: new THREE.MeshStandardMaterial({
      color: '#9c8259',
      roughness: 0.32,
      metalness: 0.85,
    }),
    leatherMaterial: new THREE.MeshStandardMaterial({
      color: '#574334',
      roughness: 0.58,
      metalness: 0.05,
    }),
  };

  mannequinRoot = new THREE.Group();
  mannequinRoot.name = 'mannequin-root';
  mannequinRoot.position.y = 0.08;
  stage.scene.add(mannequinRoot);

  garmentRoot = new THREE.Group();
  garmentRoot.name = 'garment-root';
  mannequinRoot.add(garmentRoot);

  buildOptions();
  bindEvents();
  buildBody();

  stage.controls.addEventListener('start', () => {
    if (tween) cancelTween();
    state.cameraPreset = 'custom';
    updateUI();
  });

  stage.renderer.compile(stage.scene, stage.camera);
  stage.renderer.shadowMap.needsUpdate = true;
  stage.renderer.render(stage.scene, stage.camera);

  state.readyMs = Math.round(performance.now() - state.startedAt);
  state.ready = true;
  app.dataset.ready = 'true';
  if (dom.loader) dom.loader.hidden = true;
  updateUI();
  requestAnimationFrame(frame);
}

try {
  start();
} catch (error) {
  showFatal(error);
}

window.addEventListener('error', (event) => {
  if (!state.ready && event.error) showFatal(event.error);
});
