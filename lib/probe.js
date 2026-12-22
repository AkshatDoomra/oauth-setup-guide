// Live checks the agent can run without any account. These are the only claims labelled "tested".
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function isPrivateAddress(ip) {
  if (ip.includes(':')) return ip === '::1' || ip === '::' || /^(fc|fd|fe80|::ffff:)/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

// URLs come from user input and model output, so only public https hosts are fetched.
export async function assertPublicUrl(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.port || u.username) throw new Error('only plain https URLs are checked');
  if (isIP(u.hostname.replace(/^\[|\]$/g, ''))) throw new Error('IP addresses are not checked');
  const addresses = await lookup(u.hostname, { all: true });
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new Error('private address');
  return u;
}

async function safeGet(url, hops = 4) {
  let current = url;
  for (let i = 0; i <= hops; i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'oauth-setup-guide/1.0', Accept: 'text/html,application/json' },
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).href;
      continue;
    }
    return { res, finalUrl: current };
  }
  throw new Error('too many redirects');
}

const hostOf = (value) => {
  try {
    return new URL(value.includes('://') ? value : `https://${value}`).hostname;
  } catch {
    return '';
  }
};

// Standard OAuth discovery documents tell us the real endpoints and supported features.
export async function probeDiscovery(hosts) {
  const paths = ['/.well-known/oauth-authorization-server', '/.well-known/openid-configuration'];
  const unique = [...new Set(hosts.map(hostOf).filter(Boolean))].slice(0, 4);
  for (const host of unique) {
    for (const path of paths) {
      try {
        const { res, finalUrl } = await safeGet(`https://${host}${path}`);
        if (!res.ok) continue;
        const d = await res.json();
        if (!d.authorization_endpoint) continue;
        const facts = [
          `authorization endpoint ${d.authorization_endpoint}`,
          d.token_endpoint && `token endpoint ${d.token_endpoint}`,
          d.registration_endpoint
            ? `advertises dynamic client registration at ${d.registration_endpoint} (not called)`
            : 'does not advertise dynamic client registration',
          d.code_challenge_methods_supported &&
            `PKCE methods: ${d.code_challenge_methods_supported.join(', ')}`,
        ].filter(Boolean);
        return [{ url: finalUrl, result: `Found OAuth discovery data: ${facts.join('; ')}.` }];
      } catch {
        // A missing or blocked discovery document is normal. Try the next one.
      }
    }
  }
  if (!unique.length) return [];
  return [
    {
      url: `https://${unique[0]}/.well-known/oauth-authorization-server`,
      result: `No OAuth discovery data found on ${unique.join(', ')}. Endpoints must be taken from the docs.`,
    },
  ];
}

export async function probePortal(url) {
  if (!url) return [];
  try {
    const { res, finalUrl } = await safeGet(url);
    res.body?.cancel();
    const loginWall = /log-?in|sign-?in|\/sessions?\b|\/auth\b/i.test(finalUrl);
    const outcome = res.ok
      ? loginWall
        ? 'redirects to a sign-in page, so a human must log in here'
        : 'loads without signing in'
      : `returned HTTP ${res.status} to an automated request`;
    return [{ url, result: `The developer portal link ${outcome}.` }];
  } catch (e) {
    return [{ url, result: `The developer portal link could not be checked (${e.message}).` }];
  }
}
