import { loadAssets, iconPath, spritePath } from './assets.js';
import { BattleAudio } from './audio.js';
import { ABILITIES, DOLL_CATALOG, ROUNDS, rateMedals } from './data.js';
import { Battle } from './engine.js';
import { Renderer } from './renderer.js';

const byId = (id) => document.getElementById(id);
const put = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};
const attribute = (node, name, value) => {
  const next = String(value);
  if (node.getAttribute(name) !== next) node.setAttribute(name, next);
};

const canvas = byId('arena');
const bgCanvas = byId('hd2d-bg');
const fgCanvas = byId('hd2d-fg');
const hud = byId('hud');
const overlay = byId('overlay');
const start = byId('start');
const loadStatus = byId('load-status');
const pauseMenu = byId('pause-menu');
const gameAudio = new BattleAudio();
let renderer;
let lastMode;
let previousFrame;

const battle = new Battle({ emit(event) {
  if (event.type === 'sound') gameAudio.play(event.name);
  else renderer?.handle(event, battle.now);
} });

const template = byId('command-template');
const commands = Array.from({ length: 5 }, (_, index) => {
  const button = template.content.firstElementChild.cloneNode(true);
  button.addEventListener('click', () => runCommand(index));
  byId('commands').append(button);
  return {
    button, icon: button.querySelector('img'), name: button.querySelector('.command-name'),
    uses: button.querySelector('.uses'),
  };
});
const soulSegments = [...byId('soul').children];

function runCommand(index) {
  battle.command(battle.activeHero?.commands[index]);
}

function updateHud() {
  const hero = battle.displayHero;
  const name = battle.round ? ROUNDS[battle.round - 1].name : '';
  put(byId('round-label'), 'ROUND ' + battle.round + '/3  \u2022  ' + name.toUpperCase());
  const loot = byId('loot');
  put(loot, String(battle.loot));
  attribute(loot, 'aria-label', battle.loot + ' loot orbs');
  const boss = battle.enemies.find((enemy) => enemy.boss);
  const charging = boss?.cast?.inferno;
  const enraging = boss?.hp > 0 && battle.now < boss.enrageUntil;
  const targeted = battle.enemies.find((enemy) => enemy.id === battle.targetId);
  const banner = byId('banner');
  const showAction = battle.now < battle.banner.until;
  put(banner, charging ? 'CHARGING INFERNO BREATH!' : enraging ? 'IGNIS REX ENRAGES!' :
    showAction ? battle.banner.name : targeted?.name ?? battle.banner.name);
  attribute(banner, 'data-style', charging || enraging ? 'danger' : showAction ? battle.banner.style : '');
  attribute(byId('auto'), 'aria-pressed', battle.auto);
  attribute(byId('skip'), 'aria-disabled', !battle.interactive || !battle.heroes.some((unit) =>
    unit.id !== battle.activeId && unit.hp > 0 && unit.atb >= 1 && !unit.cast));
  put(byId('hero-name'), hero.name);
  attribute(byId('hero-name'), 'title', hero.job + ' \u00b7 ' + hero.row + ' row');
  attribute(byId('hero-portrait'), 'src', spritePath(hero.portrait));
  attribute(byId('soul'), 'aria-valuenow', hero.sb);
  for (const [index, segment] of soulSegments.entries()) {
    const charge = Math.max(0, Math.min(100, hero.sb - index * 100));
    const value = charge + '%';
    if (segment.style.getPropertyValue('--charge') !== value) segment.style.setProperty('--charge', value);
    segment.classList.toggle('full', charge === 100);
  }

  for (const [index, control] of commands.entries()) {
    const key = hero.commands[index];
    const move = ABILITIES[key];
    const counter = move.cost ? 'SB' : move.uses ? String(hero.charges[key]) : '\u221e';
    const hint = move.cost ? ' (100 Soul Break charge)' :
      move.uses ? ' (' + hero.charges[key] + ' uses left)' : '';
    put(control.name, move.label ?? move.name);
    put(control.uses, counter);
    attribute(control.icon, 'src', iconPath(key));
    attribute(control.button, 'title', move.name + hint);
    attribute(control.button, 'aria-label', move.name + hint);
    attribute(control.button, 'aria-disabled', !battle.interactive || battle.auto || !battle.canUse(hero, key));
  }
}

function showResult(won) {
  const medals = byId('medals');
  medals.replaceChildren();
  medals.hidden = !won;
  if (won) {
    const ratings = rateMedals(battle.stats);
    const total = ratings.reduce((sum, rating) => sum + rating.medals, 0);
    put(byId('result-stamp'), (total === 9 ? 'MASTERED!' : 'CHAMPION') + '  \u00b7  ' + total + '/9 MEDALS');
    put(byId('result-title'), 'Citadel secured');
    put(byId('result-summary'), 'Ignis Rex has fallen. Loot recovered: ' + battle.loot + ' orbs.');
    for (const rating of ratings) {
      const row = document.createElement('li');
      const label = document.createElement('span');
      const marks = document.createElement('b');
      label.append(rating.label + ' ');
      const count = document.createElement('small');
      count.textContent = rating.value.toLocaleString('en-US');
      label.append(count);
      marks.setAttribute('aria-label', rating.medals + ' of 3 medals');
      for (let index = 0; index < 3; index++) {
        const mark = document.createElement('span');
        const filled = index < rating.medals;
        mark.textContent = filled ? '\u25c6' : '\u25c7';
        mark.classList.toggle('empty', !filled);
        mark.setAttribute('aria-hidden', 'true');
        marks.append(mark);
      }
      row.append(label, marks);
      medals.append(row);
    }
  } else {
    put(byId('result-stamp'), 'DEFEAT');
    put(byId('result-title'), 'The party fell');
    put(byId('result-summary'), 'The Citadel still stands. Try the battle again.');
  }
  put(byId('play-again'), won ? 'PLAY AGAIN' : 'RETRY');
}

function updateScreen() {
  const fighting = ['battle', 'wave'].includes(battle.mode);
  gameAudio.setRunning(fighting && !battle.paused);
  if (lastMode !== battle.mode) {
    lastMode = battle.mode;
    hud.hidden = !fighting;
    hud.inert = !fighting;
    canvas.tabIndex = fighting ? 0 : -1;
    overlay.hidden = fighting;
    byId('title-panel').hidden = battle.mode !== 'title';
    const result = battle.mode === 'victory' || battle.mode === 'defeat';
    byId('result-panel').hidden = !result;
    if (result) {
      showResult(battle.mode === 'victory');
      byId('play-again').focus({ preventScroll: true });
    }
  }
  if (fighting) updateHud();
}

function begin() {
  if (!renderer) return false;
  gameAudio.unlock();
  gameAudio.play('select');
  battle.startBattle();
  setPaused(false);
  updateScreen();
  canvas.focus({ preventScroll: true });
  return true;
}

let gearHeroId = 'alden';
const GEAR_SLOTS = [
  ['weapon', 'Weapon'],
  ['outfit', 'Outfit'],
  ['headgear', 'Headgear'],
  ['cape', 'Cape'],
  ['hair', 'Hair'],
];

function updateGearMenu() {
  const heroRow = byId('gear-heroes');
  const slotsBox = byId('gear-slots');
  if (!heroRow || !slotsBox) return;
  const active = battle.heroes.find((unit) => unit.id === gearHeroId) ?? battle.heroes[0];
  if (!active) return;
  gearHeroId = active.id;

  if (!heroRow.children.length) {
    for (const hero of battle.heroes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.hero = hero.id;
      btn.textContent = hero.name;
      btn.addEventListener('click', () => {
        gearHeroId = hero.id;
        gameAudio.play('select');
        updateGearMenu();
      });
      heroRow.append(btn);
    }
  }
  for (const btn of heroRow.querySelectorAll('button')) {
    attribute(btn, 'aria-pressed', btn.dataset.hero === gearHeroId);
  }

  if (!slotsBox.children.length) {
    for (const [slot, labelText] of GEAR_SLOTS) {
      const row = document.createElement('div');
      row.className = 'gear-row';
      const label = document.createElement('label');
      label.htmlFor = 'gear-' + slot;
      label.textContent = labelText;
      const select = document.createElement('select');
      select.id = 'gear-' + slot;
      select.dataset.slot = slot;
      for (const item of DOLL_CATALOG[slot]) {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.label;
        select.append(opt);
      }
      select.addEventListener('change', () => {
        if (battle.setHeroGear(gearHeroId, slot, select.value)) {
          gameAudio.play('select');
          renderer?.draw(battle);
        }
      });
      row.append(label, select);
      slotsBox.append(row);
    }
  }
  for (const select of slotsBox.querySelectorAll('select')) {
    const val = active.loadout[select.dataset.slot];
    if (select.value !== val) select.value = val;
  }
}

function updateSettings() {
  for (const button of byId('speeds').querySelectorAll('button')) {
    attribute(button, 'aria-pressed', battle.speed === Number(button.dataset.speed));
  }
  for (const [id, value] of [['audio-toggle', !gameAudio.muted], ['music-toggle', gameAudio.music]]) {
    const button = byId(id);
    attribute(button, 'aria-pressed', value);
    put(button.querySelector('span'), value ? 'ON' : 'OFF');
  }
  const stageBtn = byId('stage-toggle');
  if (stageBtn && renderer) {
    attribute(stageBtn, 'aria-pressed', renderer.hd2dEnabled);
    put(stageBtn.querySelector('span'), renderer.hd2dEnabled ? 'HD-2D' : '2D');
  }
  updateGearMenu();
}

function setPaused(value) {
  const paused = battle.setPaused(value);
  if (paused && !pauseMenu.open) {
    updateSettings();
    pauseMenu.showModal();
  } else if (!paused && pauseMenu.open) {
    pauseMenu.close();
    canvas.focus({ preventScroll: true });
  }
  updateScreen();
  return paused;
}

function setSpeed(value) {
  const speed = battle.setSpeed(value);
  updateSettings();
  return speed;
}

function toggleAuto() {
  const auto = battle.toggleAuto();
  gameAudio.play('select');
  updateScreen();
  return auto;
}

start.addEventListener('click', () => renderer ? begin() : load());
byId('play-again').addEventListener('click', begin);
byId('restart').addEventListener('click', begin);
byId('pause').addEventListener('click', () => setPaused(true));
byId('resume').addEventListener('click', () => setPaused(false));
byId('auto').addEventListener('click', toggleAuto);
byId('skip').addEventListener('click', () => battle.skip());
byId('speeds').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-speed]');
  if (button) setSpeed(Number(button.dataset.speed));
});
byId('audio-toggle').addEventListener('click', () => {
  gameAudio.setMuted(!gameAudio.muted);
  gameAudio.play('select');
  updateSettings();
});
byId('music-toggle').addEventListener('click', () => {
  gameAudio.setMusic(!gameAudio.music);
  gameAudio.play('select');
  updateSettings();
});
byId('stage-toggle')?.addEventListener('click', () => {
  if (!renderer) return;
  renderer.setHd2d(!renderer.hd2dEnabled);
  gameAudio.play('select');
  updateSettings();
  renderer.draw(battle);
});
pauseMenu.addEventListener('cancel', (event) => {
  event.preventDefault();
  setPaused(false);
});
canvas.addEventListener('pointerup', (event) => {
  if (event.button !== 0) return;
  const picked = renderer?.pick(event.clientX, event.clientY);
  if (picked && battle.target(picked)) gameAudio.play('select');
});

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (pauseMenu.open) {
    if (key === ' ' && !(event.target instanceof HTMLButtonElement) && event.target.tagName !== 'SUMMARY' && event.target.tagName !== 'SELECT') {
      event.preventDefault();
      setPaused(false);
    }
    return;
  }
  if (!['battle', 'wave'].includes(battle.mode)) return;
  if (key === 't') {
    if (battle.enemies.filter((unit) => unit.hp > 0).length < 2) return;
    event.preventDefault();
    battle.cycleTarget();
    return;
  }
  if (key === 'escape' || (key === ' ' && !(event.target instanceof HTMLButtonElement))) {
    event.preventDefault();
    setPaused(true);
  } else if (key === 'a') {
    event.preventDefault();
    toggleAuto();
  } else if (key === 's') {
    event.preventDefault();
    battle.skip();
  } else if (/^[1-5]$/.test(key)) {
    event.preventDefault();
    runCommand(Number(key) - 1);
  }
});

function frame(time) {
  const dt = previousFrame === undefined ? 0 : Math.min((time - previousFrame) / 1000, .05);
  previousFrame = time;
  battle.tick(dt);
  renderer.draw(battle);
  gameAudio.tick();
  updateScreen();
  requestAnimationFrame(frame);
}

async function load() {
  start.disabled = true;
  put(start, 'Loading battle');
  let loading = true;
  try {
    const assets = await loadAssets((progress) => {
      if (loading) put(loadStatus, 'Loading artwork ' + Math.round(progress * 100) + '%');
    });
    renderer = new Renderer(canvas, assets, { bgCanvas, fgCanvas });
    put(loadStatus, '');
    put(start, 'START BATTLE');
    start.disabled = false;
    window.__GAME__ = Object.freeze({
      get state() { return battle.snapshot(); },
      startBattle: begin,
      setSpeed,
      toggleAuto,
      setStageMode(mode) {
        const on = renderer?.setHd2d(mode !== '2d' && mode !== 'classic');
        updateSettings();
        renderer?.draw(battle);
        return on;
      },
      setHeroGear(heroId, slot, value) {
        const ok = battle.setHeroGear(heroId, slot, value);
        if (ok) {
          updateGearMenu();
          renderer?.draw(battle);
        }
        return ok;
      },
      triggerRound(round) {
        const entered = battle.triggerRound(round);
        if (entered) setPaused(false);
        return entered;
      },
      setPaused,
    });
    requestAnimationFrame(frame);
  } catch (error) {
    loading = false;
    start.disabled = false;
    put(start, 'TRY LOADING AGAIN');
    put(loadStatus, error instanceof Error ? error.message : 'Unable to load the battle artwork.');
  }
}

updateScreen();
load();
