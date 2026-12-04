# Chronicle Keeper — Live 240fps Skill & Atmosphere VFX Master Checklist

**Goal:** Upgrade every battle skill VFX and stage atmosphere effect (**113 effects total** — 107 skill/on-hit effects + 6 stage atmosphere FX) to **live 240fps `pixelfx`** with **full atmospheric FX**, **live 240fps on-hit bursts**, **zero default/stock `pixelfx` library animations**, and **frame-accurate impact-time sync** (damage numbers, heals, on-hit bursts, recoils, parry warnings, and screen shakes land **on impact**, never when the animation starts).

**Permanent Standard (Locked In for Every Effect):**
- **Live 240fps `pixelfx`:** Continuous floating-point time `t` (`src/pixelfx-live.js` modular runtime) — zero 30fps baked strips.
- **Full Atmospheric FX on ALL skills:** Every skill & animation VFX ships with synced battlefield atmosphere (elemental sky/stage mood dimming, wide radial light wash across stage & fighters, impact sky flash, fiery/elemental rim glow, and drifting ambient battlefield particles/embers/mist/sparks) + live 240fps stage atmosphere.
- **Live 240fps On-Hit / On-Heal Bursts:** Every damaging/healing skill fires its element's 3 randomized live 240fps `pixelfx` on-hit bursts right on each impact beat (with slight offset/flip jitter).
- **Zero default/stock `pixelfx` library animations:** Every rebuilt Legacy skill is 100% original Chronicle Keeper dark-fantasy craft (`E:\t3\tools\pixelfx\src\fx\skills\`).
- **Impact-time synced:** Every effect declares exact real-time impact beat(s); `ACCELERATION = 2` (1.0× real time); `engine.js` delays damage/heal/buff/parry/shake/on-hit bursts to impact for heroes, enemies, and items alike.
- **Preview-first gate:** All 11 newly designed Legacy skills + 6 Stage Atmosphere FX are previewed inline with full atmospheric FX & on-hit bursts for approval before wiring into the game & Chronicle Keeper Studio.

---

## Phase 0 — Universal Impact-Time Sync Engine Fix
- [x] Add effect-level default impact timing registry (`VFX_IMPACT_TIMES`) + audit `ACCELERATION = 2` for all converted effects
- [x] Update `src/engine.js` `resolveHero()`, `resolveEnemy()` (including parry warning lead synced to impact!), and `useItem()` so no attack, heal, or item lands at `t = 0.00s` before visual impact
- [x] Fix existing timing gaps on hero skills (`sb_rowan`, `attack`, `armor_break`, `power_break`, `blizzara`, `thundara`, `frost_jump`, `curaga`, `haste`, `aegis_guard`, `sb_alden`, `sb_ronin`, `sb_sera`, `sb_kael`, `sb_lyra`, plus verify all Tier 1/2/AoE `hitDelay` & `waveTimes`) and all 70+ `ENEMY_MOVES`
- [x] Add automated impact-timing sync guard to `tools/verify-animation-craft.mjs` (`npm run verify:art`)

---

## Phase 1 — 11 Legacy Skills (Custom Live 240fps `pixelfx` Rebuilds — FIRST)

### 1A. Proof Skill (Prove Craft & Impact Sync First)
- [x] `flame-pillar` — Custom dark-fantasy molten fissure telegraph → roaring spiraling fire column eruption → rising soot & ember aftermath (used by *Cinder Flame*, *Citadel Flame*, *Lantern Flash*, *Bramble Barrage*)

### 1B. Legacy Physical & Weapon Slashes (2)
- [ ] `sword-slash` — Custom luminous sweeping steel/energy cleave with crisp impact star & spark follow-through (used by basic *Attack*, *Claw Swipe*, *Iron Cleave*, *Executioner Slam*, etc.)
- [ ] `double-slash` — Custom 2-beat X-cross twin cleave synced to 2 distinct impact hits (used by *Armor Break*, *Power Break*, *Cross-Blade Reckoning*, *Iaijutsu Gale*, *Skybreaker Dive*, *Twin Halberd*, *Ashen Cleave*, etc.)

### 1C. Legacy Elemental, Healing & Soul Break Spells (5)
- [ ] `frost-nova` — Custom radial crystalline frost ring burst with faceted ice shards & shattering mist (used by *Blizzara*, *Frost Jump*, *Lantern Wisp*, *Dew Splash*, *Mire Spit*, etc.)
- [ ] `thunderclap` — Custom storm-crack sky bolt + high-voltage jagged forked arc + shock sparks (used by *Thundara*, *Quake Stomp*, *Runic Tremor*, *Sonic Screech*, etc.)
- [ ] `heal` — Custom luminous emerald-gold ascending restorative spiral, soft motes & pixel `+` glints (used by *Curaga*, *Haste*, healing items)
- [ ] `heal-aoe` — Custom sanctuary choir-light dome, rising restorative ribbons & drifting blessings across party (used by *Aegis Guard*, *Sanctuary Hymn*, party items)
- [ ] `meteor` — Custom cataclysmic astral meteor descent with flaming comet tail, ground-shattering crater shockwave & ember debris (used by *Astral Meteor*, Boss *Inferno Breath*)

### 1D. Legacy Moss Golem Boss Skills (3)
- [ ] `moss-rune-circle` — Custom carved ancient emerald-stone ground seal with awakening runes & moss motes
- [ ] `moss-granite-cleave` — Custom heavy runic granite slam with jagged mossy stone shards & shock dust
- [ ] `moss-leaf-storm` (layered `back` + `front`) — Custom swirling razor-leaf & forest spore tempest wrapping behind and in front of targets

---

## Phase 2 — 14 Big AoE & Soul Break Skills (Existing Custom `pixelfx` → Live 240fps + Impact Sync)

### 2A. Elemental Big AoEs (5)
- [ ] `phoenix-sweep` (layered)
- [ ] `thunder-tempest` (layered)
- [ ] `glacial-hailstorm` (layered)
- [ ] `razor-gale` (layered) + fix `sb_rowan` (*Verdant Volley*) impact sync
- [ ] `titan-avalanche` (layered)

### 2B. Light, Dark & Soul Break AoEs (5)
- [ ] `eclipse-cataclysm` (layered)
- [ ] `seraph-radiance` (layered)
- [ ] `soulblade-judgment` (layered)
- [ ] `holy-revival` (layered)
- [ ] `shield-of-hope` (layered)

### 2C. Nature, Water & Weapon Soul Arts (4)
- [ ] `blossom-canopy` (layered)
- [ ] `moonlit-rain` (layered)
- [ ] `ice-fang-fx` (layered)
- [ ] `sovereign-blade-strike` (layered)

---

## Phase 3 — 34 Single-Target, Weapon & Multi-Part Skills (Existing Custom `pixelfx` → Live 240fps + Impact Sync)

### 3A. Tier-1 Spells & Heals (9)
- [ ] `ember-snap`
- [ ] `spark-jolt`
- [ ] `frost-shard`
- [ ] `gale-slice`
- [ ] `stone-jab`
- [ ] `glimmer-ray`
- [ ] `shadow-needle`
- [ ] `mend-dew`
- [ ] `spring-mist`

### 3B. Tier-2 Spells, Heals & Boss Ultimate (10)
- [ ] `blaze-burst`
- [ ] `volt-surge`
- [ ] `glacier-spike`
- [ ] `tempest-cyclone`
- [ ] `quake-pillar`
- [ ] `radiant-lance`
- [ ] `umbral-rend`
- [ ] `verdant-grace`
- [ ] `tidal-surge`
- [ ] `earthsplitter`

### 3C. Weapon & Physical Skills (8)
- [ ] `blunt-strike`
- [ ] `guard-block`
- [ ] `holy-smite-fx`
- [ ] `knife-slice`
- [ ] `pyre-cleave-fx`
- [ ] `spear-pierce`
- [ ] `staff-hit`
- [ ] `triple-slash-fx`

### 3D. Multi-Part Cast / Charge / Projectiles (7)
- [ ] `comet-shower-cast`
- [ ] `comet-meteor-1`
- [ ] `comet-meteor-2`
- [ ] `windbreaker-charge`
- [ ] `windbreaker-arrow`
- [ ] `windbreaker-arrow-charged`
- [ ] `sovereign-blade-charge`

---

## Phase 4 — 48 On-Hit & On-Heal Impact Bursts (16 Sets of 3 → Live 240fps)

### 4A. Elemental & Weapon Bursts Set 1 (18)
- [x] `hit-fire-1`, `hit-fire-2`, `hit-fire-3`
- [ ] `hit-pyre-1`, `hit-pyre-2`, `hit-pyre-3`
- [ ] `hit-lightning-1`, `hit-lightning-2`, `hit-lightning-3`
- [ ] `hit-frost-1`, `hit-frost-2`, `hit-frost-3`
- [ ] `hit-wind-1`, `hit-wind-2`, `hit-wind-3`
- [ ] `hit-windbreaker-1`, `hit-windbreaker-2`, `hit-windbreaker-3`

### 4B. Elemental & Soul Bursts Set 2 (18)
- [ ] `hit-earth-1`, `hit-earth-2`, `hit-earth-3`
- [ ] `hit-dark-1`, `hit-dark-2`, `hit-dark-3`
- [ ] `hit-light-1`, `hit-light-2`, `hit-light-3`
- [ ] `hit-soulblade-1`, `hit-soulblade-2`, `hit-soulblade-3`
- [ ] `hit-revival-1`, `hit-revival-2`, `hit-revival-3`
- [ ] `hit-hope-1`, `hit-hope-2`, `hit-hope-3`

### 4C. Nature, Water, Comet & Sovereign Bursts (12)
- [ ] `hit-blossom-1`, `hit-blossom-2`, `hit-blossom-3`
- [ ] `hit-moonlit-1`, `hit-moonlit-2`, `hit-moonlit-3`
- [ ] `hit-comet-1`, `hit-comet-2`, `hit-comet-3`
- [ ] `hit-sovereign-1`, `hit-sovereign-2`, `hit-sovereign-3`

---

---

## Phase 5 — 6 Stage Atmosphere FX (Live 240fps `pixelfx`)
- [ ] `stage-brazier-flame` — Live 240fps roaring iron brazier fire + sparks & warm glow
- [ ] `stage-citadel-mist` — Live 240fps rolling ash-stone ground mist
- [ ] `stage-puddle-ripple` — Live 240fps concentric water puddle rings & specular glints
- [ ] `stage-sanctum-embers` — Live 240fps drifting golden-crimson sanctum embers
- [ ] `stage-woodlands-ambient` — Live 240fps sunlit glade pollen motes & soft forest shimmer
- [ ] `stage-woodlands-lantern` — Live 240fps warm flickering woodland lantern flame & firefly glow

---

## Already Live 240fps (Completed Reference)
- [x] `ancient-magic` (layered `back` + `front`) + `hit-ancient-1/2/3` (`src/pixelfx-live.js`)
- [x] `grand-trinity` & `lotus-reckoning` (`src/hd2d-vfx.js`)
