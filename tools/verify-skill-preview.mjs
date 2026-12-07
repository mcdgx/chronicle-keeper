#!/usr/bin/env node
/**
 * Anti-fake verifier for Chronicle Keeper real-game skill previews.
 * Validates provenance, real-game asset/engine bundling, T3 html_render CSS hygiene,
 * and live headless Chromium rendering + animation via hardware ANGLE/D3D11.
 *
 * Usage:
 *   node tools/verify-skill-preview.mjs <path-to-preview.html>
 */
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fileArg = process.argv[2];
if (!fileArg) {
  console.error('Usage: node tools/verify-skill-preview.mjs <path.html>');
  process.exit(1);
}

const absPath = resolve(process.cwd(), fileArg);
if (!existsSync(absPath)) {
  console.error(`FAIL: File not found: ${absPath}`);
  process.exit(1);
}

const html = readFileSync(absPath, 'utf8');
const failures = [];

// 1. Doctype-first (required by T3 html_preview / html_render) + Provenance marker
if (!/^\s*<!doctype html>/i.test(html)) {
  failures.push('Preview HTML must start with <!doctype html> on line 1 for T3 html_render');
}
if (!/^<!--\s*CK-REAL-GAME-PREVIEW v1\s*\|\s*builder=tools\/build-skill-preview\.mjs\s*\|/m.test(html)) {
  failures.push('Missing CK-REAL-GAME-PREVIEW v1 provenance header from tools/build-skill-preview.mjs');
}

// 2. Real-game code & asset checks
const requiredMarkers = [
  ['LIVE_PIXELFX_META', 'Real pixelfx-live runtime'],
  ['renderHeroPixelFx', 'Chronicle-48 hero rig renderer'],
  ['renderMobPixelFx', 'Rigged mob renderer'],
  ['Hd2dStage', 'HD-2D 3D stage renderer'],
  ['class Renderer', 'Real game Renderer'],
  ['class Battle', 'Real game Battle engine'],
  ['"heroRig":', 'Embedded heroRig assets'],
  ['"mobs":', 'Embedded mob rig assets'],
  ['"stages":', 'Embedded stage assets'],
];
for (const [marker, label] of requiredMarkers) {
  if (!html.includes(marker)) {
    failures.push(`Missing ${label} (${marker})`);
  }
}

// 3. Legacy / fake anti-patterns
if (/assets\/hero_[a-z]+\.png/i.test(html)) {
  failures.push('Contains legacy static assets/hero_*.png reference');
}

// 4. T3 html_render layout hygiene: no vh or height:100% on html/body
const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
const htmlBodyRules = [...styleBlocks.matchAll(/(?:^|[}\s])(?:html|body|\bhtml\s*,\s*body)\s*\{([^}]*)\}/gi)];
for (const m of htmlBodyRules) {
  const body = m[1];
  if (/\d+(?:d|s|l)?vh\b/i.test(body)) {
    failures.push('html/body CSS rule uses vh unit (forbidden by T3 html_render)');
  }
  if (/height\s*:\s*100%/i.test(body)) {
    failures.push('html/body CSS rule uses height:100% (forbidden by T3 html_render)');
  }
}

if (failures.length) {
  console.error('FAIL (static checks):');
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}

// 5. Live Chromium Playwright verification (hardware ANGLE/D3D11)
const fileUrl = pathToFileURL(absPath).href;
const pyScript = `
import json, sys, time
from playwright.sync_api import sync_playwright

url = sys.argv[1]
errors = []

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        args=['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist']
    )
    page = browser.new_page(viewport={'width': 728, 'height': 520})
    page.on('pageerror', lambda err: errors.append(f'pageerror: {err}'))
    page.on('console', lambda msg: errors.append(f'console.{msg.type}: {msg.text}') if msg.type == 'error' else None)

    page.goto(url, wait_until='load', timeout=20000)
    page.wait_for_function('() => Boolean(window.__CK_PREVIEW__)', timeout=15000)
    time.sleep(0.35)

    # Check non-flat pixels on stage canvases
    stats = page.evaluate("""() => {
      const bg = document.getElementById('hd2d-bg');
      const heroes = document.getElementById('heroes');
      const arena = document.getElementById('arena');
      function sampleNonZero(c) {
        if (!c) return 0;
        const ctx = c.getContext('2d');
        if (!ctx) return -1; // WebGL canvas
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let nz = 0;
        for (let i = 3; i < d.length; i += 64) if (d[i] > 0) nz++;
        return nz;
      }
      return {
        bgNz: sampleNonZero(bg),
        heroesNz: sampleNonZero(heroes),
        arenaNz: sampleNonZero(arena),
        state: window.__CK_PREVIEW__.getState(),
      };
    }""")

    # Capture two frames of the stage during active skill playback and confirm pixel change
    stage = page.locator('#ck-stage')
    page.evaluate('() => window.__CK_PREVIEW__.playSkill(window.__CK_PREVIEW__.getState().skill.id)')
    time.sleep(0.18)
    shot1 = stage.screenshot()
    time.sleep(0.28)
    shot2 = stage.screenshot()

    browser.close()

out = {
    'errors': errors,
    'stats': stats,
    'animated': shot1 != shot2,
    'shotBytes': len(shot1),
}
print(json.dumps(out))
`;

const res = spawnSync('python', ['-c', pyScript, fileUrl], {
  encoding: 'utf8',
  timeout: 45000,
});

if (res.status !== 0) {
  console.error('FAIL (Playwright execution error):', res.stderr || res.stdout);
  process.exit(1);
}

let result;
try {
  result = JSON.parse(res.stdout.trim());
} catch (err) {
  console.error('FAIL (invalid Playwright output):', res.stdout, res.stderr);
  process.exit(1);
}

if (result.errors.length > 0) {
  console.error('FAIL (browser console/page errors):');
  for (const e of result.errors) console.error('  - ' + e);
  process.exit(1);
}
if (result.stats.heroesNz <= 0) {
  console.error('FAIL: #heroes canvas rendered 0 non-transparent pixels');
  process.exit(1);
}
if (result.stats.arenaNz <= 0) {
  console.error('FAIL: #arena canvas rendered 0 non-transparent pixels (mobs missing)');
  process.exit(1);
}
if (!result.animated) {
  console.error('FAIL: Stage pixels did not animate between frames during skill playback');
  process.exit(1);
}

console.log(`PASS: ${fileArg} verified (0 errors, heroesNz=${result.stats.heroesNz}, arenaNz=${result.stats.arenaNz}, animated=${result.animated}, stageBytes=${result.shotBytes})`);
