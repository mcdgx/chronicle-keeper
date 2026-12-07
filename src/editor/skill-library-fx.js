import { FX_PACKS, FX_CATALOG, renderFxSplit } from '../../studio/skill-library-fx/bundle.js';

const BACKDROPS = [
  { id: 'glade', label: 'Sunlit Glade', swatch: 'linear-gradient(135deg, #3a6b48, #1c3828)' },
  { id: 'citadel', label: 'Citadel of Ash', swatch: 'linear-gradient(135deg, #5e2a30, #1f1218)' },
  { id: 'caverns', label: 'Caverns', swatch: 'linear-gradient(135deg, #1f4b78, #0c1a2e)' },
  { id: 'slate', label: 'Slate', swatch: '#3b4252' },
  { id: 'checker', label: 'Checker', swatch: 'repeating-conic-gradient(#3b404e 0% 25%, #262933 0% 50%) 0 0 / 8px 8px' },
  { id: 'obsidian', label: 'Obsidian', swatch: '#07080d' },
];

const PACK_MAP = new Map(FX_PACKS.map((p) => [p.id, p]));
const CATALOG_MAP = new Map(FX_CATALOG.map((fx) => [fx.id, fx]));

let rafId = 0;
let gridObserver = null;
const visibleCards = new Set();

const state = {
  query: '',
  pack: 'all',
  type: 'all', // 'all' | 'loop' | 'oneshot'
  bloom: true,
  backdrop: 'glade',
  speed: 1,
  selectedId: null,
  playing: false,
  inspTime: 0,
  optionOverrides: {},
};

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child != null) node.append(child);
  }
  return node;
}

function btn(label, onClick, className = '', pressed) {
  const b = el('button', className, ...[label].flat());
  b.type = 'button';
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(Boolean(pressed)));
  b.addEventListener('click', onClick);
  return b;
}

function matchesFilter(fx) {
  if (state.pack !== 'all' && fx.pack !== state.pack) return false;
  if (state.type === 'loop' && !fx.loop) return false;
  if (state.type === 'oneshot' && fx.loop) return false;
  if (state.query) {
    const q = state.query.toLowerCase();
    const hay = `${fx.name} ${fx.id} ${fx.pack} ${fx.desc} ${fx.tags.join(' ')}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function copyText(text, triggerBtn) {
  const orig = triggerBtn.textContent;
  const done = () => {
    triggerBtn.textContent = 'Copied!';
    setTimeout(() => { triggerBtn.textContent = orig; }, 1200);
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(done);
  } else {
    done();
  }
}

export function stopSkillLibraryFxLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (gridObserver) {
    gridObserver.disconnect();
    gridObserver = null;
  }
  visibleCards.clear();
}

export function renderSkillLibraryFxTab() {
  stopSkillLibraryFxLoop();

  const shell = el('div', 'fx-lib-shell');
  const toolbar = el('div', 'fx-lib-toolbar');
  const mainArea = el('div', 'fx-lib-main');
  const gridScroll = el('div', 'fx-lib-grid-scroll');
  const gridEl = el('div', 'fx-lib-grid');
  const inspectorEl = el('aside', 'fx-lib-inspector');

  gridScroll.append(gridEl);
  mainArea.append(gridScroll, inspectorEl);
  shell.append(toolbar, mainArea);

  const cardRecords = new Map();
  const thumbQueue = [];
  const thumbQueuedSet = new Set();
  let inspRefs = null;
  let needsSingleRender = false;
  let lastNow = performance.now();

  function ensureLoop() {
    if (!rafId) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  }

  function enqueueThumb(id) {
    const rec = cardRecords.get(id);
    if (!rec || rec.thumbRendered || thumbQueuedSet.has(id)) return;
    thumbQueuedSet.add(id);
    thumbQueue.push(id);
    ensureLoop();
  }

  // --- Build Toolbar ---
  const titleRow = el('div', 'fx-lib-title-row');
  const titleLeft = el('div', 'fx-lib-title-left',
    el('h2', '', 'Skill Library FX'),
    el('span', 'fx-lib-pill', `${FX_CATALOG.length} Live 240fps`),
    el('span', 'fx-lib-note', 'Continuous-time ck-* pixelfx runtime · isolated from live game skills')
  );
  const countEl = el('span', 'fx-lib-count');
  titleRow.append(titleLeft, countEl);

  const controlsRow = el('div', 'fx-lib-controls-row');
  const searchInput = el('input', 'fx-lib-search');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search effect name, id, or tag…';
  searchInput.value = state.query;
  searchInput.addEventListener('input', () => {
    state.query = searchInput.value.trim();
    rebuildGrid();
  });

  // Type filter pills
  const typeGroup = el('div', 'fx-lib-seg');
  const typeButtons = [
    ['all', 'All'],
    ['loop', 'Loop / After-FX'],
    ['oneshot', 'One-Shot / Skill'],
  ].map(([val, label]) => {
    const b = btn(label, () => {
      state.type = val;
      for (const tb of typeButtons) tb.setAttribute('aria-pressed', String(tb.dataset.val === val));
      rebuildGrid();
    }, 'fx-lib-chip', state.type === val);
    b.dataset.val = val;
    return b;
  });
  typeGroup.append(...typeButtons);

  // HDR Bloom toggle
  const bloomBtn = btn(`HDR Bloom: ${state.bloom ? 'ON' : 'OFF'}`, () => {
    state.bloom = !state.bloom;
    bloomBtn.textContent = `HDR Bloom: ${state.bloom ? 'ON' : 'OFF'}`;
    bloomBtn.setAttribute('aria-pressed', String(state.bloom));
    shell.dataset.bloom = state.bloom ? 'on' : 'off';
    if (state.selectedId) {
      needsSingleRender = true;
      ensureLoop();
    }
  }, 'fx-lib-chip fx-lib-bloom-btn', state.bloom);

  // Backdrop 1-click pills
  const backdropGroup = el('div', 'fx-lib-seg fx-lib-backdrop-group');
  backdropGroup.setAttribute('role', 'group');
  backdropGroup.setAttribute('aria-label', 'Backdrop');
  const backdropButtons = BACKDROPS.map((bd) => {
    const sw = el('span', 'fx-lib-bd-swatch');
    sw.style.background = bd.swatch;
    const b = btn([sw, bd.label], () => {
      state.backdrop = bd.id;
      shell.dataset.backdrop = bd.id;
      for (const bb of backdropButtons) {
        bb.setAttribute('aria-pressed', String(bb.dataset.backdrop === bd.id));
      }
    }, 'fx-lib-chip fx-lib-backdrop-pill', state.backdrop === bd.id);
    b.dataset.backdrop = bd.id;
    return b;
  });
  backdropGroup.append(...backdropButtons);

  // Speed selector
  const speedGroup = el('div', 'fx-lib-seg');
  const speedButtons = [0.5, 1, 2].map((spd) => {
    const b = btn(`${spd}×`, () => {
      state.speed = spd;
      for (const sb of speedButtons) sb.setAttribute('aria-pressed', String(Number(sb.dataset.spd) === spd));
      syncInspectorTransport();
    }, 'fx-lib-chip', state.speed === spd);
    b.dataset.spd = String(spd);
    return b;
  });
  speedGroup.append(...speedButtons);

  controlsRow.append(searchInput, typeGroup, bloomBtn, backdropGroup, speedGroup);

  // Pack filter pills
  const packRow = el('div', 'fx-lib-pack-row');
  const packButtons = [];
  const allPackBtn = btn(`All (${FX_CATALOG.length})`, () => {
    state.pack = 'all';
    for (const pb of packButtons) pb.setAttribute('aria-pressed', String(pb.dataset.pack === 'all'));
    rebuildGrid();
  }, 'fx-lib-pack-pill', state.pack === 'all');
  allPackBtn.dataset.pack = 'all';
  packButtons.push(allPackBtn);

  for (const pk of FX_PACKS) {
    const dot = el('span', 'fx-lib-dot');
    dot.style.background = pk.accent;
    const pb = btn([dot, `${pk.label} (${pk.count})`], () => {
      state.pack = pk.id;
      for (const b of packButtons) b.setAttribute('aria-pressed', String(b.dataset.pack === pk.id));
      rebuildGrid();
    }, 'fx-lib-pack-pill', state.pack === pk.id);
    pb.dataset.pack = pk.id;
    packButtons.push(pb);
  }
  packRow.append(...packButtons);

  toolbar.append(titleRow, controlsRow, packRow);
  shell.dataset.bloom = state.bloom ? 'on' : 'off';
  shell.dataset.backdrop = state.backdrop;

  // --- IntersectionObserver for one-time static thumbnail queue ---
  gridObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const id = entry.target.dataset.fxId;
      if (!id) continue;
      if (entry.isIntersecting) {
        visibleCards.add(id);
        enqueueThumb(id);
      } else {
        visibleCards.delete(id);
      }
    }
  }, { root: gridScroll, rootMargin: '120px 0px' });

  function createCard(fx, index) {
    const pk = PACK_MAP.get(fx.pack);
    const card = el('div', 'fx-card');
    card.dataset.fxId = fx.id;
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    if (state.selectedId === fx.id) {
      card.setAttribute('aria-selected', 'true');
      if (state.playing) card.classList.add('is-playing');
    }

    const stage = el('div', 'fx-card-stage');
    const [w, h] = fx.size;
    const canvas = el('canvas', 'fx-card-canvas');
    canvas.width = w;
    canvas.height = h;
    const bloomCanvas = el('canvas', 'fx-card-bloom');
    bloomCanvas.width = w;
    bloomCanvas.height = h;

    const kindBadge = el('span', `fx-card-kind ${fx.loop ? 'loop' : 'oneshot'}`, fx.loop ? 'LOOP' : 'SKILL');
    const playInd = el('span', 'fx-card-play-ind', '▶');
    playInd.setAttribute('aria-hidden', 'true');
    const playingPill = el('span', 'fx-card-playing-pill', 'PLAYING');
    stage.append(canvas, bloomCanvas, kindBadge, playInd, playingPill);

    const footer = el('div', 'fx-card-footer');
    const nameEl = el('div', 'fx-card-name', fx.name);
    const metaRow = el('div', 'fx-card-meta');
    const packDot = el('span', 'fx-lib-dot');
    packDot.style.background = pk?.accent ?? '#e7ce99';
    const packTag = el('span', 'fx-card-pack', packDot, fx.pack);
    const dimTag = el('span', 'fx-card-dim', `${fx.duration.toFixed(1)}s · ${w}×${h}`);
    metaRow.append(packTag, dimTag);
    footer.append(nameEl, metaRow);

    card.append(stage, footer);

    const open = () => selectEffect(fx.id);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });

    cardRecords.set(fx.id, {
      fx,
      card,
      ctx: canvas.getContext('2d'),
      bloomCtx: bloomCanvas.getContext('2d'),
      phaseOffset: (index * 0.37) % Math.max(0.5, fx.duration),
      thumbRendered: false,
      thumbTime: Math.max(0.1, fx.duration) * 0.42,
    });
    return card;
  }

  function rebuildGrid() {
    gridObserver.disconnect();
    visibleCards.clear();
    cardRecords.clear();
    thumbQueue.length = 0;
    thumbQueuedSet.clear();

    const filtered = FX_CATALOG.filter(matchesFilter);
    countEl.textContent = `${filtered.length} / ${FX_CATALOG.length} effects`;

    const prevScrollTop = gridScroll.scrollTop;
    if (filtered.length === 0) {
      gridEl.replaceChildren(el('div', 'fx-lib-empty', 'No effects match your current filters.'));
      gridScroll.scrollTop = prevScrollTop;
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((fx, i) => {
      const card = createCard(fx, i);
      frag.append(card);
      gridObserver.observe(card);
    });
    gridEl.replaceChildren(frag);
    gridScroll.scrollTop = prevScrollTop;
  }

  function syncCardPlayingState() {
    for (const [cid, rec] of cardRecords) {
      const isSel = cid === state.selectedId;
      rec.card.setAttribute('aria-selected', String(isSel));
      rec.card.classList.toggle('is-playing', isSel && state.playing);
    }
  }

  function restoreCardThumb(id) {
    const rec = cardRecords.get(id);
    if (!rec) return;
    const res = renderFxSplit(rec.fx.id, rec.thumbTime ?? Math.max(0.1, rec.fx.duration) * 0.42);
    if (!res) return;
    blitCanvas(rec.ctx, res.canvas);
    if (rec.bloomCtx) {
      if (res.lightCanvas) blitCanvas(rec.bloomCtx, res.lightCanvas);
      else rec.bloomCtx.clearRect(0, 0, rec.bloomCtx.canvas.width, rec.bloomCtx.canvas.height);
    }
  }

  // --- Inspector ---
  function selectEffect(id) {
    const fx = CATALOG_MAP.get(id);
    if (!fx) return;
    const prevId = state.selectedId;
    const changedId = prevId !== id;
    state.selectedId = id;
    state.inspTime = 0;
    state.playing = true;
    if (changedId) {
      state.optionOverrides = {};
      if (prevId) restoreCardThumb(prevId);
    }
    const prevGridTop = gridScroll.scrollTop;
    const prevWinY = window.scrollY;
    syncCardPlayingState();
    renderInspector();
    gridScroll.scrollTop = prevGridTop;
    if (window.scrollY !== prevWinY) window.scrollTo(window.scrollX, prevWinY);
    needsSingleRender = true;
    ensureLoop();
  }

  function syncInspectorTransport() {
    if (!inspRefs) return;
    const { fx, scrubber, readout, playBtn, speedBtns } = inspRefs;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
    playBtn.setAttribute('aria-pressed', String(state.playing));
    const dur = Math.max(0.1, fx.duration);
    const cur = fx.loop ? (state.inspTime % dur) : Math.min(state.inspTime, dur);
    scrubber.value = String(cur);
    readout.textContent = `${cur.toFixed(2)}s / ${dur.toFixed(2)}s`;
    if (speedBtns) {
      for (const b of speedBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.spd) === state.speed));
    }
    syncCardPlayingState();
  }

  function renderInspector() {
    const fx = state.selectedId ? CATALOG_MAP.get(state.selectedId) : null;
    if (!fx) {
      mainArea.classList.remove('has-inspector');
      inspectorEl.replaceChildren();
      inspRefs = null;
      return;
    }

    mainArea.classList.add('has-inspector');
    const pk = PACK_MAP.get(fx.pack);
    const [w, h] = fx.size;

    const head = el('div', 'fx-insp-head');
    const headLeft = el('div', 'fx-insp-title-wrap',
      el('div', 'fx-insp-title-line',
        el('h3', '', fx.name),
        el('span', 'fx-lib-pill', fx.pack)
      ),
      el('div', 'fx-insp-id-line', fx.id)
    );
    const copyBtn = btn('Copy ID', () => copyText(fx.id, copyBtn), 'fx-lib-btn');
    const closeBtn = btn('×', () => {
      const prevId = state.selectedId;
      state.playing = false;
      state.selectedId = null;
      if (prevId) restoreCardThumb(prevId);
      syncCardPlayingState();
      renderInspector();
    }, 'fx-lib-btn fx-insp-close');
    closeBtn.setAttribute('aria-label', 'Close Inspector');
    const headActions = el('div', 'fx-insp-actions', copyBtn, closeBtn);
    head.append(headLeft, headActions);

    // Viewport with crisp pixel canvas + 3-tier additive HDR bloom
    const viewport = el('div', 'fx-insp-viewport');
    const stageWrap = el('div', 'fx-insp-stage-wrap');
    const mainCanvas = el('canvas', 'fx-insp-canvas');
    mainCanvas.width = w;
    mainCanvas.height = h;

    const bloomWide = el('canvas', 'fx-insp-bloom tier-wide');
    const bloomMid = el('canvas', 'fx-insp-bloom tier-mid');
    const bloomTight = el('canvas', 'fx-insp-bloom tier-tight');
    for (const bc of [bloomWide, bloomMid, bloomTight]) {
      bc.width = w;
      bc.height = h;
    }

    // Integer scale calculation to fit nicely inside inspector stage
    const maxW = 420;
    const maxH = 300;
    const intScale = Math.max(1, Math.min(4, Math.floor(Math.min(maxW / w, maxH / h))));
    stageWrap.style.width = `${w * intScale}px`;
    stageWrap.style.height = `${h * intScale}px`;
    stageWrap.append(mainCanvas, bloomWide, bloomMid, bloomTight);

    const scaleBadge = el('span', 'fx-insp-scale-badge', `${intScale}× integer (${w}×${h})`);
    viewport.append(stageWrap, scaleBadge);

    // Transport bar
    const transport = el('div', 'fx-insp-transport');
    const playBtn = btn(state.playing ? 'Pause' : 'Play', () => {
      if (!fx.loop && state.inspTime >= fx.duration) state.inspTime = 0;
      state.playing = !state.playing;
      syncInspectorTransport();
      if (state.playing) ensureLoop();
    }, 'fx-lib-btn primary', state.playing);

    const replayBtn = btn('Replay', () => {
      state.inspTime = 0;
      state.playing = true;
      syncInspectorTransport();
      ensureLoop();
    }, 'fx-lib-btn');

    const scrubber = el('input', 'fx-insp-scrubber');
    scrubber.type = 'range';
    scrubber.min = '0';
    scrubber.max = String(Math.max(0.1, fx.duration));
    scrubber.step = '0.005';
    scrubber.value = String(Math.min(state.inspTime, fx.duration));
    scrubber.addEventListener('input', () => {
      state.playing = false;
      state.inspTime = Number(scrubber.value);
      syncInspectorTransport();
      needsSingleRender = true;
      ensureLoop();
    });

    const readout = el('span', 'fx-insp-readout');

    const inspSpeedWrap = el('div', 'fx-lib-seg');
    const speedBtns = [0.5, 1, 2].map((spd) => {
      const b = btn(`${spd}×`, () => {
        state.speed = spd;
        for (const sb of speedButtons) sb.setAttribute('aria-pressed', String(Number(sb.dataset.spd) === spd));
        syncInspectorTransport();
      }, 'fx-lib-chip', state.speed === spd);
      b.dataset.spd = String(spd);
      return b;
    });
    inspSpeedWrap.append(...speedBtns);
    transport.append(playBtn, replayBtn, scrubber, readout, inspSpeedWrap);

    // Dynamic options controls
    const optsSection = el('div', 'fx-insp-options');
    const optionEntries = Object.entries(fx.options ?? {});
    if (optionEntries.length > 0) {
      const optsHeader = el('div', 'fx-insp-sec-title',
        el('span', '', 'Effect Options'),
        btn('Reset Defaults', () => {
          state.optionOverrides = {};
          renderInspector();
          needsSingleRender = true;
          ensureLoop();
        }, 'fx-lib-btn compact')
      );
      const optsGrid = el('div', 'fx-insp-opts-grid');
      for (const [k, defVal] of optionEntries) {
        const curVal = k in state.optionOverrides ? state.optionOverrides[k] : defVal;
        if (typeof defVal === 'number') {
          const row = el('label', 'fx-insp-opt-row');
          const valSpan = el('span', 'fx-insp-opt-val', String(curVal));
          const range = el('input', 'fx-insp-opt-range');
          range.type = 'range';
          const isSeed = k.toLowerCase().includes('seed');
          const min = isSeed ? 1 : (defVal === 0 ? 0 : Math.min(0, defVal * 0.5));
          const max = isSeed ? 200 : (defVal <= 1 ? Math.max(2, defVal * 2) : Math.ceil(defVal * 2));
          const step = Number.isInteger(defVal) ? '1' : '0.05';
          range.min = String(min);
          range.max = String(max);
          range.step = step;
          range.value = String(curVal);
          range.addEventListener('input', () => {
            const v = Number(range.value);
            state.optionOverrides[k] = v;
            valSpan.textContent = String(v);
            needsSingleRender = true;
            ensureLoop();
          });
          row.append(el('span', 'fx-insp-opt-key', k), range, valSpan);
          optsGrid.append(row);
        } else if (typeof defVal === 'boolean') {
          const row = el('div', 'fx-insp-opt-row');
          const tgl = btn(curVal ? 'ON' : 'OFF', () => {
            const next = !(k in state.optionOverrides ? state.optionOverrides[k] : defVal);
            state.optionOverrides[k] = next;
            tgl.textContent = next ? 'ON' : 'OFF';
            tgl.setAttribute('aria-pressed', String(next));
            needsSingleRender = true;
            ensureLoop();
          }, 'fx-lib-chip', Boolean(curVal));
          row.append(el('span', 'fx-insp-opt-key', k), tgl);
          optsGrid.append(row);
        } else if (Array.isArray(defVal)) {
          const swatches = el('div', 'fx-insp-swatches');
          for (const hex of defVal.slice(0, 10)) {
            if (typeof hex === 'string' && hex.startsWith('#')) {
              const sw = el('span', 'fx-insp-swatch');
              sw.style.background = hex;
              sw.title = hex;
              swatches.append(sw);
            }
          }
          const row = el('div', 'fx-insp-opt-row', el('span', 'fx-insp-opt-key', k), swatches);
          optsGrid.append(row);
        }
      }
      if (optsGrid.childElementCount > 0) {
        optsSection.append(optsHeader, optsGrid);
      }
    }

    // Metadata stats
    const descEl = fx.desc ? el('p', 'fx-insp-desc', fx.desc) : null;
    const statsGrid = el('div', 'fx-insp-stats',
      el('div', 'fx-insp-stat', el('span', '', 'Pack'), el('strong', '', pk ? pk.label : fx.pack)),
      el('div', 'fx-insp-stat', el('span', '', 'Mode'), el('strong', '', fx.loop ? 'Loop / After-FX' : 'One-Shot / Skill')),
      el('div', 'fx-insp-stat', el('span', '', 'Canvas'), el('strong', 'mono', `${w}×${h} · origin (${fx.origin[0]}, ${fx.origin[1]})`)),
      el('div', 'fx-insp-stat', el('span', '', 'Duration'), el('strong', 'mono', `${fx.duration.toFixed(2)}s`))
    );
    const tagsWrap = fx.tags.length
      ? el('div', 'fx-insp-tags', ...fx.tags.map((tg) => el('span', 'fx-insp-tag', tg)))
      : null;

    inspectorEl.replaceChildren(
      head,
      viewport,
      transport,
      ...(descEl ? [descEl] : []),
      ...(optsSection.childElementCount ? [optsSection] : []),
      statsGrid,
      ...(tagsWrap ? [tagsWrap] : [])
    );

    inspRefs = {
      fx,
      mainCtx: mainCanvas.getContext('2d'),
      bloomCtxs: [bloomWide.getContext('2d'), bloomMid.getContext('2d'), bloomTight.getContext('2d')],
      scrubber,
      readout,
      playBtn,
      speedBtns,
    };
    syncInspectorTransport();
  }

  function blitCanvas(ctx, srcCanvas) {
    if (!ctx || !srcCanvas) return;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(srcCanvas, 0, 0);
  }

  function countVisibleAlpha(ctx, w, h) {
    const data = ctx.getImageData(0, 0, w, h).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 8) {
      if (data[i] > 14) count++;
    }
    return count;
  }

  function renderThumbnail(rec) {
    const { fx, ctx, bloomCtx } = rec;
    const dur = Math.max(0.1, fx.duration);
    const [w, h] = fx.size;
    let bestT = dur * 0.42;
    let bestRes = renderFxSplit(fx.id, bestT);
    if (bestRes) {
      blitCanvas(ctx, bestRes.canvas);
      let bestCount = countVisibleAlpha(ctx, w, h);
      const minThreshold = Math.max(12, Math.floor((w * h) / 400));
      if (bestCount < minThreshold) {
        for (const frac of [0.25, 0.55, 0.72]) {
          const t = dur * frac;
          const altRes = renderFxSplit(fx.id, t);
          if (!altRes) continue;
          blitCanvas(ctx, altRes.canvas);
          const c = countVisibleAlpha(ctx, w, h);
          if (c > bestCount) {
            bestCount = c;
            bestRes = altRes;
            bestT = t;
          }
        }
        blitCanvas(ctx, bestRes.canvas);
      }
      if (bloomCtx) {
        if (bestRes.lightCanvas) blitCanvas(bloomCtx, bestRes.lightCanvas);
        else bloomCtx.clearRect(0, 0, bloomCtx.canvas.width, bloomCtx.canvas.height);
      }
    }
    rec.thumbRendered = true;
    rec.thumbTime = bestT;
  }

  function tick(now) {
    rafId = 0;
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;

    // 1. One-time static thumbnail queue (max 4 cards per frame for smooth scrolling)
    let processed = 0;
    while (thumbQueue.length > 0 && processed < 4) {
      const id = thumbQueue.shift();
      thumbQueuedSet.delete(id);
      const rec = cardRecords.get(id);
      if (!rec || rec.thumbRendered) continue;
      if (state.selectedId === id && state.playing) continue;
      renderThumbnail(rec);
      processed++;
    }

    // 2. Animate ONLY the 1 clicked/selected card + inspector
    if (inspRefs && state.selectedId) {
      const { fx, mainCtx, bloomCtxs } = inspRefs;
      const dur = Math.max(0.1, fx.duration);
      const shouldStep = state.playing;
      if (shouldStep) {
        state.inspTime += dt * state.speed;
        if (fx.loop) {
          state.inspTime = state.inspTime % dur;
        } else if (state.inspTime >= dur) {
          state.inspTime = dur;
          state.playing = false;
        }
        syncInspectorTransport();
      }
      if (shouldStep || needsSingleRender) {
        needsSingleRender = false;
        const res = renderFxSplit(fx.id, state.inspTime, state.optionOverrides);
        if (res) {
          blitCanvas(mainCtx, res.canvas);
          if (state.bloom && res.lightCanvas) {
            for (const bctx of bloomCtxs) blitCanvas(bctx, res.lightCanvas);
          } else {
            for (const bctx of bloomCtxs) bctx.clearRect(0, 0, bctx.canvas.width, bctx.canvas.height);
          }
          const selRec = cardRecords.get(fx.id);
          if (selRec) {
            blitCanvas(selRec.ctx, res.canvas);
            if (selRec.bloomCtx) {
              if (res.lightCanvas) blitCanvas(selRec.bloomCtx, res.lightCanvas);
              else selRec.bloomCtx.clearRect(0, 0, selRec.bloomCtx.canvas.width, selRec.bloomCtx.canvas.height);
            }
          }
        }
      }
    } else {
      needsSingleRender = false;
    }

    if (thumbQueue.length > 0 || (state.playing && state.selectedId) || needsSingleRender) {
      rafId = requestAnimationFrame(tick);
    }
  }

  rebuildGrid();
  renderInspector();
  return shell;
}
