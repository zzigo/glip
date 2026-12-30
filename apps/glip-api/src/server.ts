/**
 * glip-api: Logto sign-in and sessions for glip.zztt.org.
 * Same Logto tenant and same `syno` database as syno-api, so one account works on both sites.
 * The browser only ever holds an opaque host-only cookie `glip_session`.
 */
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {randomBytes, createHash} from 'node:crypto';
import pg from 'pg';
import * as oidc from 'openid-client';
import {roleFor, podsFor, isPrivatePod, safeReturn, parseCookies, cookie, type Role} from './access.ts';

const env = (key: string) => { const v = process.env[key]; if (!v) throw new Error(`glip-api: ${key} is not set (see README).`); return v; };
const PORT = Number(process.env.PORT ?? 4392);
const ORIGIN = env('PUBLIC_ORIGIN').replace(/\/$/, '');
const SECURE = ORIGIN.startsWith('https://');
const SYSOP = process.env.SYNO_SYSOP_SUB;
const SESSION_DAYS = 30;

const db = new pg.Pool({connectionString: env('DATABASE_URL')});
const config = await oidc.discovery(new URL(env('LOGTO_ISSUER_URL')), env('LOGTO_GLIP_CLIENT_ID'), env('LOGTO_GLIP_CLIENT_SECRET'));
const redirectUri = `${ORIGIN}/auth/callback`;

const hash = (id: string) => createHash('sha256').update(id).digest('hex');
const audit = (actor: number | null, action: string, target?: string, detail?: object) =>
  db.query('INSERT INTO audit_log (actor_id, action, target, detail) VALUES ($1, $2, $3, $4)', [actor, action, target ?? null, detail ?? null]);

interface Me {id: number; name: string | null; email: string | null; avatar: string | null; role: Role; pods: string[]}

/** The signed-in person behind a request, or null; blocked people and expired sessions are nobody. */
async function me(req: IncomingMessage): Promise<Me | null> {
  const id = parseCookies(req.headers.cookie).glip_session;
  if (!id) return null;
  const {rows} = await db.query(
    `SELECT u.id, u.logto_sub, u.name, u.email, u.avatar_url, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id_hash = $1 AND s.expires_at > now() AND u.status = 'active'`, [hash(id)]);
  if (!rows[0]) return null;
  const u = rows[0], role = roleFor(u.logto_sub, u.role, SYSOP);
  const grants = (await db.query('SELECT pod, expires_at FROM pod_grants WHERE user_id = $1', [u.id])).rows.map(g => ({pod: g.pod, expiresAt: g.expires_at}));
  return {id: u.id, name: u.name, email: u.email, avatar: u.avatar_url, role, pods: podsFor(role, grants)};
}

const send = (res: ServerResponse, status: number, body?: unknown, headers: Record<string, string | string[]> = {}) => {
  res.writeHead(status, {'Cache-Control': 'private, no-store', ...(body === undefined ? {} : {'Content-Type': 'application/json'}), ...headers});
  res.end(body === undefined ? undefined : JSON.stringify(body));
};
const redirect = (res: ServerResponse, to: string, cookies: string[] = []) => send(res, 302, undefined, {Location: to, 'Set-Cookie': cookies});

async function route(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', ORIGIN);

  if (req.method === 'GET' && url.pathname === '/auth/sign-in') {
    const verifier = oidc.randomPKCECodeVerifier(), state = oidc.randomState();
    const to = oidc.buildAuthorizationUrl(config, {
      redirect_uri: redirectUri, scope: 'openid profile email', state,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
    });
    const pending = Buffer.from(JSON.stringify({verifier, state, ret: safeReturn(url.searchParams.get('return'))})).toString('base64url');
    return redirect(res, to.href, [cookie('glip_auth', pending, {maxAge: 600, path: '/auth', secure: SECURE})]);
  }

  if (req.method === 'GET' && url.pathname === '/auth/callback') {
    const raw = parseCookies(req.headers.cookie).glip_auth;
    if (!raw) return redirect(res, '/status?auth=expired');
    const pending = JSON.parse(Buffer.from(raw, 'base64url').toString()) as {verifier: string; state: string; ret: string};
    const clear = cookie('glip_auth', '', {maxAge: 0, path: '/auth', secure: SECURE});
    let claims: oidc.UserInfoResponse;
    try {
      const tokens = await oidc.authorizationCodeGrant(config, url, {pkceCodeVerifier: pending.verifier, expectedState: pending.state});
      const sub = tokens.claims()!.sub;
      claims = await oidc.fetchUserInfo(config, tokens.access_token, sub);
    } catch (error) {
      console.error('[glip-api] sign-in failed:', (error as Error).message);
      return redirect(res, '/status?auth=failed', [clear]);
    }
    const {rows: [user]} = await db.query(
      `INSERT INTO users (logto_sub, email, name, avatar_url) VALUES ($1, $2, $3, $4)
       ON CONFLICT (logto_sub) DO UPDATE SET email = $2, name = $3, avatar_url = $4, last_seen_at = now()
       RETURNING id, status, role`,
      [claims.sub, claims.email ?? null, (claims.name ?? claims.username ?? null) as string | null, (claims.picture ?? null) as string | null]);
    if (user.status !== 'active') { await audit(user.id, 'glip_sign_in_refused'); return redirect(res, '/status?auth=blocked', [clear]); }
    const stored = roleFor(claims.sub, user.role, SYSOP) === 'sysop' ? 'sysop' : user.role === 'sysop' ? 'user' : user.role;
    if (stored !== user.role) await db.query('UPDATE users SET role = $2 WHERE id = $1', [user.id, stored]);
    const id = randomBytes(32).toString('base64url');
    await db.query(`INSERT INTO sessions (id_hash, user_id, expires_at, user_agent) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days', $3)`,
      [hash(id), user.id, req.headers['user-agent']?.slice(0, 200) ?? null]);
    await audit(user.id, 'glip_sign_in');
    return redirect(res, pending.ret, [clear, cookie('glip_session', id, {maxAge: SESSION_DAYS * 86400, secure: SECURE})]);
  }

  if (req.method === 'POST' && url.pathname === '/auth/sign-out') {
    const id = parseCookies(req.headers.cookie).glip_session, who = await me(req);
    if (id) await db.query('DELETE FROM sessions WHERE id_hash = $1', [hash(id)]);
    if (who) await audit(who.id, 'glip_sign_out');
    const end = oidc.buildEndSessionUrl(config, {post_logout_redirect_uri: `${ORIGIN}/status`});
    return redirect(res, end.href, [cookie('glip_session', '', {maxAge: 0, secure: SECURE})]);
  }

  if (req.method === 'GET' && url.pathname === '/auth/me') {
    const who = await me(req);
    return send(res, 200, who ? {user: {name: who.name, email: who.email, avatar: who.avatar, role: who.role}, pods: who.pods} : {user: null, pods: []});
  }

  // Caddy forward_auth for the private timpani bank: 200 lets the file through.
  if (req.method === 'GET' && url.pathname === '/auth/check') {
    const pod = url.searchParams.get('pod') ?? '';
    if (!isPrivatePod(pod)) return send(res, 404);
    const who = await me(req);
    return send(res, !who ? 401 : who.pods.includes(pod) ? 200 : 403);
  }

  send(res, 404, {error: 'not found'});
}

createServer((req, res) => {
  route(req, res).catch(error => { console.error('[glip-api]', error); if (!res.headersSent) send(res, 500, {error: 'server error'}); });
}).listen(PORT, '127.0.0.1', () => console.log(`[glip-api] ${ORIGIN} · listening on 127.0.0.1:${PORT}`));
