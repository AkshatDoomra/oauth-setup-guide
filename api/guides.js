// GET /api/guides lists the library. GET /api/guides?slug=x returns one guide.
import { getGuide, listGuides } from '../lib/store.js';

export default async function handler(req, res) {
  const slug = new URL(req.url, 'http://localhost').searchParams.get('slug');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    const body = slug ? await getGuide(slug) : await listGuides();
    res.statusCode = body ? 200 : 404;
    // Visitors share one copy of the list for five minutes, so most visits do not touch storage.
    if (!slug) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
    res.end(JSON.stringify(body || { error: 'No guide with that name yet.' }));
  } catch (e) {
    console.error(e);
    res.statusCode = 500;
    res.end(JSON.stringify({ error: 'Could not load guides.' }));
  }
}
