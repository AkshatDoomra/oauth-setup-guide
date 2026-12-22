// POST {app} -> a stream of JSON lines: progress messages, then {slug} or {error}.
import { investigate, parseInput, slugify } from '../lib/agent.js';
import { getGuide, saveGuide } from '../lib/store.js';

export const config = { maxDuration: 300 };

// A small guard so one visitor cannot drain the free quota. It resets when the server restarts.
const recent = new Map();
function overLimit(ip) {
  const now = Date.now();
  const times = (recent.get(ip) || []).filter((t) => now - t < 3600000);
  if (times.length >= 8) return true;
  recent.set(ip, [...times, now]);
  return false;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const send = (message) => res.write(`${JSON.stringify(message)}\n`);
  try {
    const { input, host, name } = parseInput(req.body?.app);
    const cached = await getGuide(slugify(host || name));
    if (cached) {
      send({ slug: cached.slug });
    } else {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0];
      if (overLimit(ip)) {
        send({ error: 'Too many new guides from this address. Try again in an hour.' });
      } else {
        const result = await investigate(input, (progress) => send({ progress }), { findGuide: getGuide });
        if (!result.existing) await saveGuide(result);
        send({ slug: result.existing || result.slug });
      }
    }
  } catch (e) {
    console.error(e);
    send({ error: e.status ? e.message : 'Something went wrong while generating the guide.' });
  }
  res.end();
}
