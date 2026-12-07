// Isolated Monster Library for Chronicle Keeper Studio.
// Reads strictly from ./studio/monster-library/ (never touches main game data or assets/mobs).

const ZONE_COLORS = {
  'Citadel of Ash': '#e67e51',
  'Sunlit Glade': '#69d98c',
};

const ELEMENT_COLORS = {
  Fire: '#f48448',
  Ice: '#6bd8f8',
  Lightning: '#f2d36b',
  Wind: '#7ae8ad',
  Earth: '#cfa06b',
  Light: '#f8e6a2',
  Dark: '#b686f5',
  Water: '#5cc4f5',
  Nature: '#69d98c',
  Poison: '#9ae66e',
  Physical: '#d5dce8',
  Neutral: '#b6bcc8',
};

const BACKDROPS = {
  citadel: { label: 'Citadel of Ash', src: './assets/hd2d/stage_b_wide.png' },
  glade: { label: 'Sunlit Glade', src: './assets/hd2d/stage_forest_wide.png' },
  dark: { label: 'Dark Studio', src: null },
};

const CLIP_LABELS = {
  idle: 'Idle',
  charge: 'Charge',
  attack: 'Attack',
  hurt: 'Hurt',
  special: 'Special',
};

const RIG_PAD = 44;
const PAGE_SIZE = 120;

const defaults = {
  catalog: null,
  q: '',
  zone: 'All',
  weakness: 'All',
  tier: 'all', // all | boss | regular | v2 | v1
  sort: 'default', // default | name | hp | size
  tileSize: 'large', // medium | large | xlarge
  selectedId: null,
  inspectorOpen: false,
  backdrop: 'citadel',
  clip: 'idle',
  playing: true,
  speed: 1,
  time: 0,
  zoom: 1,
  showPivots: false,
  showScaleRef: true,
  renderedCount: PAGE_SIZE,
  triageFilter: 'all', // all | delete | upgrade | untagged
  scrollTop: 0,
};

const libraries = [false, true].map(v2 => ({ ...defaults, v2,
  title: v2 ? 'Monster Library V2' : 'Monster Library',
  base: './studio/monster-library' + (v2 ? '-v2' : ''),
  triageKey: v2 ? 'ck-mlib-triage-v2' : 'ck-mlib-triage-v1',
  triage: null,
}));

function ensureTriage(state) {
  if (state.triage) return state.triage;
  const del = new Set();
  const upg = new Set();
  try {
    const raw = localStorage.getItem(state.triageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.delete)) {
        for (const id of parsed.delete) if (typeof id === 'string' && id) del.add(id);
      }
      if (Array.isArray(parsed?.upgrade)) {
        for (const id of parsed.upgrade) if (typeof id === 'string' && id && !del.has(id)) upg.add(id);
      }
    }
  } catch { /* ignore malformed storage */ }
  state.triage = { delete: del, upgrade: upg };
  return state.triage;
}

function saveTriage(state) {
  const triage = ensureTriage(state);
  try {
    localStorage.setItem(state.triageKey, JSON.stringify({
      delete: [...triage.delete],
      upgrade: [...triage.upgrade],
    }));
  } catch { /* ignore storage quota */ }
}

function getTriageTag(state, id) {
  const triage = ensureTriage(state);
  if (triage.delete.has(id)) return 'delete';
  if (triage.upgrade.has(id)) return 'upgrade';
  return null;
}
let renderVersion = 0;
let catalogTimer = 0;
const specCache = new Map();
const bgCache = new Map();
let rafId = 0;
let keyHandler = null;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load ' + src));
    img.src = src;
  });
}

function getBackdropImg(key) {
  const spec = BACKDROPS[key];
  if (!spec?.src) return null;
  if (!bgCache.has(key)) {
    bgCache.set(key, { img: null, loading: true });
    loadImg(spec.src).then((img) => bgCache.set(key, { img, loading: false })).catch(() => {});
  }
  return bgCache.get(key)?.img ?? null;
}

async function ensureCatalog(state) {
  if (!state.v2 && state.catalog) return state.catalog;
  const res = await fetch(state.base + '/catalog.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Monster Library catalog not found. Restart the Studio server if it was already running.');
  state.catalog = await res.json();
  return state.catalog;
}

async function loadMonsterRig(mobId, state) {
  const base = `${state.base}/assets/${encodeURIComponent(mobId)}`;
  if (specCache.has(base)) return specCache.get(base);
  const promise = (async () => {
    const res = await fetch(`${base}/spec.json`);
    if (!res.ok) throw new Error(`Spec not found for ${mobId}`);
    const spec = await res.json();
    const layers = spec.manifest?.layers || [];
    const pairs = await Promise.all(
      layers.map(async (layer) => [layer, await loadImg(`${base}/${encodeURIComponent(layer)}.png`)])
    );
    const parts = Object.fromEntries(pairs);
    return { spec, parts };
  })();
  specCache.set(base, promise);
  return promise;
}

function sampleTrack(keys, u) {
  if (!keys || !keys.length) return [0, 0, 0, 1, 1];
  if (u <= keys[0][0]) return keys[0].slice(1);
  const last = keys[keys.length - 1];
  if (u >= last[0]) return last.slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (u <= b[0]) {
      const span = Math.max(1e-5, b[0] - a[0]);
      const t = (u - a[0]) / span;
      const ease = b[6];
      const s = ease === 'out' ? 1 - (1 - t) * (1 - t) * (1 - t)
        : ease === 'in' ? t * t * t
        : ease === 'lin' ? t
        : t * t * (3 - 2 * t);
      return [
        a[1] + (b[1] - a[1]) * s,
        a[2] + (b[2] - a[2]) * s,
        a[3] + (b[3] - a[3]) * s,
        a[4] + (b[4] - a[4]) * s,
        a[5] + (b[5] - a[5]) * s,
      ];
    }
  }
  return last.slice(1);
}

function solveBones(cfg, clipName, clipTime) {
  const clip = cfg.clips?.[clipName] ?? cfg.clips?.idle;
  if (!clip) return {};
  const dur = Math.max(0.05, clip.duration || 1);
  const u = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);
  const mats = {};
  const mul = (p, q) => [
    p[0] * q[0] + p[2] * q[1],
    p[1] * q[0] + p[3] * q[1],
    p[0] * q[2] + p[2] * q[3],
    p[1] * q[2] + p[3] * q[3],
    p[0] * q[4] + p[2] * q[5] + p[4],
    p[1] * q[4] + p[3] * q[5] + p[5],
  ];
  const resolve = (id) => {
    if (mats[id]) return mats[id];
    const bone = cfg.bones?.[id];
    if (!bone) return (mats[id] = [1, 0, 0, 1, 0, 0]);
    const [px, py] = bone.pivot || [0, 0];
    const [dx, dy, rotDeg, sx, sy] = sampleTrack(clip.tracks?.[id], u);
    const rad = rotDeg * Math.PI / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const a = c * sx;
    const b = s * sx;
    const cc = -s * sy;
    const d = c * sy;
    const tx = px + dx - (a * px + cc * py);
    const ty = py + dy - (b * px + d * py);
    const local = [a, b, cc, d, tx, ty];
    mats[id] = bone.parent ? mul(resolve(bone.parent), local) : local;
    return mats[id];
  };
  for (const id of cfg.layers || []) resolve(id);
  return mats;
}

function filterMonsters(monsters, state) {
  const q = state.q.trim().toLowerCase();
  const triage = ensureTriage(state);
  const out = monsters.filter((m) => {
    if (state.triageFilter === 'delete' && !triage.delete.has(m.id)) return false;
    if (state.triageFilter === 'upgrade' && !triage.upgrade.has(m.id)) return false;
    if (state.triageFilter === 'untagged' && (triage.delete.has(m.id) || triage.upgrade.has(m.id))) return false;
    if (state.zone !== 'All' && m.zone !== state.zone) return false;
    if (state.weakness !== 'All' && !m.weak.includes(state.weakness)) return false;
    if (state.tier === 'boss' && !m.boss) return false;
    if (state.tier === 'regular' && m.boss) return false;
    if (state.tier === 'v2' && m.series !== 'v2') return false;
    if (state.tier === 'v1' && m.series !== 'v1') return false;
    if (q) {
      const hay = `${m.name} ${m.id} ${m.zone} ${m.weak.join(' ')} ${m.resist.join(' ')} ${m.moves.join(' ')} ${m.ultimate || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (state.sort === 'name') {
    out.sort((a, b) => a.name.localeCompare(b.name));
  } else if (state.sort === 'hp') {
    out.sort((a, b) => b.hp - a.hp);
  } else if (state.sort === 'size') {
    out.sort((a, b) => (b.size[0] * b.size[1]) - (a.size[0] * a.size[1]));
  }
  return out;
}

function drawHeroScaleGuide(ctx, x, groundY) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, groundY, 12, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235, 226, 206, 0.14)';
  ctx.fillRect(x - 6, groundY - 38, 12, 36);
  ctx.fillRect(x - 4, groundY - 48, 8, 9);
  ctx.strokeStyle = 'rgba(231, 206, 153, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 6.5, groundY - 48.5, 13, 47);
  ctx.fillStyle = 'rgba(231, 206, 153, 0.72)';
  ctx.font = '8px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('48px Hero', x, groundY + 11);
  ctx.restore();
}

export function stopMonsterLibraryLoop() {
  renderVersion++;
  clearInterval(catalogTimer);
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (keyHandler) {
    window.removeEventListener('keydown', keyHandler);
    keyHandler = null;
  }
}

export function renderMonsterLibraryTab(report, v2 = false) {
  const state = libraries[Number(v2)];
  stopMonsterLibraryLoop();
  const root = el('section', 'skill-lib monster-lib');
  root.append(el('p', 'loading', 'Loading isolated Monster Library…'));

  const version = renderVersion;
  ensureCatalog(state).then((catalog) => {
    if (version !== renderVersion) return;
    root.replaceChildren(buildLibraryUI(catalog, report, state));
    if (v2) {
      let checking = false;
      catalogTimer = setInterval(async () => {
        if (checking || document.hidden || state.inspectorOpen) return;
        checking = true;
        try {
          const fresh = await ensureCatalog(state);
          if (version !== renderVersion || !root.isConnected || state.inspectorOpen) return;
          if (fresh.generatedAt !== catalog.generatedAt) root.replaceWith(renderMonsterLibraryTab(report, true));
        } catch (err) {
          if (version === renderVersion) report?.(err.message, true);
        } finally {
          checking = false;
        }
      }, 4000);
    }
    report?.(`${state.title} ready (${catalog.count.toLocaleString('en-US')} staged monsters)`);
  }).catch((err) => {
    root.replaceChildren(el('div', 'skill-lib-empty',
      el('h2', '', 'Monster Library unavailable'),
      el('p', '', err.message),
    ));
  });

  return root;
}

function buildLibraryUI(catalog, report, state) {
  const shell = el('div', 'mlib-shell');

  // --- TOP TOOLBAR (Search, Filters, Tier Chips, Tile Size) ---
  const topBar = el('div', 'mlib-toolbar');

  const titleGroup = el('div', 'mlib-title-group',
    el('h2', '', state.title),
    el('span', 'skill-lib-pill', `${catalog.count.toLocaleString('en-US')} staged`),
    el('span', 'mlib-isolated-note', 'Isolated from main game · click any monster to animate'),
  );

  if (state.v2) {
    const refresh = el('button', 'skill-lib-btn', 'Refresh');
    refresh.type = 'button';
    refresh.onclick = () => shell.parentElement.replaceWith(renderMonsterLibraryTab(report, true));
    titleGroup.append(refresh);
  }
  const searchInput = el('input', 'skill-lib-search mlib-search');
  searchInput.type = 'search';
  searchInput.placeholder = `Search ${catalog.count.toLocaleString('en-US')} monsters, moves, weaknesses…`;
  searchInput.value = state.q;

  const zoneSelect = el('select', 'skill-lib-select compact');
  const zones = state.v2 ? catalog.categories : catalog.zones;
  zoneSelect.append(new Option(`All ${state.v2 ? 'Origins' : 'Zones'} (${zones.length})`, 'All'));
  for (const z of zones) zoneSelect.append(new Option(z, z));
  zoneSelect.value = state.zone;

  const weakSelect = el('select', 'skill-lib-select compact');
  weakSelect.append(new Option('All Weaknesses', 'All'));
  for (const w of catalog.weaknesses) weakSelect.append(new Option(`Weak: ${w}`, w));
  weakSelect.value = state.weakness;

  const sortSelect = el('select', 'skill-lib-select compact');
  sortSelect.append(
    new Option('Sort: Featured', 'default'),
    new Option('Sort: Name (A–Z)', 'name'),
    new Option('Sort: Highest HP', 'hp'),
    new Option('Sort: Largest Size', 'size'),
  );
  sortSelect.value = state.sort;

  const sizeGroup = el('div', 'mlib-size-group');
  const sizeButtons = [
    ['medium', 'M'],
    ['large', 'L'],
    ['xlarge', 'XL'],
  ].map(([sz, lbl]) => {
    const b = el('button', 'skill-lib-chip', lbl);
    b.type = 'button';
    b.title = `${sz[0].toUpperCase() + sz.slice(1)} icons`;
    b.setAttribute('aria-pressed', String(state.tileSize === sz));
    b.addEventListener('click', () => {
      state.tileSize = sz;
      grid.dataset.size = sz;
      sizeButtons.forEach(([k, btn]) => btn.setAttribute('aria-pressed', String(state.tileSize === k)));
    });
    sizeGroup.append(b);
    return [sz, b];
  });

  const filterRow = el('div', 'mlib-filter-row',
    searchInput,
    zoneSelect,
    weakSelect,
    sortSelect,
    sizeGroup,
  );

  const tierBar = el('div', 'mlib-tier-row');
  const tierButtons = [
    ['all', 'All'],
    ['boss', `Bosses (${catalog.bossCount})`],
    ['regular', `Regular (${catalog.regularCount})`],
    ['v2', `V2 (${catalog.v2Count})`],
    ['v1', `V1 (${catalog.v1Count})`],
  ].filter(([k]) => !state.v2 || !['v1','v2'].includes(k)).map(([k, label]) => {
    const b = el('button', 'skill-lib-chip', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(state.tier === k));
    b.addEventListener('click', () => {
      state.tier = k;
      state.renderedCount = PAGE_SIZE;
      tierButtons.forEach(([kk, btn]) => btn.setAttribute('aria-pressed', String(state.tier === kk)));
      refreshGrid();
    });
    tierBar.append(b);
    return [k, b];
  });

  const countLabel = el('span', 'mlib-count');
  tierBar.append(countLabel);

  // --- TRIAGE BAR (Sticky Drag & Drop + Filter Slots) ---
  ensureTriage(state);
  let draggedMobId = null;

  const untaggedBtn = el('button', 'skill-lib-chip mlib-triage-untagged');
  untaggedBtn.type = 'button';
  untaggedBtn.setAttribute('aria-pressed', String(state.triageFilter === 'untagged'));
  untaggedBtn.addEventListener('click', () => {
    state.triageFilter = state.triageFilter === 'untagged' ? 'all' : 'untagged';
    state.renderedCount = PAGE_SIZE;
    syncTriageUI();
    refreshGrid();
  });

  function makeTriageSlot(slotKey, titleText, variantClass) {
    const slot = el('div', `mlib-triage-slot ${variantClass}`);
    slot.dataset.slot = slotKey;
    slot.tabIndex = 0;
    slot.setAttribute('role', 'button');
    slot.setAttribute('aria-pressed', String(state.triageFilter === slotKey));
    slot.title = `Drag monsters here or click to filter ${titleText}`;

    const dot = el('span', 'mlib-triage-dot');
    const label = el('span', 'mlib-triage-label', titleText);
    const count = el('span', 'mlib-triage-count', '0');

    const copyBtn = el('button', 'mlib-triage-action', 'Copy IDs');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const ids = [...ensureTriage(state)[slotKey]];
      if (!ids.length) return;
      const text = ids.join('\n');
      navigator.clipboard?.writeText(text).catch(() => {});
      const prev = copyBtn.textContent;
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { if (copyBtn.isConnected) copyBtn.textContent = prev; }, 1200);
      report?.(`Copied ${ids.length} ${titleText} ID${ids.length === 1 ? '' : 's'} (${state.title})`);
    });

    const clearBtn = el('button', 'mlib-triage-action is-clear', 'Clear');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const set = ensureTriage(state)[slotKey];
      if (!set.size) return;
      set.clear();
      saveTriage(state);
      syncTriageUI();
      refreshGrid();
      report?.(`Cleared ${titleText} list (${state.title})`);
    });

    const mainBtn = el('div', 'mlib-triage-slot-main', dot, label, count);
    const actions = el('div', 'mlib-triage-actions', copyBtn, clearBtn);
    slot.append(mainBtn, actions);

    const toggleFilter = () => {
      state.triageFilter = state.triageFilter === slotKey ? 'all' : slotKey;
      state.renderedCount = PAGE_SIZE;
      syncTriageUI();
      refreshGrid();
    };
    slot.addEventListener('click', toggleFilter);
    slot.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleFilter();
      }
    });

    let dragDepth = 0;
    slot.addEventListener('dragenter', (ev) => {
      ev.preventDefault();
      dragDepth++;
      slot.classList.add('is-drag-over');
    });
    slot.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      slot.classList.add('is-drag-over');
    });
    slot.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) slot.classList.remove('is-drag-over');
    });
    slot.addEventListener('drop', (ev) => {
      ev.preventDefault();
      dragDepth = 0;
      slot.classList.remove('is-drag-over');
      const mobId = ev.dataTransfer?.getData('application/x-ck-mob-id')
        || ev.dataTransfer?.getData('text/plain')
        || draggedMobId;
      if (mobId) setTriageTag(mobId, slotKey);
    });

    return { slot, count, copyBtn, clearBtn };
  }

  const deleteSlot = makeTriageSlot('delete', 'To Delete', 'is-delete');
  const upgradeSlot = makeTriageSlot('upgrade', 'To Upgrade', 'is-upgrade');

  const triageBar = el('div', 'mlib-triage-bar',
    deleteSlot.slot,
    upgradeSlot.slot,
    untaggedBtn,
  );

  function syncTriageUI() {
    const triage = ensureTriage(state);
    const delCount = triage.delete.size;
    const upgCount = triage.upgrade.size;
    const untaggedCount = Math.max(0, catalog.count - delCount - upgCount);

    deleteSlot.count.textContent = delCount.toLocaleString('en-US');
    deleteSlot.copyBtn.disabled = delCount === 0;
    deleteSlot.clearBtn.disabled = delCount === 0;
    deleteSlot.slot.setAttribute('aria-pressed', String(state.triageFilter === 'delete'));

    upgradeSlot.count.textContent = upgCount.toLocaleString('en-US');
    upgradeSlot.copyBtn.disabled = upgCount === 0;
    upgradeSlot.clearBtn.disabled = upgCount === 0;
    upgradeSlot.slot.setAttribute('aria-pressed', String(state.triageFilter === 'upgrade'));

    untaggedBtn.textContent = `Untagged (${untaggedCount.toLocaleString('en-US')})`;
    untaggedBtn.setAttribute('aria-pressed', String(state.triageFilter === 'untagged'));
  }

  topBar.append(titleGroup, filterRow, tierBar, triageBar);

  // --- LARGE ICON GALLERY GRID ---
  const scrollArea = el('div', 'mlib-scroll');
  const grid = el('div', 'mlib-grid');
  grid.dataset.size = state.tileSize;
  scrollArea.append(grid);

  // --- LIVE ANIMATED INSPECTOR MODAL OVERLAY ---
  const overlay = el('div', 'mlib-overlay');
  overlay.hidden = !state.inspectorOpen;

  const modal = el('div', 'mlib-modal');
  overlay.append(modal);

  const modalTop = el('div', 'skill-lib-stage-header');
  const mobHeading = el('div', 'skill-lib-heading');
  const modalActions = el('div', 'skill-lib-controls-group');

  const prevMobBtn = el('button', 'skill-lib-btn', '← Prev');
  prevMobBtn.type = 'button';
  const nextMobBtn = el('button', 'skill-lib-btn', 'Next →');
  nextMobBtn.type = 'button';
  const closeBtn = el('button', 'skill-lib-btn primary', 'Close ✕');
  closeBtn.type = 'button';

  const backdropBar = el('div', 'skill-lib-controls-group');
  const bgButtons = Object.entries(BACKDROPS).map(([key, spec]) => {
    const b = el('button', 'skill-lib-chip', spec.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(state.backdrop === key));
    b.addEventListener('click', () => {
      state.backdrop = key;
      bgButtons.forEach(([k, btn]) => btn.setAttribute('aria-pressed', String(state.backdrop === k)));
    });
    backdropBar.append(b);
    return [key, b];
  });

  modalActions.append(backdropBar, prevMobBtn, nextMobBtn, closeBtn);
  modalTop.append(mobHeading, modalActions);

  const stageFrame = el('div', 'skill-lib-viewport');
  const stageCanvas = el('canvas', 'skill-lib-canvas');
  stageCanvas.width = 480;
  stageCanvas.height = 270;
  const ctx = stageCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  stageFrame.append(stageCanvas);

  const rigWorkCanvas = document.createElement('canvas');
  const rigWorkCtx = rigWorkCanvas.getContext('2d');

  const transport = el('div', 'skill-lib-transport');
  const clipBar = el('div', 'monster-lib-clips');
  const playBtn = el('button', 'skill-lib-btn primary', 'Pause');
  playBtn.type = 'button';
  const replayBtn = el('button', 'skill-lib-btn', 'Replay');
  replayBtn.type = 'button';

  const scrubber = el('input', 'skill-lib-scrubber');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = '100';
  scrubber.step = '1';
  scrubber.value = '0';

  const timeReadout = el('span', 'skill-lib-readout', '0.00s / 0.00s');

  const speedSelect = el('select', 'skill-lib-select compact');
  for (const sp of [0.5, 1, 1.5, 2]) speedSelect.append(new Option(`${sp}×`, String(sp)));
  speedSelect.value = String(state.speed);

  const zoomBtn = el('button', 'skill-lib-chip', state.zoom === 2 ? 'Zoom 2×' : 'Zoom 1×');
  zoomBtn.type = 'button';
  zoomBtn.setAttribute('aria-pressed', String(state.zoom === 2));
  zoomBtn.addEventListener('click', () => {
    state.zoom = state.zoom === 1 ? 2 : 1;
    zoomBtn.textContent = state.zoom === 2 ? 'Zoom 2×' : 'Zoom 1×';
    zoomBtn.setAttribute('aria-pressed', String(state.zoom === 2));
  });

  const pivotBtn = el('button', 'skill-lib-chip', 'Pivots');
  pivotBtn.type = 'button';
  pivotBtn.setAttribute('aria-pressed', String(state.showPivots));
  pivotBtn.addEventListener('click', () => {
    state.showPivots = !state.showPivots;
    pivotBtn.setAttribute('aria-pressed', String(state.showPivots));
  });

  const refBtn = el('button', 'skill-lib-chip', 'Hero Ref');
  refBtn.type = 'button';
  refBtn.setAttribute('aria-pressed', String(state.showScaleRef));
  refBtn.addEventListener('click', () => {
    state.showScaleRef = !state.showScaleRef;
    refBtn.setAttribute('aria-pressed', String(state.showScaleRef));
  });

  transport.append(clipBar, playBtn, replayBtn, scrubber, timeReadout, speedSelect, zoomBtn, pivotBtn, refBtn);

  const detailsCard = el('div', 'skill-lib-details');
  modal.append(modalTop, stageFrame, transport, detailsCard);

  shell.append(topBar, scrollArea, overlay);

  // Active state
  let currentFiltered = [];
  let activeMob = null;
  let activeRig = null;
  let loadErr = null;

  function renderClipButtons(clips) {
    clipBar.replaceChildren();
    const list = clips?.length ? clips : ['idle'];
    if (!list.includes(state.clip)) state.clip = list[0];
    for (const c of list) {
      const b = el('button', 'skill-lib-chip', CLIP_LABELS[c] || c);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.clip === c));
      b.addEventListener('click', () => {
        state.clip = c;
        state.time = 0;
        state.playing = true;
        playBtn.textContent = 'Pause';
        for (const btn of clipBar.children) {
          btn.setAttribute('aria-pressed', String(btn.dataset.clip === state.clip));
        }
      });
      b.dataset.clip = c;
      clipBar.append(b);
    }
  }

  function renderDetails(m, spec) {
    const dotColor = ZONE_COLORS[m.zone] || '#b6bcc8';
    const weakTags = m.weak.map((w) => {
      const dot = el('span', 'skill-lib-dot');
      dot.style.background = ELEMENT_COLORS[w] || '#b6bcc8';
      dot.style.display = 'inline-block';
      dot.style.marginRight = '5px';
      const t = el('span', 'skill-lib-tag', dot, `Weak: ${w}`);
      t.style.color = 'var(--ink)';
      return t;
    });

    mobHeading.replaceChildren(
      el('div', 'skill-lib-name-line',
        el('span', 'skill-lib-dot', ''),
        el('h2', '', m.name),
        el('span', m.boss ? 'skill-lib-tag accent' : 'skill-lib-tag', m.boss ? 'Boss' : 'Regular'),
        el('span', 'skill-lib-tag', m.zone),
        el('span', 'skill-lib-tag', m.series.toUpperCase()),
        ...weakTags,
      ),
      el('p', 'skill-lib-desc', m.ultimate
        ? `Ultimate: ${m.ultimate} · Moves: ${m.moves.join(', ')}`
        : `Moves: ${m.moves.join(', ') || 'Basic Strike'}`),
    );
    mobHeading.querySelector('.skill-lib-dot').style.background = dotColor;

    const movesList = spec?.moves
      ? Object.entries(spec.moves).map(([name, mv]) => {
          const tags = [mv.party ? 'AoE' : 'Single', mv.magic ? 'Magic' : 'Phys', `Pow ${mv.power ?? '—'}`].join(' · ');
          return `${name} (${tags})`;
        }).join(' | ')
      : (m.moves.join(' · ') || '—');

    detailsCard.replaceChildren(
      el('div', 'skill-lib-stat', el('span', '', 'Combat Stats'),
        el('strong', '', `HP ${m.hp.toLocaleString('en-US')} · DEF ${Math.round(m.def * 100)}% · RES ${Math.round(m.res * 100)}% · Rate ${m.rate}×`)),
      el('div', 'skill-lib-stat', el('span', '', 'Weak / Resist'),
        el('strong', '', `Weak: ${m.weak.join(', ') || 'None'} · Resist: ${m.resist.join(', ') || 'None'}`)),
      el('div', 'skill-lib-stat', el('span', '', 'Moveset'),
        el('strong', '', movesList)),
      el('div', 'skill-lib-stat', el('span', '', 'Rig & Canvas'),
        el('strong', '', `${m.size[0]} × ${m.size[1]} px · ${m.layerCount} layers · ${m.clips.join(', ')}`)),
      el('div', 'skill-lib-stat', el('span', '', 'Library Path'),
        el('strong', 'mono', `${state.base.slice(2)}/assets/${m.id}`)),
    );
  }

  function openInspector(mob) {
    activeMob = mob;
    activeRig = null;
    loadErr = null;
    state.selectedId = mob.id;
    state.inspectorOpen = true;
    state.time = 0;
    state.playing = true;
    playBtn.textContent = 'Pause';
    overlay.hidden = false;
    renderClipButtons(mob.clips);
    renderDetails(mob, null);

    loadMonsterRig(mob.id, state).then((rig) => {
      if (activeMob?.id !== mob.id) return;
      activeRig = rig;
      renderDetails(mob, rig.spec);
      report?.(`Inspecting ${mob.name} (isolated Monster Library)`);
    }).catch((err) => {
      if (activeMob?.id !== mob.id) return;
      loadErr = err.message;
      report?.(err.message, true);
    });
  }

  function closeInspector() {
    state.inspectorOpen = false;
    overlay.hidden = true;
  }

  function stepMonster(delta) {
    if (!currentFiltered.length || !activeMob) return;
    const idx = currentFiltered.findIndex((m) => m.id === activeMob.id);
    if (idx < 0) return;
    const nextIdx = (idx + delta + currentFiltered.length) % currentFiltered.length;
    openInspector(currentFiltered[nextIdx]);
  }

  closeBtn.addEventListener('click', closeInspector);
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) closeInspector();
  });
  prevMobBtn.addEventListener('click', () => stepMonster(-1));
  nextMobBtn.addEventListener('click', () => stepMonster(1));

  keyHandler = (ev) => {
    if (!state.inspectorOpen || !shell.isConnected) return;
    if (ev.key === 'Escape') closeInspector();
    else if (ev.key === 'ArrowLeft') stepMonster(-1);
    else if (ev.key === 'ArrowRight') stepMonster(1);
  };
  window.addEventListener('keydown', keyHandler);

  function applyTileTriageVisual(tile, mobId) {
    const tag = getTriageTag(state, mobId);
    tile.classList.toggle('is-tagged-delete', tag === 'delete');
    tile.classList.toggle('is-tagged-upgrade', tag === 'upgrade');
    const preview = tile.querySelector('.mlib-tile-preview');
    if (!preview) return;
    preview.querySelector('.mlib-triage-badge')?.remove();
    if (!tag) return;
    const untag = el('span', 'mlib-triage-untag', '×');
    untag.setAttribute('role', 'button');
    untag.tabIndex = 0;
    untag.setAttribute('aria-label', 'Remove tag');
    untag.title = 'Remove tag';
    const onUntag = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      setTriageTag(mobId, null);
    };
    untag.addEventListener('click', onUntag);
    untag.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') onUntag(ev);
    });
    const badge = el('span', `mlib-triage-badge is-${tag}`, tag === 'delete' ? 'DELETE' : 'UPGRADE', untag);
    preview.append(badge);
  }

  function setTriageTag(mobId, nextTag) {
    const triage = ensureTriage(state);
    triage.delete.delete(mobId);
    triage.upgrade.delete(mobId);
    if (nextTag === 'delete') triage.delete.add(mobId);
    else if (nextTag === 'upgrade') triage.upgrade.add(mobId);
    saveTriage(state);
    syncTriageUI();
    if (state.triageFilter !== 'all') {
      refreshGrid();
    } else {
      const tile = grid.querySelector(`.mlib-tile[data-id="${CSS.escape(mobId)}"]`);
      if (tile) applyTileTriageVisual(tile, mobId);
    }
  }

  function buildTile(m) {
    const thumb = el('img', 'mlib-thumb');
    thumb.loading = 'lazy';
    thumb.decoding = 'async';
    thumb.draggable = false;
    thumb.alt = m.name;
    thumb.src = `${state.v2 ? state.base : './assets'}/sprites/${encodeURIComponent(m.id)}.png`;

    const preview = el('div', 'mlib-tile-preview', thumb);
    if (m.boss) {
      preview.append(el('span', 'mlib-boss-badge', 'BOSS'));
    }

    const name = el('div', 'mlib-tile-name', m.name);
    const meta = el('div', 'mlib-tile-meta',
      el('span', 'skill-lib-dot', ''),
      el('span', '', `HP ${m.hp.toLocaleString('en-US')}`),
    );
    meta.firstChild.style.background = ZONE_COLORS[m.zone] || '#b6bcc8';

    const tile = el('button', 'mlib-tile', preview, name, meta);
    tile.type = 'button';
    tile.draggable = true;
    tile.dataset.id = m.id;
    tile.title = `${m.name} (${m.zone} · ${m.size[0]}×${m.size[1]}px) · Drag to To Delete / To Upgrade`;
    tile.addEventListener('click', () => openInspector(m));
    tile.addEventListener('dragstart', (ev) => {
      draggedMobId = m.id;
      tile.classList.add('is-dragging');
      if (ev.dataTransfer) {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('application/x-ck-mob-id', m.id);
        ev.dataTransfer.setData('text/plain', m.id);
      }
    });
    tile.addEventListener('dragend', () => {
      draggedMobId = null;
      tile.classList.remove('is-dragging');
      deleteSlot.slot.classList.remove('is-drag-over');
      upgradeSlot.slot.classList.remove('is-drag-over');
    });
    applyTileTriageVisual(tile, m.id);
    return tile;
  }

  function renderPage() {
    const prevTop = scrollArea.scrollTop;
    const prevLeft = scrollArea.scrollLeft;
    const slice = currentFiltered.slice(0, state.renderedCount);
    const frag = document.createDocumentFragment();
    for (const m of slice) frag.append(buildTile(m));
    if (currentFiltered.length > state.renderedCount) {
      const remaining = currentFiltered.length - state.renderedCount;
      const moreBtn = el('button', 'monster-lib-more mlib-more-span', `Load more (${remaining.toLocaleString('en-US')} remaining)`);
      moreBtn.type = 'button';
      moreBtn.addEventListener('click', () => {
        state.renderedCount += PAGE_SIZE;
        renderPage();
      });
      frag.append(moreBtn);
    }
    grid.replaceChildren(frag);
    scrollArea.scrollTop = prevTop;
    scrollArea.scrollLeft = prevLeft;
    state.scrollTop = scrollArea.scrollTop;
  }

  function refreshGrid() {
    currentFiltered = filterMonsters(catalog.monsters, state);
    countLabel.textContent = `Showing ${currentFiltered.length.toLocaleString('en-US')} of ${catalog.count.toLocaleString('en-US')}`;
    renderPage();
  }

  scrollArea.addEventListener('scroll', () => {
    state.scrollTop = scrollArea.scrollTop;
    if (currentFiltered.length <= state.renderedCount) return;
    if (scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 240) {
      state.renderedCount += PAGE_SIZE;
      renderPage();
    }
  });

  searchInput.addEventListener('input', () => {
    state.q = searchInput.value;
    state.renderedCount = PAGE_SIZE;
    refreshGrid();
  });
  zoneSelect.addEventListener('change', () => {
    state.zone = zoneSelect.value;
    state.renderedCount = PAGE_SIZE;
    refreshGrid();
  });
  weakSelect.addEventListener('change', () => {
    state.weakness = weakSelect.value;
    state.renderedCount = PAGE_SIZE;
    refreshGrid();
  });
  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    state.renderedCount = PAGE_SIZE;
    refreshGrid();
  });

  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
  });
  replayBtn.addEventListener('click', () => {
    state.time = 0;
    state.playing = true;
    playBtn.textContent = 'Pause';
  });
  scrubber.addEventListener('input', () => {
    const dur = activeRig?.spec?.manifest?.clips?.[state.clip]?.duration || 1;
    state.playing = false;
    playBtn.textContent = 'Play';
    state.time = (Number(scrubber.value) / 100) * dur;
  });
  speedSelect.addEventListener('change', () => {
    state.speed = Number(speedSelect.value);
  });

  syncTriageUI();
  refreshGrid();
  if (state.scrollTop) {
    requestAnimationFrame(() => {
      if (scrollArea.isConnected) scrollArea.scrollTop = state.scrollTop;
    });
  }

  let lastTs = performance.now();
  function tick(ts) {
    if (!shell.isConnected) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.inspectorOpen) {
      ctx.clearRect(0, 0, 480, 270);
      const bgImg = getBackdropImg(state.backdrop);
      if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, 480, 270);
      } else {
        ctx.fillStyle = '#0c0e16';
        ctx.fillRect(0, 0, 480, 270);
        ctx.fillStyle = 'rgba(235, 226, 206, 0.08)';
        ctx.fillRect(0, 214, 480, 1);
      }

      const groundY = 214;
      if (state.showScaleRef) {
        drawHeroScaleGuide(ctx, 356, groundY);
      }

      if (activeRig) {
        const cfg = activeRig.spec.manifest;
        const clipDef = cfg.clips?.[state.clip] ?? cfg.clips?.idle;
        const dur = Math.max(0.05, clipDef?.duration || 1);
        if (state.playing) {
          state.time += dt * state.speed;
          if (state.time >= dur) state.time = state.time % dur;
        }
        const pct = Math.round(clamp(state.time / dur, 0, 1) * 100);
        scrubber.value = String(pct);
        timeReadout.textContent = `${state.time.toFixed(2)}s / ${dur.toFixed(2)}s`;

        const mats = solveBones(cfg, state.clip, state.time);
        const [mw, mh] = cfg.size || [64, 64];
        const cw = mw + RIG_PAD * 2;
        const ch = mh + RIG_PAD * 2;
        if (rigWorkCanvas.width !== cw || rigWorkCanvas.height !== ch) {
          rigWorkCanvas.width = cw;
          rigWorkCanvas.height = ch;
        }
        rigWorkCtx.setTransform(1, 0, 0, 1, 0, 0);
        rigWorkCtx.clearRect(0, 0, cw, ch);
        rigWorkCtx.imageSmoothingEnabled = false;

        for (const layerName of cfg.layers || []) {
          const img = activeRig.parts[layerName];
          if (!img) continue;
          const [a, b, c, d, tx, ty] = mats[layerName] ?? [1, 0, 0, 1, 0, 0];
          rigWorkCtx.setTransform(a, b, c, d, tx + RIG_PAD, ty + RIG_PAD);
          rigWorkCtx.drawImage(img, 0, 0);
        }
        rigWorkCtx.setTransform(1, 0, 0, 1, 0, 0);

        const scale = state.zoom;
        const anchorX = state.showScaleRef ? 200 : 240;
        const drawW = cw * scale;
        const drawH = ch * scale;
        const left = Math.round(anchorX - (mw * scale) / 2);
        const top = Math.round(groundY - mh * scale);

        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.beginPath();
        ctx.ellipse(anchorX, groundY - 2, Math.max(16, mw * scale * 0.34), Math.max(5, 6 * scale), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(rigWorkCanvas, 0, 0, cw, ch, left - RIG_PAD * scale, top - RIG_PAD * scale, drawW, drawH);

        if (state.showPivots) {
          ctx.save();
          for (const [bName, bDef] of Object.entries(cfg.bones || {})) {
            const [px, py] = bDef.pivot || [0, 0];
            const m = mats[bName] ?? [1, 0, 0, 1, 0, 0];
            const wx = left + (m[0] * px + m[2] * py + m[4]) * scale;
            const wy = top + (m[1] * px + m[3] * py + m[5]) * scale;
            ctx.fillStyle = '#080616';
            ctx.fillRect(Math.round(wx) - 2, Math.round(wy) - 2, 5, 5);
            ctx.fillStyle = '#f2d36b';
            ctx.fillRect(Math.round(wx) - 1, Math.round(wy) - 1, 3, 3);
          }
          ctx.restore();
        }
      } else {
        ctx.fillStyle = 'rgba(12, 14, 22, 0.55)';
        ctx.fillRect(140, 118, 200, 32);
        ctx.fillStyle = loadErr ? '#ff8b8b' : '#c8ccd6';
        ctx.font = '11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(loadErr ? 'Failed to load rig' : 'Loading monster rig…', 240, 138);
        ctx.textAlign = 'start';
      }
    }

    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return shell;
}
