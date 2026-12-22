// Hands-on check of a real GitHub OAuth app: sign in, exchange the code, make one API call, revoke.
// Reads GITHUB_TEST_CLIENT_ID and GITHUB_TEST_CLIENT_SECRET from .env. Never prints secrets or tokens.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

process.loadEnvFile('.env');
const id = process.env.GITHUB_TEST_CLIENT_ID;
const secret = process.env.GITHUB_TEST_CLIENT_SECRET;
if (!id || !secret) {
  console.error('Add GITHUB_TEST_CLIENT_ID and GITHUB_TEST_CLIENT_SECRET to .env first.');
  process.exit(1);
}

const redirect_uri = 'http://localhost:3001/callback';
const state = randomBytes(16).toString('hex');
const verifier = randomBytes(32).toString('base64url');
const authorizeUrl = `https://github.com/login/oauth/authorize?${new URLSearchParams({
  client_id: id,
  redirect_uri,
  state,
  scope: 'read:user',
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
})}`;

async function finish(params) {
  if (params.get('state') !== state) throw new Error('state did not match');
  if (params.get('error')) throw new Error(`GitHub returned ${params.get('error')}`);
  const token = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: id, client_secret: secret, code: params.get('code'), redirect_uri, code_verifier: verifier,
    }),
  }).then((r) => r.json());
  if (!token.access_token) throw new Error(`token exchange failed: ${token.error}`);
  console.log(`Token exchange worked. Type: ${token.token_type}. Scope: ${token.scope || 'none'}.`);
  console.log(token.expires_in ? `Token expires in ${token.expires_in} seconds.` : 'GitHub gave no expiry time.');

  const user = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token.access_token}`, 'User-Agent': 'oauth-setup-guide' },
  });
  console.log(`API call to /user returned HTTP ${user.status}.`);

  const revoked = await fetch(`https://api.github.com/applications/${id}/token`, {
    method: 'DELETE',
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`,
      'User-Agent': 'oauth-setup-guide',
    },
    body: JSON.stringify({ access_token: token.access_token }),
  });
  console.log(`Test token revoked: HTTP ${revoked.status}.`);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, redirect_uri);
  if (url.pathname === '/') return res.writeHead(302, { Location: authorizeUrl }).end();
  if (url.pathname !== '/callback') return res.writeHead(404).end();
  try {
    await finish(url.searchParams);
    res.end('Test finished. You can close this page.');
  } catch (e) {
    console.error('Test failed:', e.message);
    process.exitCode = 1;
    res.end('Test failed. See the terminal.');
  }
  server.close();
});
server.listen(3001, '127.0.0.1', () => console.log('Open http://localhost:3001 to start the sign-in.'));
