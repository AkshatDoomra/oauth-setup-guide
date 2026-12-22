// Decides which pages may be used as evidence and which count as the provider speaking.

// Anyone can publish on these, so being on the provider's domain does not make a page official.
// Matched exactly, because subdomains such as docs.github.com are the provider's own.
const USER_CONTENT_HOSTS = new Set([
  'github.com', 'gist.github.com', 'gitlab.com', 'docs.google.com', 'drive.google.com',
  'groups.google.com', 'sites.google.com', 'www.reddit.com', 'stackoverflow.com', 'www.youtube.com',
]);
const USER_CONTENT_DOMAINS = ['github.io', 'gitlab.io', 'notion.site', 'medium.com', 'dev.to'];
const FREE_HOSTING = [
  'vercel.app', 'netlify.app', 'pages.dev', 'onrender.com', 'railway.app', 'fly.dev', 'web.app',
  'herokuapp.com', 'workers.dev', 'lovable.app', 'replit.app', 'surge.sh',
];
const under = (host, domains) => domains.some((d) => host === d || host.endsWith(`.${d}`));

// Versioned docs for old self-hosted releases describe screens that no longer exist.
const OUTDATED = /\/enterprise(-server@|\/)\d/i;
// Other generated OAuth guides are not evidence: using them would repeat their mistakes as facts.
const OTHER_GUIDES = /oauth[\s-]?(readiness|scout|pathfinder|field[\s-]?guide|setup[\s-]?guides?|atlas|navigator)/i;

export const isUserContent = (host) => USER_CONTENT_HOSTS.has(host) || under(host, USER_CONTENT_DOMAINS);

export function isOfficial(url, domains) {
  const host = new URL(url).hostname;
  if (isUserContent(host)) return false;
  if (/^[a-z-]*(community|forum|forums|discuss)\./.test(host)) return false;
  return under(host, domains);
}

export function isUsable({ url, title = '' }) {
  if (!URL.canParse(url) || new URL(url).username) return false;
  const host = new URL(url).hostname;
  if (isUserContent(host)) return false;
  return !under(host, FREE_HOSTING) && !OUTDATED.test(url) && !OTHER_GUIDES.test(`${url} ${title}`);
}

// Some docs sites put the page itself in the query, so only language and tracking values are ignored.
const LOCALE = /^\/(?!en\b)[a-z]{2}(-[a-z]{2})?\//i;
function pageKey(url) {
  const u = new URL(url);
  for (const name of [...u.searchParams.keys()]) {
    if (/^(hl|lang|locale|ref|from|utm_.*|amp.*)$/.test(name)) u.searchParams.delete(name);
  }
  const path = u.pathname.replace(/(\.md)?(\.txt)?\/?$/, '').replace(/\/intl\/[a-z-]+/, '').replace(/^\/en\//, '/').replace(LOCALE, '/');
  return `${u.hostname}${path}?${u.searchParams}`;
}

// The same article often lives at several addresses. Two pages sharing most of their long lines are one.
export function dropRepeats(pages) {
  const kept = [];
  for (const page of pages) {
    const lines = new Set(page.content.split('\n').map((l) => l.replace(/[^a-z0-9 ]/gi, '').trim()).filter((l) => l.length > 40));
    const same = kept.some((k) => {
      const shared = [...lines].filter((l) => k.lines.has(l)).length;
      return shared > 2 && shared / Math.min(lines.size, k.lines.size) > 0.6;
    });
    if (!same) kept.push({ page, lines });
  }
  return kept.map((k) => k.page);
}

const REGION = /\/(?!en-)[a-z]{2}-[a-z]{2}\//i; // such as /ja-jp/, wherever it is in the path
export const isTranslated = (url) => LOCALE.test(new URL(url).pathname) || REGION.test(new URL(url).pathname) || /[?&]hl=(?!en)/.test(url);

// Keeps the first copy of each page, choosing an English one when there is a choice.
export const uniqueByUrl = (items) => {
  const seen = new Set();
  const ordered = [...items.filter((i) => !isTranslated(i.url)), ...items.filter((i) => isTranslated(i.url))];
  return ordered.filter(({ url }) => {
    const key = pageKey(url);
    return !seen.has(key) && seen.add(key);
  });
};
