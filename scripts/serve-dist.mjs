import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const BASE_PATH = '/js-tutorial';
const PORT = Number(process.env.PORT || 4321);
const HOST = process.env.HOST || '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
};

async function resolveFile(urlPath) {
  let rel = urlPath;
  if (rel === BASE_PATH || rel === `${BASE_PATH}/`) {
    rel = '/index.html';
  } else if (rel.startsWith(`${BASE_PATH}/`)) {
    rel = rel.slice(BASE_PATH.length);
  } else {
    return null;
  }

  const decoded = decodeURIComponent(rel);
  const candidate = path.resolve(DIST_DIR, `.${decoded}`);
  if (!candidate.startsWith(DIST_DIR)) return null;

  try {
    const stat = await fs.stat(candidate);
    if (stat.isDirectory()) {
      return path.join(candidate, 'index.html');
    }
    return candidate;
  } catch {
    return null;
  }
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const filePath = await resolveFile(urlObj.pathname);
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Serving dist/ at http://${HOST}:${PORT}${BASE_PATH}/`);
});
