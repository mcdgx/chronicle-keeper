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
    nodes: [
      {
        id: 'oakhaven',
        name: 'Oakhaven Village',
        type: 'town',
        x: 145,
        y: 278,
        connections: ['dewy_meadow', 'whispering_wilds'],
        summary: 'A timbered haven at the edge of the glade. Restores full HP & MP and resets your Expedition Streak.',
      },
      {
        id: 'dewy_meadow',
        name: 'Dewy Meadow',
        type: 'skirmish',
        stage: 'forest',
        x: 242,
        y: 205,
        connections: ['oakhaven', 'mossy_wayfarer', 'sunlit_shrine'],
        enemies: [
          { template: 'leaf_slime', x: 52, y: 244, wideX: 98, wideY: 162 },
          { template: 'mud_snail', x: 102, y: 288, wideX: 172, wideY: 186 },
          { template: 'spore_toad', x: 56, y: 342, wideX: 112, wideY: 214 },
        ],
        rewardGold: 120,
        summary: 'Woodland slimes and spore toads gather along the sunlit brook.',
      },
      {
        id: 'sunlit_shrine',
        name: 'Sunlit Relic Shrine',
        type: 'shrine',
        x: 215,
        y: 112,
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
        x: 248,
        y: 358,
        connections: ['oakhaven', 'canopy_crossing'],
        enemies: [
          { template: 'needle_bat', x: 62, y: 256, wideX: 112, wideY: 168 },
          { template: 'lantern_firefly', x: 96, y: 318, wideX: 176, wideY: 204 },
          { template: 'forest_wolf', x: 58, y: 346, wideX: 106, wideY: 216 },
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
        x: 352,
        y: 196,
        connections: ['dewy_meadow', 'ancient_hollow'],
        enemies: [
          { template: 'forest_wolf', x: 64, y: 258, wideX: 112, wideY: 174 },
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
        x: 358,
        y: 344,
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
        x: 454,
        y: 268,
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
        x: 560,
        y: 250,
        connections: ['ancient_hollow', 'bramble_lair', 'moss_golem_heart'],
        summary: 'Waystone checkpoint. Restores full HP & MP while keeping your Expedition Streak intact.',
      },
      {
        id: 'bramble_lair',
        name: "Bramble Stalker's Lair",
        type: 'bounty',
        stage: 'forest',
        x: 562,
        y: 142,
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
        x: 682,
        y: 220,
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
    nodes: [
      {
        id: 'ashgate_camp',
        name: 'Ashgate Camp',
        type: 'camp',
        x: 155,
        y: 274,
        connections: ['cinder_gate', 'ember_approaches'],
        summary: 'Obsidian waystone camp overlooking the lava chasm. Restores full HP & MP without resetting your streak.',
      },
      {
        id: 'cinder_gate',
        name: 'Cinder Gate',
        type: 'skirmish',
        stage: 'bridge',
        x: 272,
        y: 202,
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
        x: 254,
        y: 108,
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
        x: 284,
        y: 356,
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
        x: 416,
        y: 204,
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
        x: 432,
        y: 332,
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
        x: 608,
        y: 244,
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
  if (isNodeCleared(state, nodeId)) {
    state.currentNodeId = nodeId;
    if (node.type === 'town') {
      state.lastSafeNodeId = nodeId;
      restorePartyHpMp(state, { resetStreak: true });
      state.lastNotice = `Rested at ${node.name}. Party restored and streak reset.`;
    } else if (node.type === 'camp') {
      state.lastSafeNodeId = nodeId;
      restorePartyHpMp(state, { resetStreak: false });
      state.lastNotice = `Rested at ${node.name}. Party restored; ${state.streak}x streak kept.`;
    }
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
// HD-2D Procedural Hexagonal World Atlas Renderer (960x540 @ 120fps)
// =============================================================================

const HEX_R = 25;

function hexPoints(cx, cy, r = HEX_R) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
  }
  return pts;
}

function traceHex(ctx, cx, cy, r = HEX_R) {
  const pts = hexPoints(cx, cy, r);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 6; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawTreeCluster(ctx, x, y, scale, rand, dark = false) {
  const tones = dark
    ? ['#11221b', '#173024', '#214231', '#2d5840']
    : ['#152c20', '#1e3e2b', '#2a5539', '#3d744b'];
  const r = 10 * scale;
  ctx.fillStyle = 'rgba(4, 8, 10, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + r * 0.65, r * 0.9, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 3; i++) {
    const ox = (rand() - 0.5) * r * 0.7;
    const oy = (rand() - 0.5) * r * 0.45 - i * 2.5 * scale;
    ctx.fillStyle = tones[i];
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, r * (0.82 - i * 0.14), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = tones[3];
  ctx.beginPath();
  ctx.arc(x - r * 0.18, y - r * 0.32, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
}

function buildGladeTerrain() {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 540;
  const ctx = c.getContext('2d');
  const rand = seededRand(4109);

  // Base mossy dark-fantasy parchment-forest gradient
  const bg = ctx.createLinearGradient(0, 0, 960, 540);
  bg.addColorStop(0, '#131d19');
  bg.addColorStop(0.5, '#192921');
  bg.addColorStop(1, '#101917');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 960, 540);

  // Subtle sunlit glade clearings
  const clearings = [
    [145, 278, 120, 'rgba(72, 104, 62, 0.22)'],
    [350, 250, 180, 'rgba(84, 118, 68, 0.18)'],
    [560, 230, 140, 'rgba(64, 96, 60, 0.18)'],
    [682, 220, 110, 'rgba(92, 110, 62, 0.20)'],
  ];
  for (const [gx, gy, gr, col] of clearings) {
    const g = ctx.createRadialGradient(gx, gy, 10, gx, gy, gr);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(20, 32, 24, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 960, 540);
  }

  // Terrain elevation contour lines
  ctx.strokeStyle = 'rgba(182, 206, 152, 0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    const yBase = 40 + i * 38;
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= 960; x += 60) {
      ctx.lineTo(x, yBase + Math.sin(x * 0.01 + i) * 14 + (rand() - 0.5) * 6);
    }
    ctx.stroke();
  }

  // Winding sunlit river cutting through the glade
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(295, -10);
  ctx.bezierCurveTo(300, 120, 275, 220, 312, 315);
  ctx.bezierCurveTo(345, 395, 290, 465, 328, 550);
  ctx.strokeStyle = '#0c181d';
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.strokeStyle = '#1b3e4c';
  ctx.lineWidth = 20;
  ctx.stroke();
  ctx.strokeStyle = '#2d6272';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.restore();

  // Dirt trails along node connections
  const area = OVERWORLD_AREAS.sunlit_glade;
  const drawn = new Set();
  ctx.save();
  ctx.lineCap = 'round';
  for (const node of area.nodes) {
    for (const targetId of node.connections) {
      const key = [node.id, targetId].sort().join('--');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const other = area.nodes.find((n) => n.id === targetId);
      if (!other) continue;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.quadraticCurveTo(
        (node.x + other.x) * 0.5,
        (node.y + other.y) * 0.5 + (rand() - 0.5) * 18,
        other.x,
        other.y
      );
      ctx.strokeStyle = 'rgba(42, 34, 24, 0.72)';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110, 92, 64, 0.36)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Stone ruins near Ancient Hollow & Moss Golem Stronghold
  const ruins = [[432, 240], [472, 292], [654, 188], [712, 248], [192, 134]];
  for (const [rx, ry] of ruins) {
    ctx.fillStyle = '#3a4246';
    ctx.fillRect(rx - 7, ry - 4, 14, 8);
    ctx.fillStyle = '#5c6668';
    ctx.fillRect(rx - 6, ry - 4, 12, 3);
    ctx.fillStyle = '#28362a';
    ctx.fillRect(rx - 4, ry - 2, 5, 3);
  }

  // Forest canopy groves avoiding node centers
  for (let i = 0; i < 95; i++) {
    const tx = 30 + rand() * 900;
    const ty = 40 + rand() * 470;
    const tooClose = area.nodes.some((n) => Math.hypot(n.x - tx, n.y - ty) < 44);
    if (tooClose) continue;
    drawTreeCluster(ctx, tx, ty, 0.75 + rand() * 0.65, rand, ty > 380 || tx > 720);
  }

  // Golden sunbeams from upper-left
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const sx = 130 + i * 190;
    const beam = ctx.createLinearGradient(sx, 0, sx + 180, 420);
    beam.addColorStop(0, 'rgba(246, 214, 113, 0.08)');
    beam.addColorStop(1, 'rgba(246, 214, 113, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + 70, 0);
    ctx.lineTo(sx + 260, 440);
    ctx.lineTo(sx + 130, 440);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  return c;
}

function buildCitadelTerrain() {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 540;
  const ctx = c.getContext('2d');
  const rand = seededRand(8821);

  const bg = ctx.createLinearGradient(0, 0, 960, 540);
  bg.addColorStop(0, '#141118');
  bg.addColorStop(0.55, '#1d161d');
  bg.addColorStop(1, '#100d14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 960, 540);

  // Volcanic lava fissures
  const fissures = [
    [[210, 540], [238, 390], [218, 250], [202, 110], [225, 0]],
    [[515, 540], [535, 380], [512, 240], [545, 90], [520, 0]],
    [[518, 310], [660, 355], [780, 430]],
  ];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pts of fissures) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = '#3c1214';
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.strokeStyle = '#9e2a1b';
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = '#f28c28';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.restore();

  // Basalt ridges & jagged rocks
  for (let i = 0; i < 48; i++) {
    const rx = 40 + rand() * 880;
    const ry = 40 + rand() * 460;
    const tooClose = OVERWORLD_AREAS.citadel_of_ash.nodes.some((n) => Math.hypot(n.x - rx, n.y - ry) < 42);
    if (tooClose) continue;
    const w = 14 + rand() * 22;
    const h = 10 + rand() * 14;
    ctx.fillStyle = '#0c0a10';
    ctx.beginPath();
    ctx.moveTo(rx - w * 0.5, ry + h * 0.4);
    ctx.lineTo(rx - w * 0.2, ry - h * 0.6);
    ctx.lineTo(rx + w * 0.3, ry - h * 0.4);
    ctx.lineTo(rx + w * 0.5, ry + h * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(196, 150, 120, 0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Obsidian bridge & fortress roads
  const area = OVERWORLD_AREAS.citadel_of_ash;
  const drawn = new Set();
  ctx.save();
  ctx.lineCap = 'round';
  for (const node of area.nodes) {
    for (const targetId of node.connections) {
      const key = [node.id, targetId].sort().join('--');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const other = area.nodes.find((n) => n.id === targetId);
      if (!other) continue;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(other.x, other.y);
      ctx.strokeStyle = '#0e0d14';
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 118, 138, 0.34)';
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Fortress spires around Throne of Ignis Rex
  const spires = [[575, 195], [648, 195], [575, 295], [648, 295]];
  for (const [sx, sy] of spires) {
    ctx.fillStyle = '#241e2a';
    ctx.fillRect(sx - 6, sy - 10, 12, 20);
    ctx.fillStyle = '#3d3246';
    ctx.fillRect(sx - 5, sy - 10, 10, 4);
    ctx.fillStyle = '#e85a2a';
    ctx.fillRect(sx - 2, sy - 3, 4, 4);
  }

  return c;
}

function drawNodeIcon(ctx, type, cx, cy, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (type === 'town') {
    // House / roof
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 1);
    ctx.lineTo(cx, cy - 7);
    ctx.lineTo(cx + 8, cy + 1);
    ctx.stroke();
    ctx.strokeRect(cx - 5, cy + 1, 10, 7);
  } else if (type === 'camp') {
    // Tent / waystone
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy + 6);
    ctx.lineTo(cx, cy - 7);
    ctx.lineTo(cx + 7, cy + 6);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 1);
    ctx.lineTo(cx, cy + 6);
    ctx.stroke();
  } else if (type === 'hunting') {
    // Crosshair / bow target
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy);
    ctx.lineTo(cx + 9, cy);
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx, cy + 9);
    ctx.stroke();
  } else if (type === 'story' || type === 'shrine') {
    // 4-point star
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 2.5, cy - 2.5);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx + 2.5, cy + 2.5);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 2.5, cy + 2.5);
    ctx.lineTo(cx - 8, cy);
    ctx.lineTo(cx - 2.5, cy - 2.5);
    ctx.closePath();
    ctx.stroke();
  } else if (type === 'bounty') {
    // Elite diamond + horns
    ctx.beginPath();
    ctx.moveTo(cx, cy - 8);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'stronghold') {
    // Crown
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 5);
    ctx.lineTo(cx - 8, cy - 4);
    ctx.lineTo(cx - 3, cy + 1);
    ctx.lineTo(cx, cy - 7);
    ctx.lineTo(cx + 3, cy + 1);
    ctx.lineTo(cx + 8, cy - 4);
    ctx.lineTo(cx + 8, cy + 5);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Skirmish: crossed blades
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 6);
    ctx.lineTo(cx + 6, cy - 6);
    ctx.moveTo(cx + 6, cy + 6);
    ctx.lineTo(cx - 6, cy - 6);
    ctx.stroke();
  }
  ctx.restore();
}

export class OverworldMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.terrains = {
      sunlit_glade: buildGladeTerrain(),
      citadel_of_ash: buildCitadelTerrain(),
    };
  }

  pickNode(clientX, clientY, state) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * 960;
    const y = ((clientY - rect.top) / rect.height) * 540;
    const area = getArea(state.areaId);
    for (const node of area.nodes) {
      if (Math.hypot(x - node.x, y - node.y) <= HEX_R + 5) {
        return node.id;
      }
    }
    return null;
  }

  draw(state, nowSec = performance.now() / 1000) {
    const ctx = this.ctx;
    const area = getArea(state.areaId);
    const terrain = this.terrains[area.id] ?? this.terrains.sunlit_glade;
    ctx.clearRect(0, 0, 960, 540);
    ctx.drawImage(terrain, 0, 0);

    // Subtle ambient shimmer (river highlights or lava embers)
    ctx.save();
    if (area.id === 'sunlit_glade') {
      ctx.fillStyle = 'rgba(180, 232, 240, 0.24)';
      for (let i = 0; i < 6; i++) {
        const y = ((nowSec * 18 + i * 92) % 540);
        const x = 300 + Math.sin(y * 0.02) * 14;
        ctx.fillRect(x, y, 6, 2);
      }
    } else {
      ctx.fillStyle = 'rgba(255, 162, 66, 0.36)';
      for (let i = 0; i < 12; i++) {
        const y = 540 - ((nowSec * 24 + i * 48) % 540);
        const x = 140 + ((i * 73) % 680) + Math.sin(nowSec * 1.5 + i) * 8;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();

    // Brass route lines between discovered nodes
    const drawnEdges = new Set();
    for (const node of area.nodes) {
      const nDisc = isNodeDiscovered(state, area.id, node.id);
      for (const targetId of node.connections) {
        const key = [node.id, targetId].sort().join('--');
        if (drawnEdges.has(key)) continue;
        drawnEdges.add(key);
        const other = area.nodes.find((n) => n.id === targetId);
        if (!other) continue;
        const oDisc = isNodeDiscovered(state, area.id, other.id);
        if (!nDisc && !oDisc) continue;
        const bothCleared = isNodeCleared(state, node.id) && isNodeCleared(state, other.id);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(other.x, other.y);
        if (bothCleared) {
          ctx.strokeStyle = 'rgba(228, 201, 142, 0.62)';
          ctx.lineWidth = 2.2;
        } else {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = 'rgba(228, 201, 142, 0.36)';
          ctx.lineWidth = 1.6;
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // Hexagonal nodes
    for (const node of area.nodes) {
      const discovered = isNodeDiscovered(state, area.id, node.id);
      const cleared = isNodeCleared(state, node.id);
      const selected = state.selectedNodeId === node.id;
      const invasion = isNodeInvasion(state, area.id, node.id);
      const meta = NODE_TYPE_META[node.type] ?? NODE_TYPE_META.skirmish;

      ctx.save();
      traceHex(ctx, node.x, node.y, HEX_R);
      if (!discovered) {
        // Soft fog-of-war hex
        ctx.fillStyle = 'rgba(7, 9, 15, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(110, 124, 150, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(155, 165, 185, 0.45)';
        ctx.font = '600 12px "Geist", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', node.x, node.y + 1);
        ctx.restore();
        continue;
      }

      // Transparent hex interior so painted terrain shows underneath
      ctx.fillStyle = meta.fill;
      ctx.fill();

      // Outline
      const rimColor = invasion ? '#ff4a5e' : meta.color;
      ctx.strokeStyle = selected ? '#f6f2e9' : rimColor;
      ctx.lineWidth = selected ? 2.4 : 1.7;
      ctx.stroke();

      // Subtle inner brass ring when selected
      if (selected) {
        traceHex(ctx, node.x, node.y, HEX_R + 4);
        ctx.strokeStyle = 'rgba(246, 214, 113, 0.72)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Pulsing crimson ring for Invasion Alert
      if (invasion) {
        const pulse = (Math.sin(nowSec * 5.2) + 1) * 0.5;
        traceHex(ctx, node.x, node.y, HEX_R + 4 + pulse * 5);
        ctx.strokeStyle = `rgba(255, 74, 94, ${0.85 - pulse * 0.55})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      drawNodeIcon(ctx, node.type, node.x, node.y, rimColor);

      // Cleared checkmark badge (top-right vertex)
      if (cleared && !invasion && node.type !== 'town' && node.type !== 'camp') {
        ctx.fillStyle = '#13241c';
        ctx.beginPath();
        ctx.arc(node.x + 17, node.y - 16, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#44d68c';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(node.x + 14, node.y - 16);
        ctx.lineTo(node.x + 16.5, node.y - 13.5);
        ctx.lineTo(node.x + 20.5, node.y - 18.5);
        ctx.stroke();
      }

      // Node name label
      ctx.font = '600 10.5px "Geist", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6, 7, 11, 0.92)';
      ctx.strokeText(node.name, node.x, node.y + HEX_R + 5);
      ctx.fillStyle = selected ? '#f6d671' : '#f0f4fc';
      ctx.fillText(node.name, node.x, node.y + HEX_R + 5);
      ctx.restore();
    }

    // Party marker token on currentNodeId
    const curNode = getNode(area.id, state.currentNodeId);
    if (curNode) {
      const bob = Math.sin(nowSec * 3.4) * 2.5;
      const mx = curNode.x;
      const my = curNode.y - HEX_R - 11 + bob;
      ctx.save();
      ctx.fillStyle = '#0d1018';
      ctx.strokeStyle = '#f6d671';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mx, my - 9);
      ctx.lineTo(mx + 8, my);
      ctx.lineTo(mx, my + 9);
      ctx.lineTo(mx - 8, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6d671';
      ctx.beginPath();
      ctx.arc(mx, my, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
