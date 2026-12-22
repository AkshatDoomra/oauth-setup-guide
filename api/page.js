// Serves /g/<slug> with a real title and summary, so a shared link shows them in chat and email previews.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getGuide } from '../lib/store.js';

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function withPreview(html, guide) {
  const title = escape(`Set up OAuth for ${guide.app_name}`);
  const summary = escape(
    `Difficulty: ${guide.difficulty}. Approval wait: ${guide.approval_wait.text} ${guide.steps.length} steps, with evidence for each.`,
  );
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>\n  <meta property="og:title" content="${title}">\n  <meta property="og:description" content="${summary}">\n  <meta property="og:type" content="article">`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, start) => start + summary);
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const slug = url.searchParams.get('slug') || decodeURIComponent(url.pathname.split('/').pop());
  const html = await readFile(path.join(process.cwd(), 'public', 'guide.html'), 'utf8');
  const guide = await getGuide(slug).catch(() => null);
  res.statusCode = guide ? 200 : 404;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(guide ? withPreview(html, guide) : html);
}
