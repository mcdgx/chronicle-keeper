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
- [ ] **Campaign World Atlas (Transparent Hex Nodes):** Replace three fixed static rounds with a pannable world map overlaid with connected **transparent hexagonal nodes** so biomes, roads, rivers, and landmarks remain visible right underneath each tile.
  - **Color-coded hex types:** **Grey** = standard battle nodes, **Blue** = town & camp hubs (rest, party, gear, shops), **Gold** = boss strongholds, **Red** = faction invasions / elite warbands, and **Emerald** = shrines or special events (final palette tunable).
  - **Frontier progression:** Clearing a hex marks it conquered, clears nearby fog, and unlocks adjacent connected hexes so players chart their own campaign route—and the same atlas grid naturally scales into randomized endgame/seasonal atlases later.

### [ ] 8. Random Faction Invasions (Human & Monster)
Inject unpredictable, high-stakes encounters that make the wider world feel alive and reactive across runs.

- **Rival human factions:** Wandering relic hunters, exiled knights, or rogue mercenary squads that fight like coordinated rival parties (healing, buffing, and focusing targets) and drop signature faction gear or emblems.
- **Outsider monster warbands:** Invading packs that don't belong in the current zone (e.g., ash-born raiders crashing a sunlit glade), arriving with a distinct music shift, atmosphere tint, and an elite captain.
- **Encounter style (to tune):** Trigger either as surprise ambushes mid-run or as rare high-risk "Invasion Alert" battles with big rewards (and an option to hold off if the party is wounded).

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

