// Hands-on check of a real Google OAuth client with a restricted Gmail scope: sign in, exchange the
// code, make one read-only Gmail call, revoke. Reads GOOGLE_TEST_CLIENT_ID and
// GOOGLE_TEST_CLIENT_SECRET from .env. Never prints secrets, tokens or mailbox contents.
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

process.loadEnvFile('.env');
const id = process.env.GOOGLE_TEST_CLIENT_ID;
const secret = process.env.GOOGLE_TEST_CLIENT_SECRET;
if (!id || !secret) {
  console.error('Add GOOGLE_TEST_CLIENT_ID and GOOGLE_TEST_CLIENT_SECRET to .env first.');
  process.exit(1);
}

const redirect_uri = 'http://localhost:3001/callback';
const state = randomBytes(16).toString('hex');
const verifier = randomBytes(32).toString('base64url');
const authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
  client_id: id,
  redirect_uri,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/gmail.readonly',
  access_type: 'offline',
  prompt: 'consent',
  state,
  code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  code_challenge_method: 'S256',
})}`;

const form = (url, fields) =>
  fetch(url, { method: 'POST', body: new URLSearchParams(fields) });

async function finish(params) {
  if (params.get('state') !== state) throw new Error('state did not match');
  if (params.get('error')) throw new Error(`Google returned ${params.get('error')}`);
  const token = await form('https://oauth2.googleapis.com/token', {
    client_id: id, client_secret: secret, code: params.get('code'), redirect_uri,
    code_verifier: verifier, grant_type: 'authorization_code',
  }).then((r) => r.json());
  if (!token.access_token) throw new Error(`token exchange failed: ${token.error} ${token.error_description || ''}`);
  console.log(`Token exchange worked. Scope: ${token.scope}. Expires in ${token.expires_in} seconds.`);
  console.log(`Refresh token received: ${token.refresh_token ? 'yes' : 'no'}.`);
  if (token.refresh_token_expires_in) {
    console.log(`Refresh token expires in ${token.refresh_token_expires_in} seconds.`);
  }
  try {
    const profile = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    console.log(`Gmail profile call returned HTTP ${profile.status}.`);
    if (!profile.ok) console.log(`Reason: ${(await profile.json()).error?.message}`);
  } finally {
    const revoked = await form('https://oauth2.googleapis.com/revoke', { token: token.access_token });
    console.log(`Test token revoked: HTTP ${revoked.status}.`);
  }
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
