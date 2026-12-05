import { ENEMY_TEMPLATES, HEROES, MAX_BATTLE_HEROES } from './data.js';

export const OVERWORLD_STORAGE_KEY = 'chronicle_keeper_overworld_v1';

export const OVERWORLD_REGION = {
  id: 'ashen_frontier',
  title: 'The Ashen Frontier',
};

export const NODE_TYPE_META = {
  town: { label: 'Town', color: '#67b8f6', fill: 'rgba(22, 42, 64, 0.56)' },
  camp: { label: 'Waystone Camp', color: '#67b8f6', fill: 'rgba(22, 42, 64, 0.56)' },
  skirmish: { label: 'Skirmish', color: '#8c9ec2', fill: 'rgba(18, 22, 34, 0.52)' },
  hunting: { label: 'Hunting Grounds', color: '#e6a83a', fill: 'rgba(38, 28, 14, 0.54)' },
  story: { label: 'Story Quest', color: '#44d68c', fill: 'rgba(14, 38, 28, 0.54)' },
  shrine: { label: 'Relic Shrine', color: '#44d68c', fill: 'rgba(14, 38, 28, 0.54)' },
  bounty: { label: 'Bounty Elite', color: '#e44b5c', fill: 'rgba(46, 14, 22, 0.56)' },
  stronghold: { label: 'Stronghold Boss', color: '#f6d671', fill: 'rgba(46, 36, 12, 0.58)' },
};

export const TOWN_SERVICES = [
  { name: 'Weapon Shop', status: 'Soon' },
  { name: 'Item Shop', status: 'Soon' },
  { name: 'Forge', status: 'Soon' },
  { name: 'Quest Board', status: 'Soon' },
];

export const OVERWORLD_AREAS = {
  sunlit_glade: {
    id: 'sunlit_glade',
    title: 'Sunlit Glade',
    subtitle: 'Lv. 1–10 · Verdant Frontier',
    safeNodeId: 'oakhaven',
    bossNodeId: 'moss_golem_heart',
    edges: [
      { a: 'oakhaven', b: 'dewy_meadow', cx: 211, cy: 265 },
      { a: 'oakhaven', b: 'whispering_wilds', cx: 197, cy: 338 },
      { a: 'dewy_meadow', b: 'sunlit_shrine', cx: 245, cy: 149 },
      { a: 'dewy_meadow', b: 'mossy_wayfarer', cx: 302, cy: 173 },
      { a: 'whispering_wilds', b: 'canopy_crossing', cx: 259, cy: 381 },
      { a: 'mossy_wayfarer', b: 'ancient_hollow', cx: 461, cy: 194 },
      { a: 'canopy_crossing', b: 'ancient_hollow', cx: 461, cy: 370 },
      { a: 'ancient_hollow', b: 'briar_camp', cx: 619, cy: 329 },
      { a: 'briar_camp', b: 'bramble_lair', cx: 624, cy: 173 },
      { a: 'briar_camp', b: 'moss_golem_heart', cx: 782, cy: 302 },
      { a: 'bramble_lair', b: 'moss_golem_heart', cx: 787, cy: 140 },
    ],
    nodes: [
      {
        id: 'oakhaven',
        name: 'Oakhaven Village',
        type: 'town',
        x: 139,
        y: 246,
        connections: ['dewy_meadow', 'whispering_wilds'],
        summary: 'A timbered haven at the edge of the glade. Restores full HP & MP and resets your Expedition Streak.',
      },
      {
        id: 'dewy_meadow',
        name: 'Dewy Meadow',
        type: 'skirmish',
        stage: 'forest',
        x: 283,
        y: 240,
        connections: ['oakhaven', 'mossy_wayfarer', 'sunlit_shrine'],
        enemies: [
          { template: 'meadow_hornet', x: 52, y: 244, wideX: 98, wideY: 162 },
          { template: 'woodland_badger', x: 102, y: 288, wideX: 172, wideY: 186 },
          { template: 'spore_toad', x: 56, y: 342, wideX: 112, wideY: 214 },
        ],
        rewardGold: 120,
        summary: 'Woodland slimes and spore toads gather along the sunlit brook.',
      },
      {
        id: 'sunlit_shrine',
        name: 'Sunlit Relic Shrine',
        type: 'shrine',
        x: 197,
        y: 78,
        connections: ['dewy_meadow'],
        rewardGold: 180,
        rewardSeals: 1,
        summary: 'An overgrown wayshrine humming with golden sap. Grants a one-time blessing without breaking your streak.',
      },
      {
        id: 'whispering_wilds',
        name: 'Whispering Wilds',
        type: 'hunting',
        stage: 'forest',
        x: 149,
        y: 419,
        connections: ['oakhaven', 'canopy_crossing'],
        enemies: [
          { template: 'canopy_hawk', x: 62, y: 256, wideX: 112, wideY: 168 },
          { template: 'lantern_firefly', x: 96, y: 318, wideX: 176, wideY: 204 },
          { template: 'briarhorn_moose', x: 58, y: 346, wideX: 106, wideY: 216 },
        ],
        rewardGold: 160,
        rewardSeals: 1,
        summary: 'Repeatable hunting trail. Prowling beasts drop Gold and Bounty Seals.',
      },
      {
        id: 'mossy_wayfarer',
        name: 'Mossy Wayfarer',
        type: 'story',
        stage: 'forest',
        x: 374,
        y: 151,
        connections: ['dewy_meadow', 'ancient_hollow'],
        enemies: [
          { template: 'briarhorn_moose', x: 64, y: 258, wideX: 112, wideY: 174 },
          { template: 'leaf_mantis', x: 94, y: 332, wideX: 178, wideY: 208 },
        ],
        rewardGold: 220,
        rewardSeals: 1,
        storyText: 'A hooded chronicler tends a mossy lantern beside the sunken milepost, cornered by briar beasts.',
        summary: 'One-time story encounter. Rescue the chronicler for Gold and a Bounty Seal.',
      },
      {
        id: 'canopy_crossing',
        name: 'Canopy Crossing',
        type: 'skirmish',
        stage: 'forest',
        x: 360,
        y: 370,
        connections: ['whispering_wilds', 'ancient_hollow'],
        enemies: [
          { template: 'leaf_mantis', x: 64, y: 258, wideX: 112, wideY: 174 },
          { template: 'elder_rootling', x: 94, y: 332, wideX: 178, wideY: 208 },
        ],
        rewardGold: 260,
        summary: 'High-canopy timber bridge guarded by mantis stalkers and ancient roots.',
      },
      {
        id: 'ancient_hollow',
        name: 'Ancient Hollow',
        type: 'skirmish',
        stage: 'forest',
        x: 523,
        y: 292,
        connections: ['mossy_wayfarer', 'canopy_crossing', 'briar_camp'],
        enemies: [
          { template: 'elder_rootling', x: 60, y: 262, wideX: 108, wideY: 174 },
          { template: 'stoneback_tortoise', x: 92, y: 336, wideX: 176, wideY: 210 },
        ],
        rewardGold: 240,
        summary: 'Sunken stone ring where armored tortoises shelter beneath elder roots.',
      },
      {
        id: 'briar_camp',
        name: 'Briar Watch Camp',
        type: 'camp',
        x: 696,
        y: 267,
        connections: ['ancient_hollow', 'bramble_lair', 'moss_golem_heart'],
        summary: 'Waystone checkpoint. Restores full HP & MP while keeping your Expedition Streak intact.',
      },
      {
        id: 'bramble_lair',
        name: "Bramble Stalker's Lair",
        type: 'bounty',
        stage: 'forest',
        x: 667,
        y: 95,
        connections: ['briar_camp', 'moss_golem_heart'],
        enemies: [
          { template: 'thorn_treant', x: 60, y: 264, wideX: 106, wideY: 176 },
          { template: 'creeping_root', x: 94, y: 344, wideX: 178, wideY: 212 },
        ],
        rewardGold: 360,
        rewardCrests: 1,
        repeatCost: { kind: 'seal', amount: 1 },
        summary: 'Elite bounty. First clear is free; repeat hunts cost 1 Bounty Seal and award a Boss Crest.',
      },
      {
        id: 'moss_golem_heart',
        name: 'Heart of the Moss Golem',
        type: 'stronghold',
        stage: 'forest',
        x: 869,
        y: 232,
        labelPos: 'bottom-left',
        connections: ['briar_camp', 'bramble_lair'],
        enemies: [
          { template: 'moss_golem', x: 76, y: 320, wideX: 136, wideY: 210 },
        ],
        rewardGold: 600,
        rewardSeals: 2,
        unlocksArea: 'citadel_of_ash',
        repeatCost: { kind: 'crest', amount: 1 },
        summary: 'Area Stronghold. Defeat the Moss Golem to unlock Citadel of Ash. Repeat clears cost 1 Boss Crest.',
      },
    ],
  },
  citadel_of_ash: {
    id: 'citadel_of_ash',
    title: 'Citadel of Ash',
    subtitle: 'Original · Volcanic Stronghold',
    safeNodeId: 'ashgate_camp',
    bossNodeId: 'ignis_throne',
    edges: [
      { a: 'ashgate_camp', b: 'cinder_gate', cx: 260, cy: 232 },
      { a: 'ashgate_camp', b: 'ember_approaches', cx: 245, cy: 335 },
      { a: 'cinder_gate', b: 'cinder_reliquary', cx: 264, cy: 162 },
      { a: 'cinder_gate', b: 'reliquary_cloister', cx: 480, cy: 216 },
      { a: 'ember_approaches', b: 'iron_rampart', cx: 475, cy: 388 },
      { a: 'reliquary_cloister', b: 'iron_rampart', cx: 585, cy: 295 },
      { a: 'reliquary_cloister', b: 'ignis_throne', cx: 720, cy: 230 },
      { a: 'iron_rampart', b: 'ignis_throne', cx: 745, cy: 350 },
    ],
    nodes: [
      {
        id: 'ashgate_camp',
        name: 'Ashgate Camp',
        type: 'camp',
        x: 139,
        y: 232,
        connections: ['cinder_gate', 'ember_approaches'],
        summary: 'Obsidian waystone camp overlooking the lava chasm. Restores full HP & MP without resetting your streak.',
      },
      {
        id: 'cinder_gate',
        name: 'Cinder Gate',
        type: 'skirmish',
        stage: 'bridge',
        x: 370,
        y: 219,
        connections: ['ashgate_camp', 'reliquary_cloister', 'cinder_reliquary'],
        enemies: [
          { template: 'cinder_hound', x: 66, y: 248, wideX: 112, wideY: 176 },
          { template: 'imp', x: 90, y: 314, wideX: 172, wideY: 204 },
        ],
        rewardGold: 280,
        summary: 'Scorched outer archway patrolled by cinder hounds and flame imps.',
      },
      {
        id: 'cinder_reliquary',
        name: 'Cinder Reliquary',
        type: 'shrine',
        x: 197,
        y: 81,
        connections: ['cinder_gate'],
        rewardGold: 300,
        rewardSeals: 1,
        summary: 'Forgotten basalt altar cradling an ember-lit seal. Grants a one-time blessing and full heal.',
      },
      {
        id: 'ember_approaches',
        name: 'Ember Approaches',
        type: 'hunting',
        stage: 'bridge',
        x: 360,
        y: 373,
        connections: ['ashgate_camp', 'iron_rampart'],
        enemies: [
          { template: 'cinder_hound', x: 66, y: 248, wideX: 112, wideY: 176 },
          { template: 'pyre_gargoyle', x: 92, y: 322, wideX: 178, wideY: 208 },
        ],
        rewardGold: 320,
        rewardSeals: 1,
        summary: 'Repeatable hunting ridge. Slay volcanic beasts for Gold and Bounty Seals.',
      },
      {
        id: 'reliquary_cloister',
        name: 'Reliquary Cloister',
        type: 'skirmish',
        stage: 'bridge',
        x: 576,
        y: 194,
        connections: ['cinder_gate', 'iron_rampart', 'ignis_throne'],
        enemies: [
          { template: 'ashen_wraith', x: 64, y: 256, wideX: 108, wideY: 184 },
          { template: 'gloom_mimic', x: 92, y: 324, wideX: 176, wideY: 208 },
        ],
        rewardGold: 340,
        summary: 'Ashen corridor haunted by wraiths and ironbound mimics.',
      },
      {
        id: 'iron_rampart',
        name: 'Iron Rampart',
        type: 'bounty',
        stage: 'bridge',
        x: 590,
        y: 400,
        labelPos: 'above',
        connections: ['ember_approaches', 'reliquary_cloister', 'ignis_throne'],
        enemies: [
          { template: 'sentinel', x: 66, y: 258, wideX: 112, wideY: 186 },
          { template: 'pyre_gargoyle', x: 92, y: 322, wideX: 178, wideY: 208 },
        ],
        rewardGold: 480,
        rewardCrests: 1,
        repeatCost: { kind: 'seal', amount: 1 },
        summary: 'Elite bounty. First clear is free; repeat clears cost 1 Bounty Seal and drop a Boss Crest.',
      },
      {
        id: 'ignis_throne',
        name: 'Throne of Ignis Rex',
        type: 'stronghold',
        stage: 'sanctum',
        x: 830,
        y: 259,
        labelPos: 'bottom-left',
        connections: ['reliquary_cloister', 'iron_rampart'],
        enemies: [
          { template: 'boss', x: 76, y: 312, wideX: 136, wideY: 208 },
        ],
        rewardGold: 900,
        rewardSeals: 2,
        repeatCost: { kind: 'crest', amount: 1 },
        summary: 'The molten sanctum of Ignis Rex. First clear is free; repeat challenges cost 1 Boss Crest.',
      },
    ],
  },
};

export function createFullVitals() {
  const vitals = {};
  for (const spec of HEROES.slice(0, MAX_BATTLE_HEROES)) {
    const maxMp = spec.mp ?? 180;
    vitals[spec.id] = {
      hp: spec.hp,
      maxHp: spec.hp,
      mp: maxMp,
      maxMp,
      sb: 0,
      arts: 0,
      loadout: { ...spec.loadout },
    };
  }
  return vitals;
}

export function createDefaultOverworldState() {
  return {
    version: 1,
    areaId: 'sunlit_glade',
    currentNodeId: 'oakhaven',
    lastSafeNodeId: 'oakhaven',
    selectedNodeId: 'oakhaven',
    unlockedAreas: ['sunlit_glade'],
    clearedNodes: ['oakhaven'],
    gold: 0,
    seals: 0,
    crests: 0,
    streak: 0,
    invasion: null,
    vitals: createFullVitals(),
    lastNotice: '',
  };
}

export function getArea(areaId) {
  return OVERWORLD_AREAS[areaId] ?? OVERWORLD_AREAS.sunlit_glade;
}

export function getNode(areaId, nodeId) {
  const area = getArea(areaId);
  return area.nodes.find((n) => n.id === nodeId) ?? null;
}

export function findNodeArea(nodeId) {
  for (const area of Object.values(OVERWORLD_AREAS)) {
    const node = area.nodes.find((n) => n.id === nodeId);
    if (node) return { area, node };
  }
  return null;
}

export function loadOverworldState() {
  const fallback = createDefaultOverworldState();
  try {
    const raw = localStorage.getItem(OVERWORLD_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const areaId = OVERWORLD_AREAS[parsed.areaId] ? parsed.areaId : 'sunlit_glade';
    const area = getArea(areaId);
    const unlockedAreas = Array.isArray(parsed.unlockedAreas)
      ? parsed.unlockedAreas.filter((id) => Boolean(OVERWORLD_AREAS[id]))
      : ['sunlit_glade'];
    if (!unlockedAreas.includes('sunlit_glade')) unlockedAreas.unshift('sunlit_glade');

    const clearedSet = new Set(Array.isArray(parsed.clearedNodes) ? parsed.clearedNodes : ['oakhaven']);
    clearedSet.add('oakhaven');
    if (unlockedAreas.includes('citadel_of_ash')) clearedSet.add('ashgate_camp');

    const defaultVitals = createFullVitals();
    const vitals = {};
    for (const [id, base] of Object.entries(defaultVitals)) {
      const saved = parsed.vitals?.[id];
      vitals[id] = saved && typeof saved === 'object' ? {
        hp: Math.max(1, Math.min(base.maxHp, Number(saved.hp) || base.maxHp)),
        maxHp: base.maxHp,
        mp: Math.max(0, Math.min(base.maxMp, Number.isFinite(Number(saved.mp)) ? Number(saved.mp) : base.maxMp)),
        maxMp: base.maxMp,
        sb: Math.max(0, Math.min(100, Number(saved.sb) || 0)),
        arts: Math.floor(Math.max(0, Math.min(100, Number(saved.sb) || 0)) / 20),
        loadout: saved.loadout ? { ...base.loadout, ...saved.loadout } : { ...base.loadout },
      } : base;
    }

    const validNode = (nid) => Boolean(area.nodes.some((n) => n.id === nid));
    const currentNodeId = validNode(parsed.currentNodeId) ? parsed.currentNodeId : area.safeNodeId;
    const lastSafeNodeId = findNodeArea(parsed.lastSafeNodeId) ? parsed.lastSafeNodeId : 'oakhaven';
    const selectedNodeId = validNode(parsed.selectedNodeId) ? parsed.selectedNodeId : currentNodeId;

    let invasion = null;
    if (parsed.invasion && typeof parsed.invasion === 'object') {
      const invNode = getNode(parsed.invasion.areaId, parsed.invasion.nodeId);
      if (invNode && clearedSet.has(invNode.id)) {
        invasion = { areaId: parsed.invasion.areaId, nodeId: invNode.id };
      }
    }

    return {
      version: 1,
      areaId,
      currentNodeId,
      lastSafeNodeId,
      selectedNodeId,
      unlockedAreas,
      clearedNodes: [...clearedSet],
      gold: Math.max(0, Math.floor(Number(parsed.gold) || 0)),
      seals: Math.max(0, Math.floor(Number(parsed.seals) || 0)),
      crests: Math.max(0, Math.floor(Number(parsed.crests) || 0)),
      streak: Math.max(0, Math.min(5, Math.floor(Number(parsed.streak) || 0))),
      invasion,
      vitals,
      lastNotice: '',
    };
  } catch {
    return fallback;
  }
}

export function saveOverworldState(state) {
  try {
    localStorage.setItem(OVERWORLD_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function resetOverworldState() {
  const fresh = createDefaultOverworldState();
  saveOverworldState(fresh);
  return fresh;
}

export function isNodeCleared(state, nodeId) {
  return state.clearedNodes.includes(nodeId);
}

export function isNodeDiscovered(state, areaId, nodeId) {
  if (!state.unlockedAreas.includes(areaId)) return false;
  if (isNodeCleared(state, nodeId)) return true;
  const area = getArea(areaId);
  const clearedSet = new Set(state.clearedNodes);
  return area.nodes.some((n) => clearedSet.has(n.id) && n.connections.includes(nodeId));
}

export function isNodeInvasion(state, areaId, nodeId) {
  return Boolean(state.invasion && state.invasion.areaId === areaId && state.invasion.nodeId === nodeId);
}

export function getNodeCost(state, node) {
  if (!node || !node.repeatCost) return { kind: 'free', amount: 0, label: 'Free' };
  if (!isNodeCleared(state, node.id)) return { kind: 'free', amount: 0, label: 'Free (1st Clear)' };
  if (node.repeatCost.kind === 'seal') {
    return { kind: 'seal', amount: node.repeatCost.amount, label: `${node.repeatCost.amount} Bounty Seal` };
  }
  if (node.repeatCost.kind === 'crest') {
    return { kind: 'crest', amount: node.repeatCost.amount, label: `${node.repeatCost.amount} Boss Crest` };
  }
  return { kind: 'free', amount: 0, label: 'Free' };
}

export function canAffordNode(state, node) {
  const cost = getNodeCost(state, node);
  if (cost.kind === 'seal') return state.seals >= cost.amount;
  if (cost.kind === 'crest') return state.crests >= cost.amount;
  return true;
}

export function restorePartyHpMp(state, { resetStreak = false } = {}) {
  for (const hero of Object.values(state.vitals)) {
    hero.hp = hero.maxHp;
    hero.mp = hero.maxMp;
  }
  if (resetStreak) state.streak = 0;
}

export function switchArea(state, areaId) {
  if (!state.unlockedAreas.includes(areaId)) return false;
  if (state.areaId === areaId) return true;
  const area = getArea(areaId);
  state.areaId = areaId;
  state.currentNodeId = area.safeNodeId;
  state.selectedNodeId = area.safeNodeId;
  if (!state.clearedNodes.includes(area.safeNodeId)) {
    state.clearedNodes.push(area.safeNodeId);
  }
  state.lastSafeNodeId = area.safeNodeId;
  restorePartyHpMp(state, { resetStreak: false });
  state.lastNotice = `Arrived at ${area.title}.`;
  saveOverworldState(state);
  return true;
}

export function travelToNode(state, nodeId) {
  const area = getArea(state.areaId);
  const node = area.nodes.find((n) => n.id === nodeId);
  if (!node || !isNodeDiscovered(state, state.areaId, nodeId)) return false;
  state.selectedNodeId = nodeId;
  if (node.type === 'town' || node.type === 'camp') {
    if (!state.clearedNodes.includes(nodeId)) {
      state.clearedNodes.push(nodeId);
    }
    state.currentNodeId = nodeId;
    state.lastSafeNodeId = nodeId;
    if (node.type === 'town') {
      restorePartyHpMp(state, { resetStreak: true });
      state.lastNotice = `Rested at ${node.name}. Party restored and streak reset.`;
    } else {
      restorePartyHpMp(state, { resetStreak: false });
      state.lastNotice = `Rested at ${node.name}. Party restored; ${state.streak}x streak kept.`;
    }
  } else if (isNodeCleared(state, nodeId)) {
    state.currentNodeId = nodeId;
  }
  saveOverworldState(state);
  return true;
}

export function fastTravelToTown(state) {
  state.areaId = 'sunlit_glade';
  state.currentNodeId = 'oakhaven';
  state.selectedNodeId = 'oakhaven';
  state.lastSafeNodeId = 'oakhaven';
  restorePartyHpMp(state, { resetStreak: true });
  state.lastNotice = 'Returned to Oakhaven Village. Party rested and streak reset.';
  saveOverworldState(state);
}

export function activateShrine(state, nodeId) {
  const node = getNode(state.areaId, nodeId);
  if (!node || node.type !== 'shrine' || isNodeCleared(state, nodeId)) return null;
  state.currentNodeId = nodeId;
  state.selectedNodeId = nodeId;
  state.clearedNodes.push(nodeId);
  const gold = node.rewardGold ?? 150;
  const seals = node.rewardSeals ?? 1;
  state.gold += gold;
  state.seals += seals;
  restorePartyHpMp(state, { resetStreak: false });
  state.lastNotice = `${node.name} blessing: +${gold} G, +${seals} Bounty Seal, party restored!`;
  saveOverworldState(state);
  return { gold, seals };
}

export function spendNodeEntry(state, nodeId) {
  const node = getNode(state.areaId, nodeId);
  if (!node || !canAffordNode(state, node)) return false;
  const cost = getNodeCost(state, node);
  if (cost.kind === 'seal') state.seals -= cost.amount;
  if (cost.kind === 'crest') state.crests -= cost.amount;
  state.currentNodeId = nodeId;
  state.selectedNodeId = nodeId;
  saveOverworldState(state);
  return true;
}

export function buildEncounterRound(node) {
  return {
    name: node.name,
    stage: node.stage ?? 'forest',
    enemies: (node.enemies ?? []).map(({ template, hp, x, y, wideX, wideY }) => ({
      ...ENEMY_TEMPLATES[template],
      ...(hp === undefined ? {} : { hp }),
      x,
      y,
      wideX,
      wideY,
    })),
  };
}

export function resolveOverworldBattle(state, nodeId, won, battleVitals, battleGold = 0, random = Math.random) {
  const found = findNodeArea(nodeId);
  if (!found) return { summary: '' };
  const { area, node } = found;

  if (!won) {
    const safeArea = findNodeArea(state.lastSafeNodeId)?.area ?? area;
    const safeId = findNodeArea(state.lastSafeNodeId)?.node?.id ?? safeArea.safeNodeId;
    state.areaId = safeArea.id;
    state.currentNodeId = safeId;
    state.selectedNodeId = safeId;
    restorePartyHpMp(state, { resetStreak: true });
    state.lastNotice = `Defeated at ${node.name}. Retreated to ${getNode(safeArea.id, safeId)?.name ?? 'safety'} with full vitals.`;
    saveOverworldState(state);
    return { summary: state.lastNotice, won: false };
  }

  // Persist surviving HP/MP/SB (revive any KO'd hero to 1 HP on victory so they can continue)
  if (battleVitals) {
    for (const [id, v] of Object.entries(battleVitals)) {
      if (!state.vitals[id]) continue;
      state.vitals[id].hp = Math.max(1, Math.min(state.vitals[id].maxHp, v.hp));
      state.vitals[id].mp = Math.max(0, Math.min(state.vitals[id].maxMp, v.mp));
      state.vitals[id].sb = Math.max(0, Math.min(100, v.sb));
      state.vitals[id].arts = Math.floor(state.vitals[id].sb / 20);
      if (v.loadout) state.vitals[id].loadout = { ...v.loadout };
    }
  }

  const firstClear = !state.clearedNodes.includes(nodeId);
  if (firstClear) state.clearedNodes.push(nodeId);

  const wasInvasion = isNodeInvasion(state, area.id, nodeId);
  if (wasInvasion) state.invasion = null;

  state.streak = Math.min(5, state.streak + 1);
  const streakMult = 1 + state.streak * 0.1;

  const baseGold = (node.rewardGold ?? 120) + Math.round(battleGold * 0.25) + (wasInvasion ? 150 : 0);
  const gainedGold = Math.round(baseGold * streakMult);
  let gainedSeals = (node.rewardSeals ?? 0) + (wasInvasion ? 1 : 0);
  if (!gainedSeals && node.type === 'hunting') gainedSeals = 1;
  // Higher streak gives a bonus seal chance on skirmishes
  if (!gainedSeals && state.streak >= 2 && random() < state.streak * 0.08) {
    gainedSeals = 1;
  }
  const gainedCrests = node.rewardCrests ?? 0;

  state.gold += gainedGold;
  state.seals += gainedSeals;
  state.crests += gainedCrests;

  let unlockedTitle = '';
  if (node.unlocksArea && !state.unlockedAreas.includes(node.unlocksArea)) {
    state.unlockedAreas.push(node.unlocksArea);
    const unlockedArea = getArea(node.unlocksArea);
    if (!state.clearedNodes.includes(unlockedArea.safeNodeId)) {
      state.clearedNodes.push(unlockedArea.safeNodeId);
    }
    unlockedTitle = unlockedArea.title;
  }

  // Living World: after clearing 2+ combat/story nodes in an area, 40% chance to spawn an invasion
  let invasionSpawned = '';
  if (!state.invasion && !wasInvasion) {
    const clearedAreaCombat = area.nodes.filter((n) =>
      state.clearedNodes.includes(n.id) && (n.type === 'skirmish' || n.type === 'hunting')
    );
    if (clearedAreaCombat.length >= 2 && random() < 0.4) {
      const pick = clearedAreaCombat[Math.floor(random() * clearedAreaCombat.length)];
      if (pick) {
        state.invasion = { areaId: area.id, nodeId: pick.id };
        invasionSpawned = pick.name;
      }
    }
  }

  const rewardParts = [`+${gainedGold} G`];
  if (gainedSeals > 0) rewardParts.push(`+${gainedSeals} Seal${gainedSeals > 1 ? 's' : ''}`);
  if (gainedCrests > 0) rewardParts.push(`+${gainedCrests} Crest`);
  if (wasInvasion) rewardParts.push('Invasion Cleared');
  if (unlockedTitle) rewardParts.push(`${unlockedTitle} Unlocked!`);
  if (invasionSpawned) rewardParts.push(`Invasion Alert: ${invasionSpawned}`);

  state.lastNotice = `${node.name}: ${rewardParts.join(' · ')}`;
  saveOverworldState(state);
  return {
    won: true,
    firstClear,
    wasInvasion,
    gainedGold,
    gainedSeals,
    gainedCrests,
    unlockedTitle,
    invasionSpawned,
    summary: state.lastNotice,
  };
}

// =============================================================================
// HD-2D Pixel-Art World Atlas + Circular Waystone + 120fps Fog of War Renderer
// =============================================================================

const ATLAS_W = 960;
const ATLAS_H = 540;
const FOG_W = 320;
const FOG_H = 180;
const NODE_R_BASE = 12;
const NODE_R_TOWN = 13.5;
const NODE_R_BOSS = 14.5;

const abgr = (r, g, b, a) => ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);

const FOG_THEMES = {
  sunlit_glade: {
    fringeLight: abgr(32, 52, 68, 92),
    fringeDark: abgr(21, 34, 48, 108),
    midLight: abgr(21, 34, 48, 178),
    midDark: abgr(12, 20, 31, 192),
    shroudWisp: abgr(32, 52, 68, 212),
    shroudMid: abgr(21, 34, 48, 224),
    shroudDeep: abgr(12, 20, 31, 234),
    shroudCore: abgr(7, 10, 18, 244),
    bossHeart: abgr(178, 174, 96, 224),
    bossMid: abgr(42, 118, 92, 226),
    bossOuter: abgr(20, 54, 54, 232),
    moteA: [246, 214, 113],
    moteB: [68, 214, 140],
  },
  citadel_of_ash: {
    fringeLight: abgr(49, 31, 29, 96),
    fringeDark: abgr(33, 21, 21, 112),
    midLight: abgr(33, 21, 21, 180),
    midDark: abgr(20, 13, 14, 196),
    shroudWisp: abgr(49, 31, 29, 214),
    shroudMid: abgr(33, 21, 21, 226),
    shroudDeep: abgr(20, 13, 14, 236),
    shroudCore: abgr(9, 7, 8, 246),
    bossHeart: abgr(246, 152, 64, 224),
    bossMid: abgr(168, 52, 34, 226),
    bossOuter: abgr(78, 24, 20, 232),
    moteA: [255, 168, 68],
    moteB: [228, 75, 92],
  },
};

function buildFogNoiseTable() {
  const size = 256;
  const table = new Float32Array(size * size);
  const makeGrid = (cells, seed) => {
    const g = new Float32Array(cells * cells);
    let s = seed >>> 0;
    for (let i = 0; i < g.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      g[i] = s / 4294967296;
    }
    return g;
  };
  const sampleSmooth = (grid, cells, u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x) % cells;
    const y0 = Math.floor(y) % cells;
    const x1 = (x0 + 1) % cells;
    const y1 = (y0 + 1) % cells;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * cells + x0];
    const b = grid[y0 * cells + x1];
    const c = grid[y1 * cells + x0];
    const d = grid[y1 * cells + x1];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  const g1 = makeGrid(12, 0x9e3779b9);
  const g2 = makeGrid(24, 0x85ebca6b);
  const g3 = makeGrid(48, 0xc2b2ae35);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      table[y * size + x] =
        sampleSmooth(g1, 12, u, v) * 0.56 +
        sampleSmooth(g2, 24, u, v) * 0.30 +
        sampleSmooth(g3, 48, u, v) * 0.14;
    }
  }
  return table;
}

function getNodeRadius(node) {
  if (node.type === 'stronghold') return NODE_R_BOSS;
  if (node.type === 'town') return NODE_R_TOWN;
  return NODE_R_BASE;
}

function getAreaEdges(area) {
  if (Array.isArray(area.edges) && area.edges.length) return area.edges;
  const edges = [];
  const seen = new Set();
  for (const node of area.nodes) {
    for (const targetId of node.connections) {
      const key = [node.id, targetId].sort().join('--');
      if (seen.has(key)) continue;
      seen.add(key);
      const other = area.nodes.find((n) => n.id === targetId);
      if (!other) continue;
      edges.push({ a: node.id, b: other.id, cx: (node.x + other.x) * 0.5, cy: (node.y + other.y) * 0.5 });
    }
  }
  return edges;
}

function drawWaystoneGlyph(ctx, type, cx, cy, color, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === 'town') {
    ctx.beginPath();
    ctx.moveTo(-5.5, -0.5);
    ctx.lineTo(0, -5);
    ctx.lineTo(5.5, -0.5);
    ctx.stroke();
    ctx.strokeRect(-4, -1.2, 8, 6.2);
    ctx.strokeRect(-1.2, 1.5, 2.4, 3.5);
  } else if (type === 'camp') {
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.bezierCurveTo(2.5, -2.5, 3.2, -0.5, 3.0, 1.2);
    ctx.arc(0, 1.2, 3.0, 0, Math.PI);
    ctx.bezierCurveTo(-3.2, -0.5, -2.2, -2.2, -1.2, -3.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.5, 5.5);
    ctx.lineTo(4.5, 5.5);
    ctx.stroke();
  } else if (type === 'hunting') {
    ctx.beginPath();
    ctx.arc(4, 4, 8, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.lineTo(4, -4);
    ctx.moveTo(1.5, -4);
    ctx.lineTo(4, -4);
    ctx.lineTo(4, -1.5);
    ctx.stroke();
  } else if (type === 'story') {
    ctx.strokeRect(-3, -3.5, 6, 7.5);
    ctx.beginPath();
    ctx.moveTo(-2, -3.5);
    ctx.lineTo(-2, -4.8);
    ctx.lineTo(2, -4.8);
    ctx.lineTo(2, -3.5);
    ctx.moveTo(0, -1);
    ctx.lineTo(0, 1.5);
    ctx.moveTo(-3.5, 5);
    ctx.lineTo(3.5, 5);
    ctx.stroke();
  } else if (type === 'shrine') {
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(3, -1);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-3, -1);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.5, 5.5);
    ctx.lineTo(4.5, 5.5);
    ctx.stroke();
  } else if (type === 'bounty') {
    ctx.beginPath();
    ctx.moveTo(-3.5, -3.5);
    ctx.quadraticCurveTo(-5, -4.5, -4.5, -5.5);
    ctx.quadraticCurveTo(-3, -4.8, -2.2, -3.8);
    ctx.lineTo(2.2, -3.8);
    ctx.quadraticCurveTo(3, -4.8, 4.5, -5.5);
    ctx.quadraticCurveTo(5, -4.5, 3.5, -3.5);
    ctx.bezierCurveTo(5, -2, 5.2, 2.8, 0, 4.5);
    ctx.bezierCurveTo(-5.2, 2.8, -5, -2, -3.5, -3.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-1.8, 0, 0.9, 0, Math.PI * 2);
    ctx.arc(1.8, 0, 0.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'stronghold') {
    ctx.beginPath();
    ctx.moveTo(-5.5, 4);
    ctx.lineTo(5.5, 4);
    ctx.lineTo(5.5, -2.5);
    ctx.lineTo(2.5, 0);
    ctx.lineTo(0, -5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5.5, -2.5);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.5, 5.8);
    ctx.lineTo(4.5, 5.8);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-4.5, 4.5);
    ctx.lineTo(4.5, -4.5);
    ctx.moveTo(2, -4.5);
    ctx.lineTo(4.5, -4.5);
    ctx.lineTo(4.5, -2);
    ctx.moveTo(4.5, 4.5);
    ctx.lineTo(-4.5, -4.5);
    ctx.moveTo(-2, -4.5);
    ctx.lineTo(-4.5, -4.5);
    ctx.lineTo(-4.5, -2);
    ctx.stroke();
  }
  ctx.restore();
}

export class OverworldMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.atlasImages = {};
    this.noiseTable = buildFogNoiseTable();
    this.fogCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.fogCanvas) {
      this.fogCanvas.width = FOG_W;
      this.fogCanvas.height = FOG_H;
      this.fogCtx = this.fogCanvas.getContext('2d', { alpha: true });
      this.fogCtx.imageSmoothingEnabled = false;
      this.fogImg = this.fogCtx.createImageData(FOG_W, FOG_H);
      this.fogBuf32 = new Uint32Array(this.fogImg.data.buffer);
    }
    this.emitX = new Float32Array(128);
    this.emitY = new Float32Array(128);
    this.emitR = new Float32Array(128);
    this.emitMaxR2 = new Float32Array(128);
    this.fogStateByArea = {};
    this.lastAreaId = null;
    this.lastClearedCount = -1;
    this.lastDrawSec = null;
    this.loadFallbackAtlas();
  }

  loadFallbackAtlas() {
    if (typeof Image === 'undefined') return;
    for (const id of ['sunlit_glade', 'citadel_of_ash']) {
      if (this.atlasImages[id]) continue;
      const img = new Image();
      img.src = `./assets/atlas/${id}.png`;
      this.atlasImages[id] = img;
    }
  }

  setAtlasImages(atlas) {
    if (!atlas) return;
    for (const [id, img] of Object.entries(atlas)) {
      if (img) this.atlasImages[id] = img;
    }
  }

  ensureAreaFog(area) {
    if (this.fogStateByArea[area.id]) return this.fogStateByArea[area.id];
    const byId = Object.fromEntries(area.nodes.map((n) => [n.id, n]));
    const nodeFog = area.nodes.map((n) => ({
      id: n.id,
      px: (n.x / ATLAS_W) * FOG_W,
      py: (n.y / ATLAS_H) * FOG_H,
      radius: 0,
      targetRadius: 0,
    }));
    const edgeCorridors = getAreaEdges(area).map((e) => {
      const na = byId[e.a];
      const nb = byId[e.b];
      const ax = (na.x / ATLAS_W) * FOG_W;
      const ay = (na.y / ATLAS_H) * FOG_H;
      const bx = (nb.x / ATLAS_W) * FOG_W;
      const by = (nb.y / ATLAS_H) * FOG_H;
      const cx = (e.cx / ATLAS_W) * FOG_W;
      const cy = (e.cy / ATLAS_H) * FOG_H;
      const pts = [];
      const steps = 7;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const omt = 1 - t;
        pts.push({
          x: omt * omt * ax + 2 * omt * t * cx + t * t * bx,
          y: omt * omt * ay + 2 * omt * t * cy + t * t * by,
        });
      }
      return { a: e.a, b: e.b, pts, radius: 0, targetRadius: 0 };
    });
    const entry = { nodeFog, edgeCorridors, initialized: false };
    this.fogStateByArea[area.id] = entry;
    return entry;
  }

  syncFogTargets(area, state, instant = false) {
    const fog = this.ensureAreaFog(area);
    const shouldSnap = instant || !fog.initialized;
    fog.initialized = true;
    for (const nf of fog.nodeFog) {
      const cleared = isNodeCleared(state, nf.id);
      const discovered = isNodeDiscovered(state, area.id, nf.id);
      if (cleared) nf.targetRadius = 38;
      else if (discovered) nf.targetRadius = 15.5;
      else nf.targetRadius = 0;
      if (shouldSnap) nf.radius = nf.targetRadius;
    }
    for (const ec of fog.edgeCorridors) {
      const aClr = isNodeCleared(state, ec.a);
      const bClr = isNodeCleared(state, ec.b);
      const aDisc = isNodeDiscovered(state, area.id, ec.a);
      const bDisc = isNodeDiscovered(state, area.id, ec.b);
      if (aClr && bClr) ec.targetRadius = 15;
      else if ((aClr && bDisc) || (bClr && aDisc)) ec.targetRadius = 10.5;
      else ec.targetRadius = 0;
      if (shouldSnap) ec.radius = ec.targetRadius;
    }
  }

  pickNode(clientX, clientY, state) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * ATLAS_W;
    const y = ((clientY - rect.top) / rect.height) * ATLAS_H;
    const area = getArea(state.areaId);
    for (const node of area.nodes) {
      const r = getNodeRadius(node) + 6;
      if (Math.hypot(x - node.x, y - node.y) <= r) {
        return node.id;
      }
    }
    return null;
  }

  renderFogLayer(area, state, nowSec, dt) {
    if (!this.fogCanvas || !this.fogCtx) return;
    const areaChanged = this.lastAreaId !== area.id;
    const resetSnap = this.lastClearedCount > (state.clearedNodes?.length ?? 0);
    this.lastAreaId = area.id;
    this.lastClearedCount = state.clearedNodes?.length ?? 0;

    this.syncFogTargets(area, state, areaChanged || resetSnap);
    const fog = this.ensureAreaFog(area);
    const lerpAlpha = 1 - Math.exp(-dt * 6.0);
    let emitCount = 0;

    for (let i = 0; i < fog.nodeFog.length; i++) {
      const nf = fog.nodeFog[i];
      if (Math.abs(nf.targetRadius - nf.radius) > 0.05) {
        nf.radius += (nf.targetRadius - nf.radius) * lerpAlpha;
      } else {
        nf.radius = nf.targetRadius;
      }
      if (nf.radius > 0.5) {
        this.emitX[emitCount] = nf.px;
        this.emitY[emitCount] = nf.py;
        this.emitR[emitCount] = nf.radius;
        this.emitMaxR2[emitCount] = (nf.radius * 1.24) * (nf.radius * 1.24);
        emitCount++;
      }
    }

    for (let i = 0; i < fog.edgeCorridors.length; i++) {
      const ec = fog.edgeCorridors[i];
      if (Math.abs(ec.targetRadius - ec.radius) > 0.05) {
        ec.radius += (ec.targetRadius - ec.radius) * lerpAlpha;
      } else {
        ec.radius = ec.targetRadius;
      }
      if (ec.radius > 0.5) {
        for (let j = 0; j < ec.pts.length; j++) {
          const p = ec.pts[j];
          this.emitX[emitCount] = p.x;
          this.emitY[emitCount] = p.y;
          this.emitR[emitCount] = ec.radius;
          this.emitMaxR2[emitCount] = (ec.radius * 1.24) * (ec.radius * 1.24);
          emitCount++;
        }
      }
    }

    const theme = FOG_THEMES[area.id] ?? FOG_THEMES.sunlit_glade;
    const fx1 = nowSec * 4.5;
    const fy1 = nowSec * 1.8;
    const fx2 = nowSec * 7.0;
    const fy2 = nowSec * 3.2;
    const dx1 = Math.floor(fx1);
    const dy1 = Math.floor(fy1);
    const dx2 = Math.floor(fx2);
    const dy2 = Math.floor(fy2);
    const tx1 = fx1 - dx1;
    const ty1 = fy1 - dy1;
    const w1_00 = (1 - tx1) * (1 - ty1);
    const w1_10 = tx1 * (1 - ty1);
    const w1_01 = (1 - tx1) * ty1;
    const w1_11 = tx1 * ty1;
    const tx2 = fx2 - dx2;
    const ty2 = fy2 - dy2;
    const w2_00 = (1 - tx2) * (1 - ty2);
    const w2_10 = tx2 * (1 - ty2);
    const w2_01 = (1 - tx2) * ty2;
    const w2_11 = tx2 * ty2;
    const bossNode = area.nodes.find((n) => n.id === area.bossNodeId || n.type === 'stronghold');
    const bossLocked = bossNode ? !isNodeDiscovered(state, area.id, bossNode.id) : false;
    const bossPx = bossNode ? (bossNode.x / ATLAS_W) * FOG_W : 0;
    const bossPy = bossNode ? (bossNode.y / ATLAS_H) * FOG_H : 0;
    const bossPulse = 0.55 + 0.45 * Math.sin(nowSec * 2.1);

    const nt = this.noiseTable;
    let idx = 0;
    for (let py = 0; py < FOG_H; py++) {
      const y1a = (py * 2 + dy1) & 255;
      const y1b = (y1a + 1) & 255;
      const ny1a = y1a * 256;
      const ny1b = y1b * 256;
      const y2a = (py * 3 - dy2) & 255;
      const y2b = (y2a - 1) & 255;
      const ny2a = y2a * 256;
      const ny2b = y2b * 256;
      for (let px = 0; px < FOG_W; px++, idx++) {
        const x1a = (px * 2 + dx1) & 255;
        const x1b = (x1a + 1) & 255;
        const n1 = nt[ny1a + x1a] * w1_00 + nt[ny1a + x1b] * w1_10 + nt[ny1b + x1a] * w1_01 + nt[ny1b + x1b] * w1_11;
        const x2a = (px * 3 + dx2) & 255;
        const x2b = (x2a + 1) & 255;
        const n2 = nt[ny2a + x2a] * w2_00 + nt[ny2a + x2b] * w2_10 + nt[ny2b + x2a] * w2_01 + nt[ny2b + x2b] * w2_11;
        const cloud = n1 * 0.65 + n2 * 0.35;

        let maxVis = 0;
        const warp = 0.76 + 0.46 * cloud;
        for (let e = 0; e < emitCount; e++) {
          const dx = px - this.emitX[e];
          const dy = py - this.emitY[e];
          const d2 = dx * dx + dy * dy;
          if (d2 < this.emitMaxR2[e]) {
            const effR = this.emitR[e] * warp;
            const dist = Math.sqrt(d2);
            const v = 1 - dist / effR;
            if (v > maxVis) maxVis = v;
          }
        }

        const visMod = maxVis + (cloud - 0.5) * 0.16;
        if (visMod >= 0.56) {
          this.fogBuf32[idx] = 0;
          continue;
        }

        let col;
        if (visMod >= 0.36) {
          col = cloud > 0.54 ? theme.fringeLight : theme.fringeDark;
        } else if (visMod >= 0.17) {
          col = cloud > 0.50 ? theme.midLight : theme.midDark;
        } else if (cloud > 0.69) {
          col = theme.shroudWisp;
        } else if (cloud > 0.56) {
          col = theme.shroudMid;
        } else if (cloud > 0.40) {
          col = theme.shroudDeep;
        } else {
          col = theme.shroudCore;
        }

        if (bossLocked) {
          const bdx = px - bossPx;
          const bdy = py - bossPy;
          const bd2 = bdx * bdx + bdy * bdy;
          if (bd2 < 256) {
            const bd = Math.sqrt(bd2);
            const glow = (1 - bd / 16) * (0.45 + 0.55 * cloud) * bossPulse;
            if (bd < 2.6 && glow > 0.36) col = theme.bossHeart;
            else if (bd < 6.8 && glow > 0.24) col = theme.bossMid;
            else if (glow > 0.14) col = theme.bossOuter;
          }
        }

        this.fogBuf32[idx] = col;
      }
    }

    if (bossLocked) {
      for (let f = 0; f < 5; f++) {
        const ang = nowSec * (0.55 + f * 0.14) + f * 1.25;
        const rad = 5 + (f % 3) * 3.5 + Math.sin(nowSec * 1.7 + f) * 1.5;
        const fx = Math.round(bossPx + Math.cos(ang) * rad);
        const fy = Math.round(bossPy + Math.sin(ang * 0.85) * rad * 0.75);
        if (fx >= 0 && fx < FOG_W && fy >= 0 && fy < FOG_H) {
          const twinkle = 0.5 + 0.5 * Math.sin(nowSec * 4.2 + f * 2.1);
          if (twinkle > 0.35) {
            const [mr, mg, mb] = f % 2 === 0 ? theme.moteA : theme.moteB;
            this.fogBuf32[fy * FOG_W + fx] = abgr(mr, mg, mb, Math.round(130 + twinkle * 110));
          }
        }
      }
    }

    this.fogCtx.putImageData(this.fogImg, 0, 0);
  }

  draw(state, nowSec = performance.now() / 1000) {
    const ctx = this.ctx;
    const area = getArea(state.areaId);
    const dt = this.lastDrawSec == null ? 0.016 : Math.min(0.05, Math.max(0.001, nowSec - this.lastDrawSec));
    this.lastDrawSec = nowSec;

    ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    ctx.imageSmoothingEnabled = false;

    const mapImg = this.atlasImages[area.id];
    if (mapImg && mapImg.complete && mapImg.naturalWidth > 0) {
      ctx.drawImage(mapImg, 0, 0, ATLAS_W, ATLAS_H);
    } else {
      ctx.fillStyle = area.id === 'citadel_of_ash' ? '#140d0e' : '#0c141f';
      ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);
    }

    this.renderFogLayer(area, state, nowSec, dt);
    if (this.fogCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.fogCanvas, 0, 0, ATLAS_W, ATLAS_H);
    }

    // Subtle edge vignette for HUD readability without dulling the center
    const vig = ctx.createRadialGradient(
      ATLAS_W * 0.5, ATLAS_H * 0.5, ATLAS_W * 0.28,
      ATLAS_W * 0.5, ATLAS_H * 0.5, ATLAS_W * 0.64
    );
    vig.addColorStop(0, 'rgba(11, 13, 19, 0)');
    vig.addColorStop(1, 'rgba(11, 13, 19, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, ATLAS_W, ATLAS_H);

    // Curved brass/amber route trails between discovered/cleared nodes
    const byId = Object.fromEntries(area.nodes.map((n) => [n.id, n]));
    for (const edge of getAreaEdges(area)) {
      const aClr = isNodeCleared(state, edge.a);
      const bClr = isNodeCleared(state, edge.b);
      const aDisc = isNodeDiscovered(state, area.id, edge.a);
      const bDisc = isNodeDiscovered(state, area.id, edge.b);
      const revealed = (aClr && bClr) || (aClr && bDisc) || (bClr && aDisc);
      if (!revealed) continue;

      const na = byId[edge.a];
      const nb = byId[edge.b];
      if (!na || !nb) continue;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(na.x, na.y);
      ctx.quadraticCurveTo(edge.cx, edge.cy, nb.x, nb.y);

      if (aClr && bClr) {
        ctx.strokeStyle = 'rgba(246, 214, 113, 0.28)';
        ctx.lineWidth = 5.4;
        ctx.stroke();
        ctx.strokeStyle = '#e4bc64';
        ctx.lineWidth = 2.1;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(103, 184, 246, 0.25)';
        ctx.lineWidth = 4.8;
        ctx.stroke();
        ctx.setLineDash([5.5, 4.2]);
        ctx.lineDashOffset = -nowSec * 14;
        ctx.strokeStyle = '#f6d671';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }

    // PoE2-style circular waystone medallions (discovered nodes only)
    for (const node of area.nodes) {
      if (!isNodeDiscovered(state, area.id, node.id)) continue;

      const cleared = isNodeCleared(state, node.id);
      const isCurrent = state.currentNodeId === node.id;
      const selected = state.selectedNodeId === node.id;
      const invasion = isNodeInvasion(state, area.id, node.id);
      const meta = NODE_TYPE_META[node.type] ?? NODE_TYPE_META.skirmish;
      const r = getNodeRadius(node);
      const ringColor = invasion ? '#ff4a5e' : meta.color;

      ctx.save();

      // Pulsing frontier ring or invasion alert ring
      if (invasion) {
        const p = (nowSec * 1.4) % 1;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 2 + p * 6, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 74, 94, ${(1 - p) * 0.85})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (!cleared) {
        const p = (nowSec * 0.5) % 1;
        const scale = 0.92 + p * 0.42;
        const alpha = p < 0.7 ? (1 - p / 0.7) * 0.78 : 0;
        if (alpha > 0.01) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, (r + 3) * scale, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(246, 214, 113, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Selection halo
      if (selected) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(11, 13, 19, 0.88)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Drop shadow + dark obsidian medallion core
      ctx.shadowColor = 'rgba(0, 0, 0, 0.84)';
      ctx.shadowBlur = isCurrent ? 8 : 5;
      ctx.shadowOffsetY = 1.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0b0d13';
      ctx.fill();
      ctx.shadowColor = 'transparent';

      // Type-colored outer ring
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = isCurrent ? 2.2 : 1.8;
      ctx.stroke();

      // Inner specular rim
      ctx.beginPath();
      ctx.arc(node.x, node.y, r - 2.3, 0, Math.PI * 2);
      ctx.strokeStyle = cleared ? 'rgba(246, 214, 113, 0.28)' : 'rgba(255, 240, 200, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Waystone glyph
      const glyphScale = node.type === 'stronghold' ? 1.15 : node.type === 'town' ? 1.05 : 0.94;
      drawWaystoneGlyph(ctx, node.type, node.x, node.y, ringColor, glyphScale);

      // Golden check badge on cleared non-safe nodes
      if (cleared && !invasion && node.type !== 'town' && node.type !== 'camp') {
        const bx = node.x + r * 0.72;
        const by = node.y - r * 0.72;
        ctx.beginPath();
        ctx.arc(bx, by, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = '#e4bc64';
        ctx.fill();
        ctx.strokeStyle = '#fff6de';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx - 2.1, by + 0.1);
        ctx.lineTo(bx - 0.5, by + 1.8);
        ctx.lineTo(bx + 2.3, by - 1.7);
        ctx.strokeStyle = '#0b0d13';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }

      // PARTY pill tag above active/current node
      if (isCurrent) {
        const tagW = 34;
        const tagH = 11.5;
        const tagX = node.x - tagW * 0.5;
        const tagY = node.y - r - 14;
        ctx.beginPath();
        ctx.roundRect(tagX, tagY, tagW, tagH, 3);
        ctx.fillStyle = '#f6d671';
        ctx.fill();
        ctx.strokeStyle = '#0b0d13';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.font = '700 7.5px "Geist", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0b0d13';
        ctx.fillText('PARTY', node.x, tagY + tagH * 0.53);
      }

      // Crisp node label pill
      const isKey = node.type === 'town' || node.type === 'stronghold';
      ctx.font = `${isKey ? 600 : 500} ${isKey ? 9.5 : 8.5}px "Geist", sans-serif`;
      const textW = ctx.measureText(node.name).width;
      const padX = 5;
      const pillW = textW + padX * 2;
      const pillH = 14;

      let labelX = node.x - pillW * 0.5;
      let labelY = node.y + r + 4;
      if (node.labelPos === 'bottom-left') {
        labelX = node.x - pillW + r * 0.7;
      } else if (node.labelPos === 'above' || node.y > 395) {
        labelY = node.y - r - pillH - 4;
      }
      labelX = Math.max(6, Math.min(ATLAS_W - pillW - 6, labelX));

      ctx.beginPath();
      ctx.roundRect(labelX, labelY, pillW, pillH, 3);
      ctx.fillStyle = 'rgba(11, 13, 19, 0.90)';
      ctx.fill();
      ctx.strokeStyle = selected ? 'rgba(246, 214, 113, 0.72)' : 'rgba(201, 164, 92, 0.36)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? '#fff6de' : '#f3ede0';
      ctx.fillText(node.name, labelX + pillW * 0.5, labelY + pillH * 0.53);

      ctx.restore();
    }
  }
}
