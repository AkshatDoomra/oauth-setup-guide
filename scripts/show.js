// Print a saved guide with its evidence, for review: node scripts/show.js github
import { getGuide } from '../lib/store.js';

for (const slug of process.argv.slice(2)) {
  const g = await getGuide(slug);
  if (!g) {
    console.log(`${slug}: no guide`);
    continue;
  }
  const line = (mark, c, text) => console.log(`${mark} [${c.label} ${c.source_id}] ${text}${c.quotes.map((q) => `\n      "${q}"`).join('')}`);
  console.log(`\n===== ${g.app_name} | ${g.difficulty} | ${g.hands_on_time} | ${g.model}\n${g.summary}`);
  for (const key of ['approval_wait', 'review_required', 'cost']) line(`${key}:`, g[key], g[key].text);
  for (const c of g.requirements) line('need', c, c.text);
  for (const c of g.gotchas) line('trap', c, c.text);
  g.steps.forEach((s, i) => line(`${i + 1}. (${s.who})`, s, `${s.title}: ${s.detail}`));
  for (const b of g.blockers) line('blocked', b, `${b.problem} -> ${b.what_to_do}`);
  for (const c of g.corrections || []) console.log(`corrected ${c.about}\n   was: ${c.before}\n   now: ${c.after}`);
  console.log('first:', g.next_action);
  for (const q of g.open_questions) console.log('unknown:', q);
  for (const t of g.tests) console.log(t.id, t.result);
  for (const s of g.sources) console.log(s.id, s.official ? 'official' : 'third-party', s.depth, s.url);
}
