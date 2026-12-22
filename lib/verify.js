// The model proposes evidence; this code decides the label shown to the reader.

const normalize = (text) =>
  String(text)
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // markdown links keep only their words
    .replace(/[*_`#>|\\]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
const trimQuote = (quote) => normalize(quote).replace(/^["'.\s]+|["'.\s]+$/g, '');

const SINGLE = ['approval_wait', 'cost', 'review_required'];
const LISTS = ['requirements', 'gotchas', 'steps', 'blockers'];

// Each kind of claim keeps its main sentence in a different field.
const bodyField = (item) => ['detail', 'what_to_do', 'text'].find((key) => key in item);
const heading = (item) => item.title || item.problem || '';

// Quotes that are not really on the page are thrown away. A claim left with none is only "cited".
export function labelClaim(item, sources, tests) {
  const plain = { ...item, quotes: [] };
  // A live check can prove a fact, but not the wording of a step.
  if (!('who' in item) && tests.some((t) => t.id === item.source_id)) return { ...plain, label: 'tested' };
  const source = sources.find((s) => s.id === item.source_id);
  if (!source) return { ...plain, label: 'unverified', source_id: '' };
  const page = normalize(source.content);
  const quotes = (item.quotes || []).filter((q) => trimQuote(q).length >= 15 && page.includes(trimQuote(q)));
  return { ...item, quotes, label: quotes.length ? 'sourced' : 'cited' };
}

export function verifyGuide(guide, sources, tests) {
  const result = { ...guide };
  for (const key of SINGLE) result[key] = labelClaim(guide[key], sources, tests);
  for (const key of LISTS) result[key] = guide[key].map((item) => labelClaim(item, sources, tests));
  return result;
}

const entries = (guide) => [
  ...SINGLE.map((key) => [key, guide[key]]),
  ...LISTS.flatMap((key) => guide[key].map((item, i) => [`${key}.${i}`, item])),
];

// Quoted claims go to a second model pass, with the text around each quote so context is not lost.
export function itemsToCheck(guide, sources) {
  return entries(guide)
    .filter(([, item]) => item.label === 'sourced')
    .map(([id, item]) => {
      const page = normalize(sources.find((s) => s.id === item.source_id).content);
      const context = item.quotes.map((quote) => {
        const at = page.indexOf(trimQuote(quote));
        return page.slice(Math.max(0, at - 300), at + trimQuote(quote).length + 300);
      });
      return { id, topic: heading(item), claim: item[bodyField(item)], quotes: item.quotes, context: context.join(' [...] ') };
    });
}

const setItem = (guide, id, item) => {
  const [key, i] = id.split('.');
  if (i === undefined) guide[key] = item;
  else guide[key][i] = item;
};
const copy = (guide) => ({ ...guide, ...Object.fromEntries(LISTS.map((key) => [key, [...guide[key]]])) });

// A quoted claim keeps its label only if the second pass agreed the text supports all of it.
export function applyVerdicts(guide, verdicts) {
  const verdictOf = new Map(verdicts.map((v) => [v.id, v.verdict]));
  const result = copy(guide);
  for (const [id, item] of entries(guide)) {
    if (item.label === 'sourced' && verdictOf.get(id) !== 'supported') setItem(result, id, { ...item, label: 'cited' });
  }
  return result;
}

export const itemsToRepair = (guide) =>
  entries(guide)
    .filter(([, item]) => item.label === 'cited' || item.label === 'unverified')
    .map(([id, item]) => ({ id, heading: heading(item), text: item[bodyField(item)] }));

// Rewritten claims go in as proposals, and count only if their quotes are real.
export function proposeRepairs(guide, repairs, sources) {
  const result = copy(guide);
  const known = new Map(entries(guide));
  const ids = [];
  for (const r of repairs) {
    const item = known.get(r.id);
    if (!item || !r.text.trim() || ids.includes(r.id)) continue;
    if (item.question && r.text.includes('?')) continue; // the question repeated back is not an answer
    const next = labelClaim({ ...item, [bodyField(item)]: r.text, source_id: r.source_id, quotes: r.quotes }, sources, []);
    if (next.label !== 'sourced') continue;
    setItem(result, r.id, next);
    ids.push(r.id);
  }
  return { guide: result, ids };
}

// Keeps the repairs that passed, puts the rest back, and records what changed for the reader.
export function acceptRepairs(before, proposed, ids, verdicts) {
  const passed = new Set(verdicts.filter((v) => v.verdict === 'supported').map((v) => v.id));
  const result = copy(before);
  const corrections = [];
  const after = new Map(entries(proposed));
  for (const [id, item] of entries(before)) {
    if (!ids.includes(id) || !passed.has(id)) continue;
    const next = after.get(id);
    const field = bodyField(item);
    if (!item.question && normalize(item[field]) !== normalize(next[field])) {
      corrections.push({ about: heading(item) || id.split('.')[0], before: item[field], after: next[field] });
    }
    setItem(result, id, next);
  }
  return { ...result, corrections };
}

// Open questions join the repair step as empty claims. An answered one becomes a quoted warning.
export const addQuestions = (guide, questions) => ({
  ...guide,
  gotchas: [...guide.gotchas, ...questions.map((text) => ({ text, question: text, label: 'unverified', source_id: '', quotes: [] }))],
});

export function settleQuestions(guide) {
  const answered = guide.gotchas.filter((g) => g.question && g.label === 'sourced').map((g) => g.question);
  return {
    ...guide,
    gotchas: guide.gotchas.filter((g) => !g.question || g.label === 'sourced').map(({ question, ...rest }) => rest),
    open_questions: guide.open_questions.filter((q) => !answered.includes(q)),
  };
}

// Requirements and warnings about another product or situation would misinform, so they are removed
// unless a repair replaced them. Steps stay, marked as not confirmed, so the path has no gaps.
export function dropMisleading(guide, verdicts) {
  const bad = new Set(verdicts.filter((v) => v.verdict === 'misleading').map((v) => v.id));
  const result = { ...guide };
  for (const key of ['requirements', 'gotchas', 'blockers']) {
    result[key] = guide[key].filter((item, i) => item.label === 'sourced' || !bad.has(`${key}.${i}`));
  }
  return result;
}
