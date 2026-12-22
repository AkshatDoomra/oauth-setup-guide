// The handover line: one stop per step, in the lane of whoever does it.
import { h, svg } from './dom.js';

const LANE = { agent: 0.5, both: 1, you: 1.5 };
const laneOf = (who) => (who in LANE ? who : 'you');
let made = 0;

export function track(steps, { mini = false, links = true } = {}) {
  const who = steps.map((s) => laneOf(s.who));
  const points = who.map((w, i) => [i + 0.5, LANE[w]]);
  const curve = points.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = points[i - 1];
    return `C${px + 0.5} ${py} ${x - 0.5} ${y} ${x} ${y}`;
  });
  const id = `lane-${++made}`;
  const columns = `grid-template-columns:repeat(${steps.length},minmax(0,1fr))`;
  const stops = steps.map((s, i) => {
    const style = `grid-column:${i + 1};grid-row:${who[i] === 'both' ? '1 / 3' : who[i] === 'agent' ? 1 : 2}`;
    if (mini) return h('i', { class: `stop ${who[i]}`, style });
    return links
      ? h('a', { class: `stop ${who[i]}`, style, href: `#step-${i + 1}`, 'aria-label': `Step ${i + 1}: ${s.title}` }, i + 1)
      : h('span', { class: `stop ${who[i]}`, style }, i + 1);
  });
  const line = h('div', { class: 'line', style: columns },
    svg('svg', { viewBox: `0 0 ${steps.length} 2`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: 0.6, y2: 1.4 },
        svg('stop', { offset: 0, class: 'to-agent' }), svg('stop', { offset: 1, class: 'to-you' })),
      svg('path', { d: curve.join(''), stroke: `url(#${id})`, 'vector-effect': 'non-scaling-stroke' })),
    stops);
  if (mini) return h('div', { class: 'track mini', role: 'img', 'aria-label': handover(steps) }, line);
  return h('div', { class: 'track' },
    h('div', { class: 'lanes' }, h('span', {}, 'Agent'), h('span', {}, 'You')), line,
    h('div', { class: 'names', 'aria-hidden': 'true', style: columns }, steps.map((s) => h('span', {}, s.title))));
}

export function handover(steps) {
  const count = steps.filter((s) => s.who === 'agent').length;
  const shared = steps.filter((s) => s.who === 'both').length;
  const total = `${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`;
  if (!count && !shared) return `${total}, all done by you`;
  return `${total}, ${[count && `${count} for an agent`, shared && `${shared} shared`].filter(Boolean).join(', ')}`;
}
