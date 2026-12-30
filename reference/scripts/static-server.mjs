#!/usr/bin/env node
// Zero-dependency static server for the built reference (dist/).
// Usage: node scripts/static-server.mjs [port] [dir]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const port = Number(process.argv[2] ?? 4173);
const root = path.resolve(process.argv[3] ?? './dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function send(response, status, body, type = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`);
    let relative = decodeURIComponent(url.pathname);
    if (relative === '/') relative = '/index.html';
    let file = path.resolve(root, `.${relative}`);
    if (file !== root && !file.startsWith(`${root}${path.sep}`)) {
      send(response, 403, 'Forbidden');
      return;
    }
    let stat;
    try {
      stat = await fs.stat(file);
    } catch {
      if (!path.extname(relative)) {
        file = path.join(root, 'index.html');
        stat = await fs.stat(file);
      } else {
        send(response, 404, 'Not found');
        return;
      }
    }
    if (stat.isDirectory()) {
      file = path.join(file, 'index.html');
      stat = await fs.stat(file);
    }
    const extension = path.extname(file).toLowerCase();
    const type = MIME[extension] ?? 'application/octet-stream';
    const content = await fs.readFile(file);
    response.writeHead(200, {
      'Content-Type': type,
      'Content-Length': content.byteLength,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(content);
  } catch (error) {
    console.error(error);
    if (!response.headersSent) send(response, 500, 'Internal server error');
    else response.end();
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`MARGIN 03 static server: http://127.0.0.1:${port}`);
  console.log(`Serving ${root}`);
});
