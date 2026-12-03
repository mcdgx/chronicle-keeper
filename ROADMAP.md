# Chronicle Keeper — Roadmap

Living roadmap for upcoming gameplay, combat, and feel upgrades.

---

## Confirmed Combat Pillars (Advanced ATB / RTB)

### [ ] 1. Reactive Guard & Parry
Turn enemy attacks from passive waiting into a crisp, skill-based timing loop.

- **Telegraph:** About **0.35–0.45s** before an enemy attack lands, the targeted hero flashes red alongside a sharp audio cue.
- **Parry window:** Pressing the shared **Guard / Parry** button or hotkey opens a **0.2s** guard window in **real time** (always 0.2s regardless of battle speed).
- **One-button party flow:** Automatically guards whichever hero is flashing red—and covers the whole squad on team-wide hits—without canceling a hero's active turn or charging spell.
- **Anti-mash balance:** Short recovery pause (~0.7s) after a missed press so timing stays deliberate rather than button-mashed.
- **Parry payoff:**
  - Negates incoming hit damage (with optional forgiving "early guard" window for partial block).
  - Punchy feel: brief impact freeze, bright spark burst, and metallic clang sound.
  - Reward: bonus Soul gauge, heavy Stagger chip, and/or automatic counter-strike (to tune during playtest).
- **Future parry depth:** Multi-hit boss combos (2–3 timed flashes in a row) and unparryable heavy attacks (distinct warning color) that must be interrupted or shielded.

### [ ] 2. Stagger / Break Bar & Cast Interrupts
Give parries and elemental strategy a shared, high-stakes payoff.

- Elites and bosses carry a poise/stagger bar below their health.
- Landing **Parries** and hitting **Elemental Weaknesses** chips down the bar.
- Breaking it **stuns** the enemy, **cancels** charging ultimates (e.g., *Inferno Breath*, *Verdant Cataclysm*), and opens a short **Exposed** burst window with bonus damage taken.

### [x] 3. Area Spell & Soul Break ATB Freeze + Background Dim
Let big spells breathe like classic RPG set-pieces without punishing the player.

- [x] While an **area-of-effect spell** or **Soul Break** executes (including the Soul Break cut-in through full animation completion), **all ATB bars and cast timers freeze** until the spell finishes.
- [x] The **stage background smoothly dims** while active so the spell VFX, floor glow, and bloom stand out cleanly, then eases back to full brightness afterward.

### [ ] 4. Battle Speed Bar Setting (+ Tactical Slow-Mo)
- [ ] Smooth **Battle Speed slider / bar** in settings so players can dial in their preferred pace (keeping reactive parry windows in real time). *(Fixed speed toggle buttons exist today; smooth bar + real-time parry decoupling still to come.)*
- [ ] Optional **Tactical Slow-Mo** while browsing skills/items so intense boss phases stay readable without a hard pause.

---

## Polish, Presentation & World Pillars

### [ ] 5. Orchestral Music & Weighty Sound Design
Replace the placeholder retro bleeps and single looping melody with rich, responsive audio that sells every moment.

- **Dynamic soundtrack:** Full orchestral battle, boss, and victory themes that transition smoothly with combat intensity.
- **Tactile SFX:** Weighty steel clashes, elemental spell booms, guard-shatter crunches, parry clangs, and crisp menu tap sounds.
- **Voice / combat cues (optional):** Short battle callouts or audio stings for Soul Breaks, Stagger breaks, and critical hits.

### [ ] 6. Dynamic Battle Camera & Scene Transitions
Give combat cinematic weight beyond subtle ambient sway.

- **Action framing:** Camera smoothly leans or zooms toward a hero charging a Soul Break, focuses on a boss during a Stagger break, and snaps back cleanly after impact.
- **Smooth transitions:** Polished battle entry, round-to-round handoffs, and victory camera sweeps.

### [ ] 7. Expressive Hero Poses & Hexagonal World Atlas *(Partially Done)*
Bring heroes to life between actions and connect fights through an explorable campaign map inspired by *Path of Exile 2*'s Atlas of Worlds.

- [x] **Hero life & reactions:** Distinct low-HP/wounded stances (`kneel` below 30% HP), guard/brace poses, hit flinches, and victory flourishes.
- [x] **Campaign World Atlas (Fixed Hex Regions & Areas):** Hand-crafted Region → Area → Connected Hex Node maps (`Sunlit Glade` & `Citadel of Ash`) with transparent hex overlays over painted terrain, fog-of-war frontier unlocking, and instant free travel across cleared nodes and Camp Waystones.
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

- **Rival human factions:** Wandering relic hunters, exiled knights, or rogue mercenary squads that fight like coordinated rival parties (healing, buffing, and focusing targets) and drop signature faction gear or emblems.
- **Outsider monster warbands:** Invading packs that don't belong in the current zone (e.g., ash-born raiders crashing a sunlit glade), arriving with a distinct music shift, atmosphere tint, and an elite captain.
- **Encounter style (to tune):** Trigger either as surprise ambushes mid-run or as rare high-risk "Invasion Alert" battles with big rewards (and an option to hold off if the party is wounded).

---

## Confirmed Menu, Loadout & Progression Rules

### [ ] 9. Camp Menu & Loadout System
Unified landscape menu built around Chronicle Keeper's obsidian-and-brass visual craft.

- **Menu Tabs:** **Party**, **Equipment**, **Gems**, **Arts**, **Items**, **Quest**, **Wardrobe**, **Forge** *(Enhance, Augment & Gem Crafting)*, **Chronicle** *(Bestiary & Drop Sources)*, **Atlas**, and **Settings** *(audio, battle speed, controls — no manual Save/Load)*.
- **Gem System (Magic & Stat Gems):**
  - Magic is unlocked by equipping singular **Magic Gems**; **Stat Gems** (and utility gems) fill flexible slots for build tuning.
  - Every hero starts with **1 Gem Slot**; additional slots come from accessories, equipment, or rare weapon augments.
  - **Slot Caps:** Maximum **4 total Gem Slots** per hero, and at most **3 Magic Gems** equipped per hero.
  - **Sources:** Dropped by monsters or crafted from materials.
  - **Upgrade vs. Enhance (Two Separate Tracks):** **Upgrade (Lv 1 → Lv 5)** requires distinct materials per level to evolve a gem's tier/effect; **Enhance** separately boosts raw gem power and stats.
- **Weapon Rarity, Mastery & Arts:**
  - **Rarity Tiers:** **Rare**, **Epic**, and **Legendary** (most weapons carrying Arts are Rare or above; rarer weapons require more Mastery).
  - **Mastery Formula:** Earned separately from normal EXP.
  - **Use Immediately, Keep Permanently:** Heroes can cast a weapon's Art immediately while equipped; hitting 100% Mastery permanently unlocks that Art **for that hero** so it carries over to other weapons.
  - **Weapon-Type Rule:** Weapon Arts stay locked to their weapon type (e.g., Sword Arts stay Sword-only) unless explicitly marked as a **General Art**.
- **Gear Mastery Perks & Utility Pool (Why Old Gear Stays Worth Equipping):**
  - Gear leans heavily toward **passive perks and utility skills** rather than just bigger attack buttons—so weaker, older weapons remain worth equipping for a few fights to permanently bank their bonuses and stack build-defining combos later.
  - **Stat & Resource Boosts:** Always-on upgrades such as higher max mana, faster per-turn mana recovery, or half-cost spells.
  - **Rule-Changing Modifiers:** Perks that transform existing moves instead of adding another attack button—such as double-casting a spell in one turn, turning a single-target spell into an area attack, or piercing enemy magic shields.
  - **Auto-Triggers (Reactions):** Automatic effects that fire on specific triggers—such as starting battle with a barrier, auto-healing at low HP, or surviving a fatal blow with 1 HP left.
  - **Immunities & Resistances:** Blocking disruptive debuffs (silence, poison, stun) or cutting incoming elemental damage (fire, ice, etc.).
  - **Buffs, Debuffs & Healing:** Support tools like hasting allies, breaking a boss's defense, cleansing curses, or reviving a fallen teammate.
  - **Grinding & Exploration Perks:** Out-of-combat bonuses like extra XP or gold, higher rare drop rates, or faster Mastery gain on future gear.
- **Weapon Enhancement & Augmentation:**
  - **Enhance:** Raises core weapon power up to Max Enhance.
  - **Augment:** Rare random rolls (cubing-style) for bonus stats and chase lines like extra Gem Slots, with **Keep Old vs. Take New** choice so a roll never ruins an existing weapon.
- **Wardrobe (Cosmetic Glamour):**
  - Restyle a hero's look using unlocked gear appearances (**weapons can only take the look of the same weapon type**).
  - **Unlock Condition:** Reaching **Max Enhance** on a piece of gear unlocks its Wardrobe appearance permanently.
- **Loadout Presets *(Roadmap)*:** Save and one-click swap full party/hero setups (Equipment + Gems + Arts + Wardrobe).

---

## Under Consideration (Ideas & Balance Notes)

### [ ] Timed Strikes (Rebalanced Concept)
- *Balance concern:* Flat +25% damage makes timed strikes overpowered, while nerfing normal damage punishes relaxed or Auto-Battle play.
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

