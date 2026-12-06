import { createReadStream } from 'node:fs';
import { lstat, mkdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMobEdits, validateGameData } from './src/data.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const rootReal = await realpath(root);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const port = Number(process.env.PORT ?? 4173);

const maxBytes = 512 * 1024;
const studioDir = resolve(rootReal, 'studio');
const assetsDir = resolve(rootReal, 'assets') + sep;
const overrideFile = resolve(studioDir, 'overrides.json');
const mobFile = resolve(rootReal, 'assets/mobs/manifest.json');
const allowedExactFiles = new Set([
  ...['index.html', 'styles.css', 'editor.html', 'editor.css', 'sw.js', 'manifest.webmanifest'].map((name) => resolve(rootReal, name)),
  overrideFile,
]);
const allowedDirs = ['src', 'assets', 'studio/skill-library-fx', 'studio/monster-library', 'studio/monster-library-v2'].map((dir) => resolve(rootReal, dir) + sep);
let saveQueue = Promise.resolve();

function isAllowedRealPath(realTarget) {
  return allowedExactFiles.has(realTarget) || allowedDirs.some((dir) => realTarget.startsWith(dir));
}

async function ensureStudioDir() {
  await mkdir(studioDir, { recursive: true });
  if (await realpath(studioDir) !== studioDir) throw new Error('Studio data must stay inside the project.');
}

async function readIfFile(file) {
  try {
    if (!(await lstat(file)).isFile()) throw new Error('Studio data must be a regular file.');
    return await readFile(file);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function replaceFile(file, contents) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  await writeFile(temporary, contents, { flag: 'wx' });
  try {
    await rename(temporary, file);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function storeEdits(pathname, payload) {
  if (pathname.endsWith('/reset')) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Object.keys(payload).length !== 0) {
      return [400, 'Reset expects an empty JSON object {}.'];
    }
    const existing = await readIfFile(overrideFile);
    if (existing !== null) await unlink(overrideFile);
    return [200];
  }

  let gameData, mobManifest;
  try {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Object.hasOwn(payload, 'gameData') ||
        Object.keys(payload).some((key) => !['gameData', 'mobManifest'].includes(key))) {
      throw new Error('Provide game data and optional monster rig edits.');
    }
    gameData = validateGameData(payload.gameData);
    if (payload.mobManifest !== undefined) {
      const source = JSON.parse(await readFile(mobFile, 'utf8'));
      mobManifest = applyMobEdits(source, payload.mobManifest);
    }
  } catch (error) {
    return [400, error.message];
  }

  await ensureStudioDir();
  const bundle = mobManifest ? { gameData, mobManifest } : { gameData };
  await replaceFile(overrideFile, JSON.stringify(bundle, null, 2) + '\n');
  return [200];
}

async function handleStudio(request, response, pathname) {
  const reply = (status, error) => response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }).end(JSON.stringify(error ? { error } : { ok: true }));
  const host = request.headers.host;
  if (request.socket.remoteAddress !== '127.0.0.1' ||
      !['127.0.0.1:' + server.address().port, 'localhost:' + server.address().port].includes(host) ||
      (request.headers.origin && request.headers.origin !== 'http://' + host)) {
    return reply(403, 'Studio saves are available on this computer only.');
  }
  if (request.method !== 'POST') return reply(405, 'Use POST to change Studio data.');
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return reply(415, 'Send JSON.');
  }
  if (Number(request.headers['content-length']) > maxBytes) {
    request.resume();
    return reply(413, 'Studio edits are limited to 512 KB.');
  }
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > maxBytes) {
        request.resume();
        return reply(413, 'Studio edits are limited to 512 KB.');
      }
      chunks.push(chunk);
    }
  } catch {
    return reply(400, 'Could not read Studio data.');
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return reply(400, 'Invalid JSON.');
  }
  const saved = saveQueue.then(() => storeEdits(pathname, payload));
  saveQueue = saved.catch(() => {});
  try {
    reply(...await saved);
  } catch (error) {
    console.error('Studio write failed:', error.message);
    reply(500, 'Could not write Studio data.');
  }
}

const server = createServer(async (request, response) => {
  const reply = (code) => response.writeHead(code).end();

  let pathname;
  try {
    pathname = decodeURIComponent(request.url.split('?')[0]);
  } catch {
    return reply(400);
  }
  if (!/^\/(?:[\w./-]+)?$/.test(pathname) || pathname.split('/').some((part) => part === '..' || part === '.')) return reply(400);
  if (['/api/studio/save', '/api/studio/reset'].includes(pathname)) return handleStudio(request, response, pathname);
  if (!['GET', 'HEAD'].includes(request.method)) return reply(405);
  const file = resolve(rootReal, pathname === '/' ? 'index.html' : pathname.slice(1));
  const type = mime[extname(file)];
  if (!isAllowedRealPath(file) || !type) return reply(404);

  try {
    const resolved = await realpath(file);
    if (!isAllowedRealPath(resolved)) return reply(404);
    const info = await stat(resolved);
    if (!info.isFile()) return reply(404);
    const isOverride = resolved === overrideFile;
    if (isOverride) {
      response.writeHead(200, {
        'Content-Type': type,
        'Content-Length': info.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (request.method === 'HEAD') return response.end();
    } else {
      const etag = `W/"${info.size}-${Math.trunc(info.mtimeMs)}"`;
      const isMediaAsset = resolved.startsWith(assetsDir) && ['.png', '.jpg', '.jpeg', '.svg', '.mp3'].includes(extname(resolved).toLowerCase());
      const cacheControl = isMediaAsset ? 'public, max-age=300' : 'no-cache';
      const ifNoneMatch = request.headers['if-none-match'];
      if (ifNoneMatch && ifNoneMatch.split(',').map((s) => s.trim()).some((tag) => tag === etag || tag === '*')) {
        response.writeHead(304, {
          'ETag': etag,
          'Cache-Control': cacheControl,
          'X-Content-Type-Options': 'nosniff',
        });
        return response.end();
      }
      response.writeHead(200, {
        'Content-Type': type,
        'Content-Length': info.size,
        'ETag': etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      });
      if (request.method === 'HEAD') return response.end();
    }
    const stream = createReadStream(resolved);
    stream.once('error', () => response.destroy());
    response.once('close', () => stream.destroy());
    stream.pipe(response);
  } catch (error) {
    reply(file === overrideFile && error.code === 'ENOENT' ? 204 : 404);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Chronicle Keeper is ready at http://127.0.0.1:' + server.address().port);
});
