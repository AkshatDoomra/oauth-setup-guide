// Local server that mimics what Vercel does: static files from public/ and functions from api/.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import generate from './api/generate.js';
import guides from './api/guides.js';
import page from './api/page.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const publicDir = path.resolve('public');

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/api/guides') return await guides(req, res);
    if (pathname.startsWith('/g/')) return await page(req, res);
    if (pathname === '/api/generate') {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 2000) return res.writeHead(413).end();
      }
      req.body = JSON.parse(raw || '{}');
      return await generate(req, res);
    }
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.join(publicDir, path.basename(name));
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': `${types[path.extname(file)] || 'text/plain'}; charset=utf-8` });
    res.end(body);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('Not found');
  }
}).listen(process.env.PORT || 3000, '127.0.0.1', () => {
  console.log(`Running on http://localhost:${process.env.PORT || 3000}`);
});
