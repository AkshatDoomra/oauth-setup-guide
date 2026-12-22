export const LABELS = {
  hands_on: ['Hands-on', 'We saw this ourselves while setting up a real app.'],
  tested: ['Tested', 'The agent checked this with a live request.'],
  sourced: ['Quoted', 'These words are on the linked page, and a second check agreed they support this.'],
  cited: ['Not confirmed', 'The linked page is related, but we could not confirm it says all of this. Read it before relying on it.'],
  unverified: ['No source', 'Nothing we read supports this yet.'],
};
export const labelOf = (item) => LABELS[item.label] || LABELS.unverified;

export const WHO = { agent: 'An agent can do this', you: 'You do this', both: 'You and an agent' };
export const withoutEstimate = (text) => text.replace(/[\s,]*\(?\bestimated?\b\)?\.?\s*$/i, '');
export const niceDate = (day) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { dateStyle: 'long' });
export const claimsOf = (g) => [g.approval_wait, g.review_required, g.cost, ...g.requirements, ...g.steps, ...g.gotchas, ...g.blockers];
export const refOf = (item, g) => [...g.sources, ...g.tests].find((s) => s.id === item.source_id);
export const countLabels = (g) => {
  const all = claimsOf(g);
  return Object.keys(LABELS)
    .map((label) => [label, all.filter((c) => (c.label in LABELS ? c.label : 'unverified') === label).length])
    .filter(([, n]) => n);
};
// The portal address, only if the agent's own check could open it.
export const portalOf = (g) => g.tests.find((t) => /^The developer portal link (redirects|loads)/.test(t.result))?.url;
