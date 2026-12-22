import { confidenceBar, difficulty, h, headline, icon, link, logo } from './dom.js';
import { claimsOf, countLabels, labelOf, LABELS, niceDate, portalOf, refOf, WHO, withoutEstimate } from './labels.js';
import { toMarkdown } from './markdown.js';
import { ribbon } from './ribbon.js';
import { handover, track } from './track.js';

const root = document.getElementById('guide');
const slug = decodeURIComponent(location.pathname.split('/').pop());
const known = (item) => (item.label in LABELS ? item.label : 'unverified');

// ---- Evidence: a small label that opens to show the quote and the page behind a claim ----
function evidence(item, g) {
  const [name, meaning] = labelOf(item);
  const ref = refOf(item, g);
  return h('details', { class: `ev ${known(item)}` },
    h('summary', {}, h('i', { class: 'dot' }), name),
    h('div', { class: 'proof' },
      item.quotes.map((q) => h('blockquote', {}, q)),
      h('p', {}, meaning),
      ref && h('p', {}, link(ref.url, ref.title || 'Open the page that was checked'), ref.official === false && ' (not the provider’s own page)')));
}

const claims = (items, g, none) =>
  items.length ? h('ul', { class: 'claims' }, items.map((i) => h('li', {}, h('p', {}, i.text), evidence(i, g)))) : h('p', {}, none);

function copyButton(text, getValue, name, cls) {
  const words = h('span', {}, text);
  const b = h('button', { type: 'button', class: cls }, icon(name), words);
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getValue());
      words.textContent = 'Copied';
    } catch {
      words.textContent = 'Copy was blocked';
    }
    setTimeout(() => { words.textContent = text; }, 2000);
  });
  return b;
}

// ---- Progress, remembered in this browser because approval can take weeks ----
const key = `done:${slug}`;
function readDone() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}
const done = readDone();
function saveDone() {
  try { localStorage.setItem(key, JSON.stringify([...done])); } catch { /* private mode: ticks last until the tab closes */ }
}

const agentPrompt = (g, s, i) => {
  const ref = refOf(s, g);
  return [
    `Help me with step ${i + 1} of setting up OAuth for ${g.app_name}: ${s.title}.`,
    s.detail,
    ref ? `Read this page first and follow it if it differs: ${ref.url}` : 'Check the official documentation first.',
    'Read client secrets and tokens from environment variables. Never print or commit them.',
  ].join('\n');
};

function stepList(g, onChange) {
  return h('ol', { class: 'steps' }, g.steps.map((s, i) => {
    const agent = s.who === 'agent' || s.who === 'both';
    const box = h('input', { type: 'checkbox' });
    const item = h('li', { id: `step-${i + 1}`, class: agent ? 'agent' : 'you' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, h('b', {}, i + 1), icon('check')),
      h('div', { class: 'step' },
        h('div', { class: 'step-head' },
          h('div', {}, h('p', { class: 'who' }, icon(agent ? 'spark' : 'person'), WHO[s.who] || WHO.you), h('h3', {}, s.title)),
          h('label', { class: 'done' }, box, 'Done')),
        h('p', {}, s.detail),
        h('div', { class: 'step-foot' }, evidence(s, g),
          agent && copyButton('Copy prompt', () => agentPrompt(g, s, i), 'spark', 'quiet'))));
    box.checked = done.has(s.title);
    item.classList.toggle('finished', box.checked);
    box.addEventListener('change', () => {
      done[box.checked ? 'add' : 'delete'](s.title);
      item.classList.toggle('finished', box.checked);
      saveDone();
      onChange();
    });
    return item;
  }));
}

function progress(g) {
  const count = h('strong', {});
  const next = h('p', {});
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' }, g.steps.map(() => h('i', {})));
  const update = () => {
    const n = g.steps.filter((s) => done.has(s.title)).length;
    const at = g.steps.findIndex((s) => !done.has(s.title));
    count.textContent = `${n} of ${g.steps.length} steps done`;
    next.replaceChildren(at < 0 ? 'All steps ticked off.' : h('a', { href: `#step-${at + 1}` }, `Next: ${g.steps[at].title}`));
    g.steps.forEach((s, i) => meter.children[i].classList.toggle('on', done.has(s.title)));
  };
  update();
  return [h('div', { class: 'progress', 'aria-live': 'polite' }, count, meter, next), update];
}

function confidence(g) {
  const counts = countLabels(g);
  return [
    h('p', { class: 'sub' }, `This guide makes ${claimsOf(g).length} claims. Here is what stands behind them.`),
    confidenceBar(counts),
    h('dl', { class: 'key' }, counts.map(([label, n]) =>
      h('div', {}, h('dt', {}, h('i', { class: `dot ${label}` }), `${n} ${LABELS[label][0].toLowerCase()}`), h('dd', {}, LABELS[label][1])))),
  ];
}

const list = (items) => h('ul', { class: 'notes' }, items.map((i) => h('li', {}, i)));
const fact = (cls, title, body, proof) => h('div', { class: `fact ${cls}` }, h('h2', {}, title), body, proof);

function render(g) {
  document.title = `${g.app_name} OAuth setup guide`;
  const notes = g.field_notes;
  const url = location.origin + location.pathname;
  const portal = portalOf(g);
  const [meter, update] = progress(g);
  const art = h('canvas', { class: 'art', 'aria-hidden': 'true' });

  const sections = [
    ['before', 'Before you start', [claims(g.requirements, g, 'No special requirements were found.'),
      h('p', { class: 'note' }, h('strong', {}, 'You may not need your own app yet. '), 'Composio runs shared OAuth apps for many services. If ', g.app_name, ' is one of them, you can connect test users first and register your own later. ', link('https://docs.composio.dev/toolkits/managed-auth', 'See which apps are covered'))]],
    g.steps.length && ['steps', 'Steps', [h('p', { class: 'sub' }, 'Tick steps off as you go. This browser remembers them.'), stepList(g, update)]],
    notes && ['tried', 'What happened when we tried it', h('div', { class: 'log' },
      h('p', { class: 'log-date' }, niceDate(notes.date)), h('p', { class: 'reached' }, `Reached ${notes.reached}`), list(notes.observations))],
    ['miss', 'Easy to miss', claims(g.gotchas, g, 'Nothing unusual was found.')],
    g.blockers.length && ['stuck', 'If you get stuck',
      h('dl', { class: 'stuck' }, g.blockers.map((b) => h('div', {}, h('dt', {}, b.problem), h('dd', {}, b.what_to_do), evidence(b, g))))],
    ['sure', 'How sure is this guide?', [
      confidence(g),
      !notes && h('p', { class: 'note' }, 'Nobody has set this app up by hand yet, so the real screens may differ in places.'),
      /lite/.test(g.model) && h('p', { class: 'note' }, 'The larger AI models were at their free limit, so a smaller one wrote this guide. It may leave out details.'),
      g.corrections?.length > 0 && h('details', { class: 'fixes' },
        h('summary', {}, `${g.corrections.length} ${g.corrections.length === 1 ? 'claim was' : 'claims were'} corrected before publishing`),
        g.corrections.map((c) => h('div', {}, h('p', {}, h('del', {}, c.before)), h('p', {}, c.after)))),
      g.open_questions.length > 0 && [h('h3', {}, 'Still uncertain'), list(g.open_questions)],
      g.tests.length > 0 && [h('h3', {}, 'Live checks the agent ran'),
        g.tests.map((t) => h('div', { class: 'request' }, h('p', {}, link(t.url, t.url)), h('p', {}, t.result)))]]],
    ['sources', 'Sources', h('ul', { class: 'sources' }, g.sources.map((s) =>
      h('li', {}, link(s.url, [h('span', {}, s.title), h('small', {}, `${new URL(s.url).hostname}${s.official ? '' : ', not the provider’s own page'}`), icon('out')]))))],
  ].filter(Boolean);

  const toc = h('nav', { class: 'toc', 'aria-label': 'On this page' }, sections.map(([id, title]) => h('a', { href: `#${id}` }, title)));

  root.replaceChildren(
    h('header', { class: 'stage guide' }, art,
      h('nav', { class: 'top wrap' },
        h('a', { class: 'brand', href: '/' }, h('img', { src: '/icon.svg', alt: '', width: 30, height: 30 }), 'All guides'),
        h('div', { class: 'actions' }, copyButton('Copy link', () => url, 'link', 'ghost'), copyButton('Copy for an agent', () => toMarkdown(g, url), 'spark', 'primary'))),
      h('div', { class: 'wrap' },
        h('div', { class: 'title' }, logo(g.app_name), h('div', {}, h('h1', {}, `Set up OAuth for ${g.app_name}`),
          notes && h('a', { class: 'tried', href: '#tried' }, icon('check'), `Tried by hand on ${niceDate(notes.date)}`))),
        h('p', { class: 'lead' }, g.summary),
        g.steps.length > 0 && h('div', { class: 'glass handover' }, h('div', { class: 'handover-head' }, h('h2', {}, 'Who does what'), h('p', {}, handover(g.steps))), track(g.steps)))),
    h('main', { class: 'wrap' },
      h('div', { class: 'facts' },
        g.supports_oauth !== 'yes' && h('p', { class: 'alert' }, g.supports_oauth === 'no'
          ? 'This app does not appear to offer OAuth to outside developers.'
          : 'It is unclear whether this app offers OAuth to outside developers.'),
        fact('wide main', 'Approval wait', headline(g.approval_wait.text), evidence(g.approval_wait, g)),
        fact('', 'Your working time', h('p', { class: 'big' }, withoutEstimate(g.hands_on_time)), h('p', { class: 'ev estimate' }, 'Estimate')),
        fact('', 'Difficulty', [h('p', { class: 'big' }, difficulty(g.difficulty)), h('p', { class: 'rest' }, g.difficulty_reason)]),
        fact('wide', 'Is a review needed?', headline(g.review_required.text), evidence(g.review_required, g)),
        fact('wide', 'Cost', headline(g.cost.text), evidence(g.cost, g)),
        h('div', { class: 'start' }, h('div', {}, h('h2', {}, 'Do this first'), h('p', {}, g.next_action)),
          portal && link(portal, ['Open the developer portal', icon('out')], 'primary'))),
      h('div', { class: 'cols' }, h('aside', {}, toc, g.steps.length > 0 && meter),
        h('div', { class: 'body' }, sections.map(([id, title, body]) => h('section', { id }, h('h2', {}, title), body))))),
    h('footer', { class: 'wrap' },
      `Written by an AI agent (${g.model}) on ${new Date(g.generated_at).toLocaleDateString(undefined, { dateStyle: 'long' })}. Check the provider's own pages before you rely on it.`),
  );
  ribbon(art);

  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      for (const a of toc.children) a.toggleAttribute('aria-current', a.hash === `#${e.target.id}`);
    }
  }, { rootMargin: '-15% 0px -75% 0px' });
  root.querySelectorAll('.body > section').forEach((s) => watcher.observe(s));
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

function missing(message, canCreate) {
  const art = h('canvas', { class: 'art', 'aria-hidden': 'true' });
  root.replaceChildren(h('main', { class: 'stage message' }, art, h('div', { class: 'wrap' }, h('h1', {}, message),
    h('p', { class: 'lead' }, canCreate ? 'An agent can research it now, in about 1 to 3 minutes.' : 'Refresh the page to try again.'),
    h('a', { class: 'primary', href: canCreate ? `/?app=${encodeURIComponent(slug)}` : '/' }, canCreate ? 'Create this guide' : 'Back to all guides', icon('arrow')))));
  ribbon(art);
}

try {
  const res = await fetch(`/api/guides?slug=${encodeURIComponent(slug)}`);
  if (res.ok) render(await res.json());
  else missing(res.status === 404 ? `There is no guide for “${slug}” yet` : 'The guide could not be loaded', res.status === 404);
} catch (e) {
  console.error(e);
  missing('The guide could not be loaded', false);
}
