// The whole guide as Markdown, so it can be handed to a coding agent or pasted into a ticket.
import { labelOf, refOf, WHO, withoutEstimate } from './labels.js';

export function toMarkdown(g, url) {
  const proof = (item) => {
    const ref = refOf(item, g);
    return `[${labelOf(item)[0]}${ref ? `: ${ref.url}` : ''}]`;
  };
  const bullets = (items, line) => (items.length ? items.map((i) => `- ${line(i)}`) : ['- None found']);
  const claim = (i) => `${i.text} ${proof(i)}`;
  return [
    `# Set up OAuth for ${g.app_name}`, '', g.summary, '', `Guide: ${url}`,
    ...(g.supports_oauth === 'yes' ? [] : [`Third-party OAuth support: ${g.supports_oauth}`]), '',
    `- Difficulty: ${g.difficulty}. ${g.difficulty_reason}`,
    `- Your working time: ${withoutEstimate(g.hands_on_time)} [Estimate]`,
    `- Approval wait: ${claim(g.approval_wait)}`,
    `- Review: ${claim(g.review_required)}`,
    `- Cost: ${claim(g.cost)}`,
    `- Do this first: ${g.next_action}`, '',
    '## Before you start', ...bullets(g.requirements, claim), '',
    '## Steps', ...g.steps.map((s, i) => `${i + 1}. **${s.title}** (${WHO[s.who] || WHO.you}). ${s.detail} ${proof(s)}`), '',
    ...(g.field_notes
      ? ['## What happened when we tried it', `${g.field_notes.date}. Reached ${g.field_notes.reached}`, ...bullets(g.field_notes.observations, String), '']
      : []),
    '## Easy to miss', ...bullets(g.gotchas, claim), '',
    '## If you get stuck', ...bullets(g.blockers, (b) => `**${b.problem}** ${b.what_to_do} ${proof(b)}`), '',
    '## Live checks', ...bullets(g.tests, (t) => t.result), '',
    '## Still uncertain', ...bullets(g.open_questions, String), '',
  ].join('\n');
}
