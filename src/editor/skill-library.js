// Isolated Skill Forge Library for Chronicle Keeper Studio.
// Reads strictly from ./studio/skill-library/ (never touches main game data or assets/vfx).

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
  Astral: '#9ea8ff',
  Poison: '#9ae66e',
  Physical: '#d5dce8',
  Neutral: '#b6bcc8',
};

const BACKDROPS = {
  citadel: { label: 'Citadel of Ash', src: './assets/hd2d/stage_b_wide.png' },
  glade: { label: 'Sunlit Glade', src: './assets/hd2d/stage_a_wide.png' },
  dark: { label: 'Dark Studio', src: null },
};

const state = {
  catalog: null,
  error: null,
  q: '',
  category: 'All',
  element: 'All',
  kind: 'all', // all | layered | single | hit
  selectedId: null,
  backdrop: 'citadel',
  bloom: true,
  showDummy: true,
  playing: true,
  loop: true,
  speed: 1,
  time: 0,
};

const sheetCache = new Map();
const bgCache = new Map();
let rafId = 0;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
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

async function loadSkillSheets(skill) {
  if (sheetCache.has(skill.id)) return sheetCache.get(skill.id);
  const base = `./studio/skill-library/assets/${encodeURIComponent(skill.id)}/${encodeURIComponent(skill.id)}`;
  const promise = (async () => {
    if (skill.layered) {
      const [backImg, backJson, frontImg, frontJson] = await Promise.all([
        loadImg(`${base}-back.png`),
        fetch(`${base}-back.json`).then((r) => r.json()),
        loadImg(`${base}-front.png`),
        fetch(`${base}-front.json`).then((r) => r.json()),
      ]);
      return {
        layered: true,
        back: { img: backImg, frames: normalizeFrames(backJson) },
        front: { img: frontImg, frames: normalizeFrames(frontJson) },
      };
    }
    const [img, json] = await Promise.all([
      loadImg(`${base}.png`),
      fetch(`${base}.json`).then((r) => r.json()),
    ]);
    return {
      layered: false,
      single: { img, frames: normalizeFrames(json) },
    };
  })();
  sheetCache.set(skill.id, promise);
  return promise;
}

function normalizeFrames(json) {
  if (Array.isArray(json.frames)) return json.frames;
  if (json.frames && typeof json.frames === 'object') return Object.values(json.frames);
  return [];
}

async function ensureCatalog() {
  if (state.catalog) return state.catalog;
  const res = await fetch('./studio/skill-library/catalog.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('Skill Library catalog not found.');
  state.catalog = await res.json();
  if (!state.selectedId && state.catalog.skills.length) {
    state.selectedId = state.catalog.skills[0].id;
  }
  return state.catalog;
}

const CANONICAL_ELEMENTS = [
  'Fire', 'Ice', 'Lightning', 'Wind', 'Earth', 'Light', 'Dark',
  'Water', 'Nature', 'Astral', 'Poison', 'Physical', 'Neutral',
];

function primaryElementColor(elementStr) {
  const s = String(elementStr || 'Neutral');
  for (const key of CANONICAL_ELEMENTS) {
    if (s.toLowerCase().includes(key.toLowerCase())) return ELEMENT_COLORS[key];
  }
  return ELEMENT_COLORS.Neutral;
}

function filterSkills(skills) {
  const q = state.q.trim().toLowerCase();
  return skills.filter((s) => {
    if (state.category !== 'All' && s.category !== state.category) return false;
    if (state.element !== 'All' && !String(s.element || '').toLowerCase().includes(state.element.toLowerCase())) return false;
    if (state.kind === 'layered' && !s.layered) return false;
    if (state.kind === 'single' && (s.layered || s.category === 'On-Hit Bursts')) return false;
    if (state.kind === 'hit' && s.category !== 'On-Hit Bursts' && !s.id.startsWith('hit-')) return false;
    if (q) {
      const hay = `${s.name} ${s.id} ${s.category} ${s.element} ${s.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function drawDummyUnit(ctx, x, y) {
  // Subtle silhouette target marker so 2-layer back/front depth reads cleanly
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x, y, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(235, 226, 206, 0.16)';
  ctx.fillRect(x - 6, y - 34, 12, 32);
  ctx.fillRect(x - 4, y - 42, 8, 8);
  ctx.strokeStyle = 'rgba(231, 206, 153, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 6.5, y - 34.5, 13, 33);
  ctx.restore();
}

function drawLayerFrame(ctx, layer, frameIndex, anchorX, anchorY, origin) {
  if (!layer?.frames?.length) return;
  const idx = Math.max(0, Math.min(layer.frames.length - 1, frameIndex));
  const f = layer.frames[idx]?.frame;
  if (!f) return;
  const dx = Math.round(anchorX - origin[0]);
  const dy = Math.round(anchorY - origin[1]);
  ctx.drawImage(layer.img, f.x, f.y, f.w, f.h, dx, dy, f.w, f.h);
}

export function stopSkillLibraryLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

export function renderSkillLibraryTab(report) {
  stopSkillLibraryLoop();
  const root = el('section', 'skill-lib');
  root.append(el('p', 'loading', 'Loading isolated Skill Library…'));

  ensureCatalog().then((catalog) => {
    root.replaceChildren(buildLibraryUI(catalog, report));
  }).catch((err) => {
    root.replaceChildren(el('div', 'skill-lib-empty',
      el('h2', '', 'Skill Library unavailable'),
      el('p', '', err.message),
    ));
  });

  return root;
}

function buildLibraryUI(catalog, report) {
  const shell = el('div', 'skill-lib-grid');

  // --- LEFT SIDEBAR ---
  const sidebar = el('aside', 'skill-lib-rail');
  const head = el('div', 'skill-lib-rail-head',
    el('div', 'skill-lib-title-row',
      el('h2', '', 'Skill Library'),
      el('span', 'skill-lib-pill', `${catalog.count} staged`),
    ),
    el('p', 'skill-lib-note', 'Isolated in studio/skill-library — not added to the main game.'),
  );

  const searchInput = el('input', 'skill-lib-search');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search 612 skills, elements, themes…';
  searchInput.value = state.q;

  const catSelect = el('select', 'skill-lib-select');
  catSelect.append(new Option(`All Categories (${catalog.categories.length})`, 'All'));
  for (const c of catalog.categories) catSelect.append(new Option(c, c));
  catSelect.value = state.category;

  const elSelect = el('select', 'skill-lib-select');
  elSelect.append(new Option('All Elements', 'All'));
  for (const e of CANONICAL_ELEMENTS) elSelect.append(new Option(e, e));
  elSelect.value = state.element;

  const kindBar = el('div', 'skill-lib-kinds');
  const kindButtons = [
    ['all', 'All'],
    ['layered', `2-Layer AoE (${catalog.layeredCount})`],
    ['single', 'Single'],
    ['hit', 'On-Hit'],
  ].map(([k, label]) => {
    const b = el('button', 'skill-lib-chip', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(state.kind === k));
    b.addEventListener('click', () => {
      state.kind = k;
      kindButtons.forEach(([kk, btn]) => btn.setAttribute('aria-pressed', String(state.kind === kk)));
      refreshList();
    });
    kindBar.append(b);
    return [k, b];
  });

  const countLabel = el('div', 'skill-lib-count');
  const listWrap = el('div', 'skill-lib-list');
  sidebar.append(head, searchInput, el('div', 'skill-lib-filters', catSelect, elSelect), kindBar, countLabel, listWrap);

  // --- RIGHT STAGE & INSPECTOR ---
  const main = el('div', 'skill-lib-stage-pane');

  const stageTop = el('div', 'skill-lib-stage-header');
  const skillHeading = el('div', 'skill-lib-heading');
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
  stageTop.append(skillHeading, backdropBar);

  const stageFrame = el('div', 'skill-lib-viewport');
  const stageCanvas = el('canvas', 'skill-lib-canvas');
  stageCanvas.width = 480;
  stageCanvas.height = 270;
  const ctx = stageCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const bloomCanvas = el('canvas', 'skill-lib-bloom');
  bloomCanvas.width = 480;
  bloomCanvas.height = 270;
  const bctx = bloomCanvas.getContext('2d');
  bctx.imageSmoothingEnabled = false;

  const fxTemp = document.createElement('canvas');
  fxTemp.width = 480;
  fxTemp.height = 270;
  const tctx = fxTemp.getContext('2d');
  tctx.imageSmoothingEnabled = false;

  stageFrame.append(stageCanvas, bloomCanvas);

  // Transport bar
  const transport = el('div', 'skill-lib-transport');
  const playBtn = el('button', 'skill-lib-btn primary', 'Pause');
  playBtn.type = 'button';
  const replayBtn = el('button', 'skill-lib-btn', 'Replay');
  replayBtn.type = 'button';
  const prevBtn = el('button', 'skill-lib-btn', '‹');
  prevBtn.type = 'button';
  prevBtn.title = 'Previous frame';
  const nextBtn = el('button', 'skill-lib-btn', '›');
  nextBtn.type = 'button';
  nextBtn.title = 'Next frame';

  const scrubber = el('input', 'skill-lib-scrubber');
  scrubber.type = 'range';
  scrubber.min = '0';
  scrubber.max = '100';
  scrubber.step = '1';
  scrubber.value = '0';

  const frameReadout = el('span', 'skill-lib-readout', '0 / 0');

  const speedSelect = el('select', 'skill-lib-select compact');
  for (const sp of [0.5, 1, 1.5, 2]) speedSelect.append(new Option(`${sp}×`, String(sp)));
  speedSelect.value = String(state.speed);

  const bloomToggle = el('button', 'skill-lib-chip', 'Bloom');
  bloomToggle.type = 'button';
  bloomToggle.setAttribute('aria-pressed', String(state.bloom));
  bloomToggle.addEventListener('click', () => {
    state.bloom = !state.bloom;
    bloomToggle.setAttribute('aria-pressed', String(state.bloom));
    bloomCanvas.hidden = !state.bloom;
  });

  const dummyToggle = el('button', 'skill-lib-chip', 'Unit Marker');
  dummyToggle.type = 'button';
  dummyToggle.setAttribute('aria-pressed', String(state.showDummy));
  dummyToggle.addEventListener('click', () => {
    state.showDummy = !state.showDummy;
    dummyToggle.setAttribute('aria-pressed', String(state.showDummy));
  });

  transport.append(playBtn, replayBtn, prevBtn, nextBtn, scrubber, frameReadout, speedSelect, bloomToggle, dummyToggle);

  const detailsCard = el('div', 'skill-lib-details');
  main.append(stageTop, stageFrame, transport, detailsCard);
  shell.append(sidebar, main);

  // Active playback state
  let activeSkill = null;
  let activeSheets = null;
  let activeTotalFrames = 1;

  function selectSkill(skill) {
    activeSkill = skill;
    activeSheets = null;
    state.selectedId = skill.id;
    state.time = 0;
    state.playing = true;
    playBtn.textContent = 'Pause';
    renderDetails(skill);
    highlightSelected();
    loadSkillSheets(skill).then((sheets) => {
      if (activeSkill?.id !== skill.id) return;
      activeSheets = sheets;
      activeTotalFrames = sheets.layered
        ? Math.max(sheets.front.frames.length, sheets.back.frames.length, 1)
        : Math.max(sheets.single.frames.length, 1);
      scrubber.max = String(Math.max(0, activeTotalFrames - 1));
      report?.(`Previewing ${skill.name} (isolated Skill Library)`);
    }).catch((err) => {
      report?.(err.message);
    });
  }

  function renderDetails(s) {
    const color = primaryElementColor(s.element);
    skillHeading.replaceChildren(
      el('div', 'skill-lib-name-line',
        el('span', 'skill-lib-dot', ''),
        el('h2', '', s.name),
        el('span', 'skill-lib-tag', s.layered ? '2-Layer AoE' : 'Single Sheet'),
        el('span', 'skill-lib-tag accent', s.element),
      ),
      el('p', 'skill-lib-desc', s.description || 'Staged animated skill effect.'),
    );
    skillHeading.querySelector('.skill-lib-dot').style.background = color;

    const waves = s.waveTimes?.length ? s.waveTimes.map((t) => `${Number(t).toFixed(2)}s`).join(' · ') : 'Single hit';
    detailsCard.replaceChildren(
      el('div', 'skill-lib-stat', el('span', '', 'Category'), el('strong', '', s.category)),
      el('div', 'skill-lib-stat', el('span', '', 'Target'), el('strong', '', s.target)),
      el('div', 'skill-lib-stat', el('span', '', 'Duration'), el('strong', '', `${Number(s.duration).toFixed(2)}s (${s.frames}F @ 30fps)`)),
      el('div', 'skill-lib-stat', el('span', '', 'Canvas'), el('strong', '', `${s.size[0]} × ${s.size[1]} px · origin [${s.origin[0]}, ${s.origin[1]}]`)),
      el('div', 'skill-lib-stat', el('span', '', 'Hit Beats'), el('strong', '', waves)),
      el('div', 'skill-lib-stat', el('span', '', 'Library Path'), el('strong', 'mono', `studio/skill-library/assets/${s.id}`)),
    );
  }

  function highlightSelected() {
    for (const row of listWrap.children) {
      row.setAttribute('aria-selected', String(row.dataset.id === state.selectedId));
    }
  }

  function refreshList() {
    const filtered = filterSkills(catalog.skills);
    countLabel.textContent = `Showing ${filtered.length} of ${catalog.count} skills`;
    const frag = document.createDocumentFragment();
    for (const s of filtered) {
      const dot = el('span', 'skill-lib-dot');
      dot.style.background = primaryElementColor(s.element);
      const row = el('button', 'skill-lib-row',
        dot,
        el('span', 'skill-lib-row-text',
          el('strong', '', s.name),
          el('small', '', `${s.category} · ${s.element} · ${Number(s.duration).toFixed(1)}s`),
        ),
        el('span', 'skill-lib-row-badge', s.layered ? '2L' : '1L'),
      );
      row.type = 'button';
      row.dataset.id = s.id;
      row.setAttribute('aria-selected', String(s.id === state.selectedId));
      row.addEventListener('click', () => selectSkill(s));
      frag.append(row);
    }
    listWrap.replaceChildren(frag);
    if (filtered.length && !filtered.some((s) => s.id === state.selectedId)) {
      selectSkill(filtered[0]);
    } else if (!activeSkill && filtered.length) {
      const found = filtered.find((s) => s.id === state.selectedId) || filtered[0];
      selectSkill(found);
    }
  }

  searchInput.addEventListener('input', () => { state.q = searchInput.value; refreshList(); });
  catSelect.addEventListener('change', () => { state.category = catSelect.value; refreshList(); });
  elSelect.addEventListener('change', () => { state.element = elSelect.value; refreshList(); });

  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
  });
  replayBtn.addEventListener('click', () => {
    state.time = 0;
    state.playing = true;
    playBtn.textContent = 'Pause';
  });
  prevBtn.addEventListener('click', () => {
    state.playing = false;
    playBtn.textContent = 'Play';
    const cur = Math.floor(state.time * 30);
    state.time = Math.max(0, cur - 1) / 30;
  });
  nextBtn.addEventListener('click', () => {
    state.playing = false;
    playBtn.textContent = 'Play';
    const cur = Math.floor(state.time * 30);
    state.time = Math.min(activeTotalFrames - 1, cur + 1) / 30;
  });
  scrubber.addEventListener('input', () => {
    state.playing = false;
    playBtn.textContent = 'Play';
    state.time = Number(scrubber.value) / 30;
  });
  speedSelect.addEventListener('change', () => { state.speed = Number(speedSelect.value); });

  refreshList();

  let lastTs = performance.now();
  function tick(ts) {
    if (!shell.isConnected) {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    if (activeSkill && activeSheets) {
      const totalDur = Math.max(0.05, activeTotalFrames / 30);
      if (state.playing) {
        state.time += dt * state.speed;
        if (state.time >= totalDur) state.time = state.loop ? state.time % totalDur : totalDur - 1 / 30;
      }
      const frameIdx = Math.max(0, Math.min(activeTotalFrames - 1, Math.floor(state.time * 30)));
      scrubber.value = String(frameIdx);
      frameReadout.textContent = `F ${frameIdx + 1} / ${activeTotalFrames} · ${state.time.toFixed(2)}s`;

      // Paint background
      ctx.clearRect(0, 0, 480, 270);
      const bgImg = getBackdropImg(state.backdrop);
      if (bgImg) {
        ctx.drawImage(bgImg, 0, 0, 480, 270);
        // Subtle dim for big AoEs just like battle
        if (activeSkill.layered) {
          ctx.fillStyle = 'rgba(8, 10, 18, 0.28)';
          ctx.fillRect(0, 0, 480, 270);
        }
      } else {
        ctx.fillStyle = '#0c0e16';
        ctx.fillRect(0, 0, 480, 270);
        // subtle pixel ground line
        ctx.fillStyle = 'rgba(235, 226, 206, 0.08)';
        ctx.fillRect(0, 206, 480, 1);
      }

      const anchorX = 240;
      const anchorY = activeSkill.layered ? 206 : 168;
      const origin = activeSkill.origin || (activeSkill.layered ? [120, 206] : [96, 104]);

      tctx.clearRect(0, 0, 480, 270);
      if (activeSheets.layered) {
        drawLayerFrame(ctx, activeSheets.back, frameIdx, anchorX, anchorY, origin);
        drawLayerFrame(tctx, activeSheets.back, frameIdx, anchorX, anchorY, origin);
        if (state.showDummy) drawDummyUnit(ctx, anchorX, anchorY);
        drawLayerFrame(ctx, activeSheets.front, frameIdx, anchorX, anchorY, origin);
        drawLayerFrame(tctx, activeSheets.front, frameIdx, anchorX, anchorY, origin);
      } else {
        if (state.showDummy) drawDummyUnit(ctx, anchorX, anchorY + 24);
        drawLayerFrame(ctx, activeSheets.single, frameIdx, anchorX, anchorY, origin);
        drawLayerFrame(tctx, activeSheets.single, frameIdx, anchorX, anchorY, origin);
      }

      bctx.clearRect(0, 0, 480, 270);
      if (state.bloom) {
        bctx.globalAlpha = 0.55;
        bctx.drawImage(fxTemp, 0, 0);
        bctx.globalAlpha = 1;
      }
    } else {
      ctx.fillStyle = '#0c0e16';
      ctx.fillRect(0, 0, 480, 270);
      ctx.fillStyle = '#989ca8';
      ctx.font = '12px monospace';
      ctx.fillText('Loading sprite sheet…', 175, 140);
    }

    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return shell;
}
