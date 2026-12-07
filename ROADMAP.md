# Chronicle Keeper — Roadmap

Living roadmap for gameplay, combat, progression, and world upgrades.

---

## Confirmed Combat Pillars (Advanced ATB / RTB)

### [x] 1. Reactive Guard & Parry
Turn enemy attacks from passive waiting into a crisp, skill-based timing loop.

- [x] **Core Guard Parry Loop (Live):** `0.5s` incoming-attack lead with `0.20s` red hero flash, `0.20s` real-time parry window via `Q/W/E/R` or clicking hero cards, miss recovery lock until next action, `0 DMG` negate, `guard-block` spark + hit-stop, and `+1 Arts` (`+20` Soul) reward.

### [x] 2. Boss & Elite Poise / Break Bar & Cast Interrupts
Give parries, elemental strategy, and heavy skills a shared, high-stakes payoff without slowing down normal fights.

- [x] **Bosses & Elites Only (No Normal-Mob Clutter):** Normal enemies stay fast and snappy with no break bar; only Elites and Bosses carry a clean Guard/Poise bar below their health (no rigid Octopath shield-count numbers).
- [x] **Three Natural Poise Breakers:** Perfect **Parries** (biggest chunk), **Elemental Weaknesses**, and **Heavy / Multi-Hit Soul Arts** crack down the Poise bar naturally during real-time combat.
- [x] **Shattered / Exposed Payoff:** Breaking Poise triggers a brief shatter hit-stop, **cancels** charging ultimates (e.g., *Inferno Breath*, *Verdant Cataclysm*), stuns the enemy for ~4–5s, and opens an **Exposed** burst window (+35–50% damage taken) for Soul Break combos.

### [x] 3. Area Spell & Soul Break ATB Freeze + Background Dim
Let big spells breathe like classic RPG set-pieces without punishing the player.

- [x] While an **area-of-effect spell** or **Soul Break** executes (including the Soul Break cut-in through full animation completion), **all ATB bars and cast timers freeze** until the spell finishes.
- [x] The **stage background smoothly dims** while active so the spell VFX, floor glow, and bloom stand out cleanly, then eases back to full brightness afterward.

### [x] 4. Battle Speed Bar Setting (+ Tactical Slow-Mo)
- [x] **Smooth Battle Speed Slider (`0.5×` to `1.5×`, `1.0×` default):** Smooth **Battle Speed slider / bar** in settings from `0.5×` to `1.5×` centered at `1.0×` so players can dial in their preferred pace while keeping reactive parry windows in real time (`0.20s` real-time parry lock).
- [x] **Tactical Slow-Mo Setting:** Optional `0.25×` **Tactical Slow-Mo** toggle synced between the Pause Menu and Camp Settings while browsing skills/items so intense boss phases stay readable without a hard pause.

---

## Polish, Presentation & World Pillars

### [ ] 5. Orchestral Music & Weighty Sound Design
Replace first-pass tracks and audio cues with true orchestral music and weighty, responsive sound design that sells every moment.

- [ ] **Orchestral Soundtrack:** Rich orchestral looping tracks (`overworld`, `battle_normal`, `battle_boss`, `victory`) with seamless loop points, smooth crossfades, and pause ducking. *(First-pass MP3 tracks exist today, not yet at final orchestral quality.)*
- [ ] **Weighty SFX & Combat Cues:** Punchy, layered combat sound cues covering steel slashes, heavy cleaves, crits, escalating parry clangs, elemental bursts, heals, buffs, Soul Breaks, loot drops, transitions, and tactile menu clicks (plus optional hero callouts). *(First-pass SFX set exists today, still needs full weighty upgrade.)*

### [ ] 6. Dynamic Battle Camera & Scene Transitions *(Partially Done)*
Give combat cinematic weight beyond subtle ambient sway.

- [ ] **Action framing:** Pixel-native battle plane pan paired with smooth high-res HD-2D backdrop parallax zoom, cinema letterbox bars, and focal vignette lighting when heroes charge Soul Breaks, bosses telegraph/KO, or a boss Stagger Break fires.
- [x] **Smooth transitions:** Polished battle entry dark-veil lift with subtle horizon glow and hero step-in, crisp angled-veil round-to-round handoffs with enemy stride-in, and warm golden victory light lift (with full reduced-motion support).

### [ ] 7. Expressive Hero Poses & Hexagonal World Atlas *(Partially Done)*
Bring heroes to life between actions and connect fights through an explorable campaign map inspired by *Path of Exile 2*'s Atlas of Worlds.

- [x] **Hero life & reactions:** Distinct low-HP/wounded stances (`kneel` below 30% HP), guard/brace poses, hit flinches, and victory flourishes.
- [x] **Hero Animated Arm Parity (Full 8-Hero Roster):** Matched animated arm skin tones, sleeves, gauntlets, and wrist cuffs directly to each hero's painted standing arms across all 8 heroes (**Alden**, **Sera**, **Kael**, **Lyra**, **Ronin**, **Rowan**, **Vex**, and **Lucian**), enforced by strict automated arm-parity checks.
- [x] **Campaign World Atlas (Fixed Hex Regions & Areas):** Painted pixel-art world atlas maps (`Sunlit Glade` & `Citadel of Ash`, 17 connected hex nodes) with circular waystones, drifting fog of war, and instant free travel across cleared nodes and Camp Waystones.
- [x] **Core Overworld Node Types:** Skirmish (one-time story clear), Hunting Grounds (repeatable grind for Gold & Bounty Seals), Bounty / Champion (Elite — free first clear, repeat with Bounty Seals for Boss Crests), Stronghold (Boss — free first clear, repeat with Boss Crests), Town (fixed safe hub), Camp Waystones (mid-area rest & fast-travel), Shrines (one-time off-path rewards), and Story/Quest nodes.
- [x] **Expedition Streak & Persistent Vitals:** Persistent party HP/MP across overworld fights without mobile-style energy bars; consecutive wins away from Town build an Expedition Streak loot bonus, while returning to Town heals fully and resets the streak without resetting cleared story nodes.
- [x] **Roaming Faction Invasions (Basic Atlas Alerts):** Periodic red Invasion alerts spawning on cleared nodes for bonus loot and Bounty Seals.

#### Upcoming Overworld & Town Expansions
- [ ] **Town Services & Interiors:** Interactive Weapon Shop, Item Shop, Forge, and Quest Board inside fixed Town hubs.
- [ ] **Wandering Traders & Mystery Events:** Temporary risk/reward caravan bargains and rare map encounters.
- [ ] **Sealed Gates & One-Way Shortcuts:** Locked bridges and sealed doors opened from the far side or with quest keys.
- [ ] **Weekly Boss Bonus Chests:** Extra weekly reward chest on top of unlimited Boss Crest runs.
- [ ] **Locked-In Dungeon / Gauntlet Areas:** High-stakes special zones where returning to Town ends and resets the dungeon run.

### [ ] 8. Random Faction Invasions (Human & Monster)
Inject unpredictable, high-stakes encounters that make the wider world feel alive and reactive across runs.

- [ ] **Rival human factions:** Wandering relic hunters, exiled knights, or rogue mercenary squads that fight like coordinated rival parties (healing, buffing, and focusing targets) and drop signature faction gear or emblems.
- [ ] **Outsider monster warbands:** Invading packs that don't belong in the current zone (e.g., ash-born raiders crashing a sunlit glade), arriving with a distinct music shift, atmosphere tint, and an elite captain.
- [ ] **Encounter style (to tune):** Trigger either as surprise ambushes mid-run or as rare high-risk "Invasion Alert" battles with big rewards (and an option to hold off if the party is wounded).

### [ ] 8b. Octopath HD-2D Visual Craft *(Partially Done)*
Deepen the 2.5D diorama lighting, grounding, and hybrid atmospheric polish across every battle stage.

- [x] **Dynamic Cast Character Shadows:** Grounded foot-contact occlusion plus live 240fps projected sprite-silhouette shadows that lean, stretch, and tint away from active stage and spell lights on all heroes and monsters.
- [x] **Directional Rim Lighting on Characters:** Crisp 1–2px light-facing outer-silhouette pixel rim highlights driven by net stage key/brazier lights and active elemental spell/impact bursts without washing out dark armor or faces.
- [ ] **Mirrored Reflections on Water & Wet Floors**
- [ ] **Hybrid Pixel + Smooth-Particle VFX Rollout**
- [ ] **Diorama Foreground Depth Framing**

---

## Confirmed Menu, Loadout & Progression Rules

### [ ] 9. Camp Menu & Loadout System *(Partially Done)*
Unified landscape menu built around Chronicle Keeper's obsidian-and-brass visual craft.

- [x] **Progression, Weapon Mastery & Battle Victory Ledger (Live):** Persistent hero EXP & leveling, Weapon Mastery XP & ranks, Gold & material/item drops (`5` consumables + `3` crafting materials), enemy loot fountains & tiered chests, and an animated Battle Victory Window.
- [x] **Camp Menu Tabs:** **Party**, **Equipment**, **Gems**, **Arts**, **Items**, **Quest**, **Wardrobe**, **Forge** *(Enhance, Augment & Gem Crafting)*, **Chronicle** *(Bestiary & Drop Sources)*, **Atlas**, and **Settings** *(audio, battle speed, controls — no manual Save/Load)*.
- [x] **Gem System (Magic & Stat Gems — Suikoden 2 Rune Progression):**
  - **4 Skills per Magic Gem (Mixed Tactical Roles):** Each elemental **Magic Gem** holds a curated 4-skill kit (mixing single-target, buffs, debuffs/utility, area sweeps, and heavy finishers—never 4 generic damage clones); **Stat Gems** fill flexible slots for build tuning.
  - **T1 Buyable → T2/T3 Separate Crafted or Rare Gems (Materials Only):** **T1 Gems** can be bought in shops; **T2 Gems** (and rare endgame T3 / True Gems) are separate gems earned only via Forge crafting (**materials only—never consuming your T1 gem**), boss drops, or rare one-time buys/rewards, so older T1 gems stay usable or can be handed down to other heroes.
  - Every hero starts with **1 Gem Slot**; additional slots come from accessories, equipment, or rare weapon augments.
  - **Slot Caps:** Maximum **4 total Gem Slots** per hero, and at most **3 Magic Gems** equipped per hero.
  - **Upgrade vs. Enhance (Two Separate Tracks):** **Upgrade (Lv 1 → Lv 4)** unlocks each gem's 4 skills step-by-step while keeping all earlier skills, and **Lv 5** adds a mastery bonus (extra power or lower MP cost); **Enhance** separately boosts raw gem power and stats.
- [x] **Weapon Rarity, Mastery & Arts:**
  - **Rarity Tiers:** **Rare**, **Epic**, and **Legendary** (most weapons carrying Arts are Rare or above; rarer weapons require more Mastery).
  - **Use Immediately, Keep Permanently:** Heroes can cast a weapon's Art immediately while equipped; hitting 100% Mastery permanently unlocks that Art **for that hero** so it carries over to other weapons (Weapon Arts stay locked to their weapon type unless marked **General Art**).
  - **Gear Mastery Perks & Utility Pool:** Stat/resource boosts, rule-changing modifiers, auto-triggers, immunities/resistances, buffs/debuffs/healing, and grinding/exploration perks so older gear stays worth mastering.
- [x] **Weapon Enhancement & Augmentation:** **Enhance** raises core weapon power up to Max Enhance; **Augment** rolls rare bonus stats and chase lines like extra Gem Slots with **Keep Old vs. Take New** choice.
- [x] **Wardrobe (Cosmetic Glamour):** Restyle a hero's look using unlocked gear appearances (**weapons can only take the look of the same weapon type**), permanently unlocked at **Max Enhance**.
- [ ] **Loadout Presets:** Save and one-click swap full party/hero setups (Equipment + Gems + Arts + Wardrobe).

### [ ] 10. Campaign-to-Endgame Progression & Trade Economy Blueprint
Staggered progression curve that keeps the campaign approachable while opening deep crafting, boss chasing, and trade in Endgame.

- [ ] **Staggered Crafting & Upgrade Cadence:**
  - *Early Campaign:* Weapon Mastery + basic Gem slotting (1–2 slots). No crafting overwhelm.
  - *Mid Campaign:* Weapon Enhancement + Gem Upgrades (`Lv 1 → 3`) using affordable campaign materials (unlocks first Wardrobe skins at Max Enhance).
  - *Endgame Doorway:* 1 free tutorial Augment roll late in campaign, then full Weapon Augmenting, Gem Upgrades (`Lv 4 → 5`), and Gem Enhancement open in Endgame.
- [ ] **Staggered Weapon Rarity Cadence:** Starter/Rare in Early Campaign, Rare/Epic in Mid Campaign, first Legendary taste in Campaign Finale, and salvage/god-roll Epics + chase Legendaries in Endgame.
- [ ] **Endgame Unlocks & Distinct Endgame Loot:** Shifting Endgame Hex Atlas, tradeable Pinnacle Boss Keys, Endgame-only Augment lines (`+1 Gem Slot`, Soul charge, Stagger bonuses), rare influenced crafting bases, and high-stakes Endgame Faction Invasions.
- [ ] **Combat & Economy Balance Guardrails:** Equipped Mastery Perk slot cap per hero, ~25–40% top-gear diminishing returns ceiling, permanent material/key sinks, and untradeable prestige trophies.

### [ ] 11. Season 1 Content Scope, Updates & Endgame Blueprint *(Draft — Not Final)*
Rough *Octopath Traveler 0*-scale Season 1 target (~50–60h main campaign, 100+h with mastery, endgame, and seasonal chase). Numbers below are working targets to tune as we build.

#### Draft Season 1 Content Targets
| Category | Built Today | Season 1 Target *(Draft)* |
| --- | --- | --- |
| **Campaign Regions** | **5 battle zones** *(Sunlit Glade, Citadel of Ash, Mire of Whispers, Glimmerdeep Caverns, Rift Invasion)* · **2 Atlas areas** *(17 hex nodes)* | **8 regions** (~110–130 hex tiles; 12–16 hexes & ~6–8h each) |
| **Playable Heroes** | **8** *(Alden, Sera, Kael, Lyra, Ronin, Rowan, Vex, Lucian)* | **10–12 heroes** (5 active in battle + benched expedition roster) |
| **Bosses** | **4 Regional Bosses** *(Moss Golem, Ignis Rex, Rotting Knight, Amethyst Warden)* | **8 Regional Bosses** + **12–16 Mini-Bosses** + **4 Pinnacle Bosses** + **1 Season Uber Boss** |
| **Standard Enemies** | **40 regular/elite mobs** *(44 total enemy templates in `src/data.js`, including 6 Rift Invasion mobs; 845 staged in Studio Monster Library V2)* | **60–75 unique enemies** (~7–9 per region + rival faction squads) |
| **Equipment & Skills** | **14 weapons, 8 outfits, 6 headgear, 9 capes, 8 gloves, 8 shoes, 8 hairstyles** · **81 abilities / Soul Arts** | **90–120 pieces** (60–80 Mastery weapons + 30–40 armor & accessories) |
| **Gems & Items** | **8 items** *(5 consumables + 3 crafting materials)* · **5 craftable / 5 starter Gems** *(Lv 1–5)* | **35–45 Magic & Stat Gems** (Lv 1–5) + **25–30 consumables & feast dishes** |
| **Quests** | **3 Camp Quest entries** + **Story/Quest Atlas node** | **40–50 quests** (8 main region arcs, 25–30 side/bounty/hero quests, 8 camp upgrades) |

#### Region Structure, Cadence & Endgame Loop
- [ ] **12–16 hex tiles per region** with a real milestone every **45–60 minutes** (new hex cleared, 100% weapon Mastery, Gem tier-up, hero recruitment, or mini-boss clear).
- [ ] **Content Update Cadence:** Early Access Acts 1–2 (3–4 regions) first, then 3 seasons/year (every 16 weeks) with mid-season pulses and curated permanent league mechanics.
- [ ] **The Shattered Atlas (Tiers 1–15), Pinnacle Boss Ladder & Chronicle Trials:** Deepening Beacon tiles, 4 Citadel Keys → 4 Pinnacle Bosses → **Season Uber Boss**, 10-floor rotating gauntlet, Eternal + Seasonal Realms, and Veteran ~12h Fast-Track.

#### Candidate High-Impact Additions *(Draft)*
- [ ] **Home Camp Restoration:** Upgrade the main Camp hex as you rescue smiths, gemcutters, cooks, and scholars across all 8 regions (forge bonuses, discounts, boss trophy hall).
- [ ] **Bench Hero Expeditions:** Send benched heroes on timed runs in cleared regions to gather forge ores, slowly earn weapon Mastery, or scout incoming invasions.
- [ ] **Campfire Feasts:** Cook everyday monster drops into 3-battle meals (Mastery boost, elemental shields, wider parry forgiveness) so low-level drops stay useful all game.
- [ ] **Build Set Synergies:** Bonus effects for slotting 2+ Gems of the same element or stacking 3 passive perks from a weapon family.
- [ ] **Challenge Modes & Shareable Squads:** One-click build sharing plus optional challenge runs (Hardcore, No-Shop, Zero-Hit Parry badges).

---

## Under Consideration (Ideas & Balance Notes)

### [ ] Timed Strikes (Rebalanced Concept)
- *Better fit:* Keep normal hits at 100% power, and reward a timed tap with **extra Stagger chip + bonus Soul gauge** (instead of huge raw damage), or limit it to basic attacks & Soul finishers.

### [ ] Elemental Reactions
- Pairing spells across your party triggers short status combos—for example, **Frost + Lightning = Shatter** (bonus Stagger burst) or **Burn + Wind = Wildfire** (spreads damage across enemies).

### [ ] Enemy Intent & Aggro / Taunt
- Show a subtle marker of who an enemy is targeting *before* the red parry flash, and let Front-row tanks draw heat away from fragile Back-row healers and mages.

### [ ] Party Momentum Rank (`C → B → A → S`)
- Chaining clean parries, weakness hits, and Stagger breaks builds a squad momentum meter that boosts Soul gain and end-of-fight rewards—and drops a tier if you take an unguarded hit.

### [ ] Real-Time Chain Combos
- Firing two or more heroes' skills within ~1.5s of each other builds a live **Chain Multiplier** (`2x`, `3x`, `4x`), rewarding players for syncing turns instead of spending every bar the instant it fills.

### [ ] Dynamic Cover & Row Swap
- Let a Front-row hero step in to block a lethal hit aimed at a wounded Back-row teammate, or swap rows mid-fight to manage melee vs. magic pressure.

---

## Beyond Roadmap (Long-Term Vision — Post-Completion)

Long-horizon vision to explore only after the core game, combat pillars, and zones are complete.

### [ ] On-Chain Online Seasonal Leagues (*Path of Exile*-Style)
- **Full seasonal progression:** Players start fresh each league and push all the way to the endgame boss/tier.
- **Randomized stages & runs:** Procedural or shuffled stage layouts, enemy packs, and modifiers so every league and run feels distinct.
- **League-exclusive unique items:** Every season introduces its own signature unique gear and chase drops tied to that league's theme.
- **Legacy & cosmetic carryover:** When a league wraps up, select earned unique items roll over as permanent **legacy keepsakes or cosmetics**—preserving fresh seasonal balance while rewarding veterans with lasting proof of what they conquered.
