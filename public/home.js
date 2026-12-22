import { confidenceBar, difficulty, h, headline, icon, logo } from './dom.js';
import { countLabels, LABELS, withoutEstimate } from './labels.js';
import { ribbon } from './ribbon.js';
import { handover, track } from './track.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
const input = $('app');
const button = $('go');
const DEFAULT_HINT = $('hint').textContent;
let guides = [];
let level = 'all';

const exact = (text) => guides.find((g) => [g.app_name.toLowerCase(), g.slug].includes(text.trim().toLowerCase()));

function card(g) {
  const steps = g.who.map((who) => ({ who }));
  return h('li', {},
    h('a', { class: 'card', href: `/g/${g.slug}` },
      h('div', { class: 'card-head' }, logo(g.app_name),
        h('div', {}, h('h3', {}, g.app_name), g.tried_on && h('p', { class: 'tried' }, icon('check'), 'Tried by hand')),
        difficulty(g.difficulty)),
      h('div', { class: 'wait' },
        h('small', {}, g.approval_wait.label === 'cited' ? 'Approval wait, not confirmed' : 'Approval wait'),
        headline(g.approval_wait.text)),
      steps.length > 0 && h('div', { class: 'card-foot' }, track(steps, { mini: true }), h('small', {}, handover(steps)), icon('arrow'))));
}

function draw() {
  const text = input.value.trim().toLowerCase();
  const found = guides.filter((g) =>
    (level === 'all' || g.difficulty === level) && (g.app_name.toLowerCase().includes(text) || g.slug.includes(text)));
  const empty = !guides.length
    ? 'No guides yet. Name an app above to create the first one.'
    : text ? `No saved guide matches “${input.value.trim()}”. Press Create guide to make one.` : 'No guides at this difficulty yet.';
  $('library').replaceChildren(...(found.length ? found.map(card) : [h('li', { class: 'empty' }, empty)]));
  button.textContent = exact(text) ? 'Open guide' : 'Create guide';
  $('hint').textContent = text && !found.length && guides.length
    ? 'Not in the library yet. An agent will research it now, in about 1 to 3 minutes.' : DEFAULT_HINT;
}

function drawLevels() {
  $('levels').replaceChildren(...['all', 'easy', 'medium', 'hard'].map((name) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(name === level) }, name[0].toUpperCase() + name.slice(1));
    b.addEventListener('click', () => { level = name; drawLevels(); draw(); $('levels').querySelector('[aria-pressed=true]').focus(); });
    return b;
  }));
}

// The hero and the "how it works" tiles show one real guide, never invented numbers.
async function drawSample() {
  const pick = guides.find((x) => x.tried_on && x.difficulty === 'hard') || guides.find((x) => x.who.length);
  if (!pick) return;
  const g = await fetch(`/api/guides?slug=${pick.slug}`).then((r) => r.json());
  const fact = (title, body) => h('div', {}, h('small', {}, title), body);
  $('sample').replaceChildren(
    h('a', { class: 'window glass', href: `/g/${g.slug}`, 'aria-label': `Open the ${g.app_name} guide` },
      h('div', { class: 'window-head' }, logo(g.app_name), h('strong', {}, `Set up OAuth for ${g.app_name}`), h('span', { class: 'open' }, 'Open this guide', icon('arrow'))),
      track(g.steps, { links: false }),
      h('div', { class: 'window-facts' },
        fact('Approval wait', headline(g.approval_wait.text)),
        fact('Your working time', h('p', { class: 'big' }, withoutEstimate(g.hands_on_time))),
        fact('Difficulty', difficulty(g.difficulty)))));

  const hosts = [...new Set(g.sources.map((s) => new URL(s.url).hostname))];
  const check = g.tests[0];
  const counts = countLabels(g);
  const tile = (title, text, visual) => h('div', { class: 'tile' }, h('div', { class: 'visual' }, visual), h('h3', {}, title), h('p', {}, text));
  $('proof').replaceChildren(
    tile('It reads the official pages', 'An agent finds the provider’s own documentation and review rules, and links each claim to the page it used.',
      h('ul', { class: 'pages' }, g.sources.slice(0, 3).map((s) => h('li', {}, h('span', {}, s.title), h('small', {}, new URL(s.url).hostname))))),
    tile('It checks what it can', 'It makes live requests that need no account. Some apps were also set up by hand, and those guides say what happened.',
      check && h('div', { class: 'request' }, h('p', {}, `GET ${check.url}`), h('p', {}, check.result))),
    tile('It says when it isn’t sure', 'Each quote is checked against its page. Anything that doesn’t hold up is marked “Not confirmed”, never hidden.',
      [confidenceBar(counts), h('ul', { class: 'mini-key' }, counts.map(([label, n]) => h('li', {}, h('i', { class: `dot ${label}` }), `${n} ${LABELS[label][0].toLowerCase()}`))),
        h('small', {}, `From the ${g.app_name} guide, ${hosts.length} official ${hosts.length === 1 ? 'site' : 'sites'} read`)]));
}

async function loadLibrary() {
  try {
    const data = await fetch('/api/guides').then((r) => r.json());
    if (!Array.isArray(data)) throw new Error('no list');
    guides = data;
    drawLevels();
    draw();
    drawSample().catch(console.error);
  } catch {
    $('library').replaceChildren(h('li', { class: 'empty' }, 'The library could not be loaded. Refresh the page to try again.'));
  }
}

// ---- Creating a guide ----
let timer;
function startRun(name) {
  const began = Date.now();
  const tick = () => {
    const s = Math.floor((Date.now() - began) / 1000);
    $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  $('run-title').textContent = `Researching ${name}. Keep this tab open.`;
  $('progress').replaceChildren();
  $('run').className = 'run glass';
  $('run').hidden = false;
  $('sample').hidden = true;
  tick();
  timer = setInterval(tick, 1000);
}
const show = (text) => $('progress').append(h('li', {}, text));
function fail(text) {
  $('run').className = 'run glass stopped';
  $('run-title').textContent = 'The guide was not created.';
  show(text);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const app = input.value.trim();
  const saved = exact(app);
  if (saved) {
    location.href = `/g/${saved.slug}`;
    return;
  }
  button.disabled = input.disabled = true;
  startRun(app);
  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app }),
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    let finished = false;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines.filter(Boolean)) {
        const message = JSON.parse(line);
        if (message.progress) show(message.progress);
        if (message.error) fail(message.error);
        if (message.slug) location.href = `/g/${message.slug}`;
        finished ||= Boolean(message.error || message.slug);
      }
    }
    if (!finished) fail('The server stopped before finishing. Please try again.');
  } catch {
    fail('Could not reach the server. Check your connection and try again.');
  } finally {
    clearInterval(timer);
    button.disabled = input.disabled = false;
  }
});

input.addEventListener('input', draw);
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.target.closest('input, textarea')) return;
  e.preventDefault();
  input.focus();
});
ribbon($('art'));
input.value = new URLSearchParams(location.search).get('app') || '';
loadLibrary();
