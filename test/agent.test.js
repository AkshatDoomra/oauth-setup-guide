import { test } from 'node:test';
import assert from 'node:assert/strict';
import { investigate, parseInput, slugify } from '../lib/agent.js';
import { dropRepeats, isOfficial, isTranslated, isUsable, uniqueByUrl } from '../lib/sources.js';
import { acceptRepairs, addQuestions, applyVerdicts, dropMisleading, labelClaim, proposeRepairs, settleQuestions } from '../lib/verify.js';
import { withPreview } from '../api/page.js';
import { applyNotes } from '../lib/store.js';
import { assertPublicUrl } from '../lib/probe.js';
import { toMarkdown } from '../public/markdown.js';

const sources = [{ id: 'S1', content: 'Apps must **pass review** before [public](https://x) launch today.' }];

test('a quote found on the page is labelled sourced', () => {
  const c = labelClaim({ source_id: 'S1', quotes: ['Apps must pass review before public launch'] }, sources, []);
  assert.equal(c.label, 'sourced');
});

test('an invented quote is not labelled sourced', () => {
  const c = labelClaim({ source_id: 'S1', quotes: ['Review always takes five business days'] }, sources, []);
  assert.equal(c.label, 'cited');
  assert.deepEqual(c.quotes, []);
});

test('a claim with an unknown source is unverified', () => {
  assert.equal(labelClaim({ source_id: 'S9', quotes: ['x'] }, sources, []).label, 'unverified');
});

test('user content and rival guides are not treated as official evidence', () => {
  assert.equal(isOfficial('https://docs.github.com/en/apps', ['github.com']), true);
  assert.equal(isOfficial('https://github.com/someone/repo', ['github.com']), false);
  assert.equal(isOfficial('https://devforum.zoom.us/t/1', ['zoom.us']), false);
  assert.equal(isOfficial('https://docs.google.com/presentation/d/1', ['google.com']), false);
  assert.equal(isUsable({ url: 'https://x.vercel.app/g/github' }), false);
  assert.equal(isUsable({ url: 'https://github.com/someone/oauth-notes' }), false);
  assert.equal(isUsable({ url: 'https://a.com/github', title: 'GitHub · OAuth Pathfinder' }), false);
  assert.equal(isUsable({ url: 'https://docs.github.com/enterprise-server@2.22/apps' }), false);
  assert.equal(isUsable({ url: 'https://docs.slack.dev/authentication' }), true);
});

test('duplicates are translations and formats, not pages named in the query', () => {
  const kept = (...urls) => uniqueByUrl(urls.map((url) => ({ url }))).length;
  assert.equal(kept('https://d.com/api?pathname=/a', 'https://d.com/api?pathname=/b'), 2);
  assert.equal(isTranslated('https://docs.github.com/cn/developers/apps'), true);
  assert.equal(isTranslated('https://docs.github.com/en/apps'), false);
  assert.equal(isTranslated('https://docs.slack.dev/tools/bolt-js/ja-jp/concepts/x'), true);
  assert.equal(isTranslated('https://docs.slack.dev/authentication/x'), false);
  assert.equal(kept('https://d.com/pt/apps/x', 'https://d.com/en/apps/x', 'https://d.com/apps/x'), 1);
  assert.equal(uniqueByUrl([{ url: 'https://d.com/pt/x' }, { url: 'https://d.com/en/x' }])[0].url, 'https://d.com/en/x');
  assert.equal(kept('https://d.com/a?hl=ja', 'https://d.com/a.md', 'https://d.com/a#x', 'https://d.com/a/'), 1);
});

test('hands-on facts replace only the facts they cover', () => {
  const guide = { cost: { text: 'Unknown' }, approval_wait: { text: 'Unknown' } };
  const r = applyNotes(guide, { facts: { cost: 'Free' } });
  assert.equal(r.cost.label, 'hands_on');
  assert.equal(r.approval_wait.text, 'Unknown');
  assert.equal(applyNotes(guide, null).cost.text, 'Unknown');
});

const claimOf = (text, label = 'sourced') => ({ text, label, source_id: 'S1', quotes: [] });
const guideOf = (parts) => ({
  approval_wait: claimOf('a'), cost: claimOf('b'), review_required: claimOf('c'),
  requirements: [], gotchas: [], steps: [], blockers: [], ...parts,
});

test('unsupported claims are downgraded and misleading ones removed', () => {
  const verdicts = [
    { id: 'requirements.0', verdict: 'misleading' },
    { id: 'requirements.1', verdict: 'supported' },
    { id: 'gotchas.0', verdict: 'not_supported' },
  ];
  const guide = guideOf({ requirements: [claimOf('x'), claimOf('y')], gotchas: [claimOf('z')] });
  const r = dropMisleading(applyVerdicts(guide, verdicts), verdicts);
  assert.deepEqual(r.requirements.map((i) => i.text), ['y']);
  assert.equal(r.gotchas[0].label, 'cited');
  assert.equal(guide.requirements.length, 2, 'the input is not changed');
});

test('a correction counts only with a real quote and a passing second check', () => {
  const guide = guideOf({ requirements: [claimOf('Review takes 5 days', 'cited'), claimOf('Other', 'cited'), claimOf('Third', 'cited')] });
  const real = ['Apps must pass review before public launch'];
  const { guide: proposed, ids } = proposeRepairs(guide, [
    { id: 'requirements.0', text: 'Review comes before launch', source_id: 'S1', quotes: real },
    { id: 'requirements.1', text: 'Made up', source_id: 'S1', quotes: ['This sentence is not on the page'] },
    { id: 'requirements.2', text: 'Real quote, wrong claim', source_id: 'S1', quotes: real },
  ], sources);
  assert.deepEqual(ids, ['requirements.0', 'requirements.2']);
  const r = acceptRepairs(guide, proposed, ids, [
    { id: 'requirements.0', verdict: 'supported' }, { id: 'requirements.2', verdict: 'not_supported' },
  ]);
  assert.deepEqual(r.requirements.map((i) => [i.text, i.label]), [
    ['Review comes before launch', 'sourced'], ['Other', 'cited'], ['Third', 'cited'],
  ]);
  assert.deepEqual(r.corrections, [{ about: 'requirements', before: 'Review takes 5 days', after: 'Review comes before launch' }]);
});

test('an answered open question becomes a quoted warning and the rest stay open', () => {
  const guide = { ...guideOf({}), open_questions: ['Is there a review?', 'Is it free?'] };
  const working = addQuestions(guide, guide.open_questions);
  const repairs = [{ id: 'gotchas.0', text: 'Apps are reviewed before launch', source_id: 'S1', quotes: ['Apps must pass review before public launch'] }];
  const { guide: proposed, ids } = proposeRepairs(working, repairs, sources);
  const r = settleQuestions(acceptRepairs(working, proposed, ids, [{ id: 'gotchas.0', verdict: 'supported' }]));
  assert.deepEqual(r.gotchas.map((g) => [g.text, g.label, g.question]), [['Apps are reviewed before launch', 'sourced', undefined]]);
  assert.deepEqual(r.open_questions, ['Is it free?']);
  assert.deepEqual(proposeRepairs(working, [{ ...repairs[0], text: 'Is review needed before launch?' }], sources).ids, []);
  assert.equal(r.corrections.length, 0);
});

test('the same article at two addresses is read once', () => {
  const body = Array.from({ length: 5 }, (_, i) => `Line ${i} is a long sentence about registering an OAuth app`).join('\n');
  const other = Array.from({ length: 5 }, (_, i) => `Line ${i} is a different sentence about verification and review`).join('\n');
  assert.equal(dropRepeats([{ content: body }, { content: `Menu\n${body}` }, { content: other }]).length, 2);
});

test('link previews show guide facts and escape them', () => {
  const html = '<title>x</title><meta name="description" content="y">';
  const out = withPreview(html, { app_name: 'A<b>$&', difficulty: 'easy', approval_wait: { text: '"None"' }, steps: [1] });
  assert.ok(out.includes('og:title') && !out.includes('<b>') && !out.includes('"None"'));
});

test('websites and names are both accepted', () => {
  assert.equal(parseInput('https://www.linear.app/docs').host, 'linear.app');
  assert.equal(parseInput('Google Calendar').host, '');
  assert.equal(slugify('Google Calendar'), 'google-calendar');
  assert.throws(() => parseInput(' '));
});

test('internal addresses are never fetched', async () => {
  for (const url of ['http://example.com', 'https://127.0.0.1/', 'https://[::1]/', 'https://localhost/']) {
    await assert.rejects(assertPublicUrl(url), url);
  }
});

test('the whole pipeline produces a labelled guide', async () => {
  const url = 'https://docs.example.com/oauth';
  const claim = { text: 'Review is required', source_id: 'S1', quotes: ['You must submit your app for review'] };
  const deps = {
    search: async () => [{ url, title: 'OAuth', content: 'excerpt' }],
    extract: async (urls) => (assert.deepEqual(urls, [url]), { pages: [{ url, content: 'You must submit your app for review.' }], failed: [] }),
    probeDiscovery: async () => [{ url, result: 'none' }],
    probePortal: async () => [],
    generateJson: async (system) =>
      system.startsWith('You plan')
        ? {
            value: {
              found: true, app_name: 'Example', official_domains: ['example.com'], oauth_host: '',
              developer_portal_url: '', follow_up_queries: [],
            },
          }
        : system.startsWith('Pick') ? { value: { urls: [url, 'https://evil.test/'] } }
        : system.startsWith('Some claims') ? { value: { repairs: [] } }
        : system.startsWith('You check')
          ? { value: { verdicts: ['review_required', 'requirements.0', 'steps.0'].map((id) => ({ id, verdict: 'supported' })) } }
        : {
            model: 'fake',
            value: {
              app_name: 'Example', approval_wait: claim, cost: { text: 'Free', source_id: '', quotes: [] },
              review_required: claim, requirements: [claim], gotchas: [], steps: [claim], blockers: [], open_questions: [],
            },
          },
  };
  const guide = await investigate('Example', () => {}, deps);
  assert.equal(guide.slug, 'example');
  assert.equal(guide.review_required.label, 'sourced');
  assert.equal(guide.cost.label, 'unverified');
  assert.equal(guide.approval_wait.label, 'cited', 'an unchecked quote must not count as confirmed');
  assert.equal(guide.sources[0].official, true);
  assert.equal(guide.sources[0].content, undefined);
  const saved = async () => ({ slug: 'example', sources: guide.sources });
  assert.deepEqual(await investigate('Example Inc', () => {}, { ...deps, findGuide: saved }), { existing: 'example' });
});

test('the copied Markdown keeps who does each step and how well it is supported', () => {
  const claim = { text: 'Six weeks', label: 'cited', source_id: 'S1', quotes: [] };
  const text = toMarkdown({
    app_name: 'Acme', summary: 'About Acme.', supports_oauth: 'yes', difficulty: 'hard', difficulty_reason: 'Review.',
    hands_on_time: '1-2 hours (estimate)', approval_wait: claim, review_required: claim, cost: { ...claim, label: 'unverified', source_id: '' },
    next_action: 'Register.', requirements: [], gotchas: [], blockers: [], open_questions: [], tests: [],
    steps: [{ ...claim, title: 'Build URL', detail: 'Do it.', who: 'agent', label: 'sourced' }],
    sources: [{ id: 'S1', url: 'https://acme.test/docs' }],
  }, 'https://example.test/g/acme');
  assert.match(text, /Six weeks \[Not confirmed: https:\/\/acme\.test\/docs\]/);
  assert.match(text, /1\. \*\*Build URL\*\* \(An agent can do this\)\. Do it\. \[Quoted: /);
  assert.match(text, /Your working time: 1-2 hours \[Estimate\]/);
});
