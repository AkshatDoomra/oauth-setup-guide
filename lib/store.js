// Guides live in two places: files committed under data/guides (the ready-made library), and
// for live generations either Vercel Blob (when deployed) or the same folder (on your computer).
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const guidesDir = path.join(root, 'guides');
const notesDir = path.join(root, 'field-notes');
const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const valid = (slug) => /^[a-z0-9-]{1,60}$/.test(slug);

// Used only when deployed without Blob storage, so a fresh guide still opens for a while.
const memory = new Map();

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

const fetchBlob = (url) => fetch(`${url}?t=${Date.now()}`).then((r) => r.json());

async function blobGet(slug) {
  const { head, BlobNotFoundError } = await import('@vercel/blob');
  try {
    return await fetchBlob((await head(`guides/${slug}.json`)).url);
  } catch (e) {
    if (e instanceof BlobNotFoundError) return null;
    throw e;
  }
}

// Listing uses up a small monthly allowance. If it fails, the ready-made library still shows.
async function blobList() {
  try {
    const { list } = await import('@vercel/blob');
    const { blobs } = await list({ prefix: 'guides/' });
    return await Promise.all(blobs.map((b) => fetchBlob(b.url)));
  } catch (e) {
    console.error('Stored guides could not be listed:', e.message);
    return [];
  }
}

// Notes from real hands-on attempts are kept apart so regenerating a guide never erases them.
// Facts seen first-hand replace what the agent could only read about.
export function applyNotes(guide, notes) {
  const facts = Object.entries(notes?.facts || {}).map(([key, text]) => [
    key,
    { text, label: 'hands_on', source_id: '', quotes: [] },
  ]);
  return { ...guide, ...Object.fromEntries(facts), field_notes: notes };
}
const withNotes = async (guide) =>
  applyNotes(guide, await readJson(path.join(notesDir, `${guide.slug}.json`)));

export async function getGuide(slug) {
  if (!valid(slug)) return null;
  let guide = await readJson(path.join(guidesDir, `${slug}.json`));
  if (!guide) guide = memory.get(slug) || null;
  if (!guide && useBlob()) guide = await blobGet(slug);
  return guide ? withNotes(guide) : null;
}

export async function saveGuide(guide) {
  if (!valid(guide.slug)) throw new Error('bad slug');
  if (useBlob()) {
    const { put } = await import('@vercel/blob');
    await put(`guides/${guide.slug}.json`, JSON.stringify(guide), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
  } else if (process.env.VERCEL) {
    memory.set(guide.slug, guide);
  } else {
    await mkdir(guidesDir, { recursive: true });
    await writeFile(path.join(guidesDir, `${guide.slug}.json`), JSON.stringify(guide, null, 2));
  }
}

export async function listGuides() {
  const files = await readdir(guidesDir).catch(() => []);
  const local = await Promise.all(
    files.filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(guidesDir, f))),
  );
  const remote = useBlob() ? await blobList() : [...memory.values()];
  const bySlug = new Map([...remote, ...local].map((g) => [g.slug, g]));
  const guides = await Promise.all([...bySlug.values()].map(withNotes));
  return guides
    .map((g) => ({
      slug: g.slug,
      app_name: g.app_name,
      difficulty: g.difficulty,
      approval_wait: { text: g.approval_wait.text, label: g.approval_wait.label },
      who: g.steps.map((s) => s.who),
      tried_on: g.field_notes?.date || '',
    }))
    .sort((a, b) => a.app_name.localeCompare(b.app_name));
}
