// Build elements with text nodes only, so text from the web can never run as code.
function fill(node, attrs, children) {
  for (const [key, value] of Object.entries(attrs)) if (value || value === 0) node.setAttribute(key, value);
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return node;
}
export const h = (tag, attrs = {}, ...children) => fill(document.createElement(tag), attrs, children);
export const svg = (tag, attrs = {}, ...children) =>
  fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, children);

export const isWeb = (url) => /^https?:\/\//i.test(url);
export const link = (url, text, cls) =>
  isWeb(url) ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', class: cls }, text) : text;

const ICONS = {
  arrow: 'M5 12h14M13 6l6 6-6 6', out: 'M7 17 17 7M9 7h8v8', check: 'm5 12.5 4.5 4.5L19 7.5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  spark: 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20c.8-3.6 3.500-5 7-5s6.200 1.400 7 5',
};
export const icon = (name) => svg('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] }));

// A real logo when the icon set has one, otherwise the app's first letter.
export function logo(name) {
  const tile = h('span', { class: 'logo', 'aria-hidden': 'true' }, name.trim()[0]?.toUpperCase());
  const file = name.toLowerCase().replace(/\.(com|app|io|so|dev)$/, '').replace(/[^a-z0-9]/g, '');
  const img = new Image();
  img.alt = '';
  img.onload = () => tile.replaceChildren(img);
  img.src = `https://cdn.jsdelivr.net/npm/simple-icons@13.21.0/icons/${file}.svg`;
  return tile;
}

const LEVELS = { easy: 1, medium: 2, hard: 3 };
export const difficulty = (level) =>
  h('span', { class: 'level' },
    h('span', { class: 'bars', 'aria-hidden': 'true' }, [1, 2, 3].map((n) => h('i', { class: n <= (LEVELS[level] || 0) && 'on' }))),
    LEVELS[level] ? level[0].toUpperCase() + level.slice(1) : 'Not known');

// "6 weeks for X; 10 days for Y" reads better as a headline and a smaller line.
export function headline(text) {
  const cut = text.match(/^(.{12,}?)(?:;|\.(?=\s)|:(?=\s))\s*(.+)$/s);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  return cut ? [h('p', { class: 'big' }, cut[1]), h('p', { class: 'rest' }, cap(cut[2]))] : h('p', { class: 'big' }, text.replace(/\.$/, ''));
}

export const confidenceBar = (counts) =>
  h('div', { class: 'bar', 'aria-hidden': 'true' }, counts.map(([label, n]) => h('i', { class: label, style: `flex-grow:${n}` })));
