import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};
const port = Number(process.env.PORT ?? 4173);

const server = createServer(async (request, response) => {
  const reply = (code) => response.writeHead(code).end();
  if (!['GET', 'HEAD'].includes(request.method)) return reply(405);

  let pathname;
  try {
    pathname = decodeURIComponent(request.url.split('?')[0]);
  } catch {
    return reply(400);
  }
  if (!/^\/(?:[\w./-]+)?$/.test(pathname)) return reply(400);
  const file = resolve(root, pathname === '/' ? 'index.html' : pathname.slice(1));
  const type = mime[extname(file)];
  const allowed = ['index.html', 'styles.css'].some((name) => file === resolve(root, name)) ||
    ['src', 'assets'].some((directory) => file.startsWith(resolve(root, directory) + sep));
  if (!allowed || !type) return reply(404);

  try {
    const info = await stat(file);
    if (!info.isFile()) return reply(404);
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') return response.end();
    const stream = createReadStream(file);
    stream.once('error', () => response.destroy());
    response.once('close', () => stream.destroy());
    stream.pipe(response);
  } catch {
    reply(404);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Chronicle Keeper is ready at http://127.0.0.1:' + server.address().port);
});
