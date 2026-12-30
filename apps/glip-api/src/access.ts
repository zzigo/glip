/** Roles, private pods and cookies: pure, so they are tested without a database or Logto. */

export type Role = 'sysop' | 'admin' | 'user';

/** Same grants as syno-api: SCO opens the private timpani recordings. */
export const PRIVATE_PODS = ['sco', 'edu-untref'] as const;
export type PrivatePod = typeof PRIVATE_PODS[number];
export const isPrivatePod = (pod: string): pod is PrivatePod => (PRIVATE_PODS as readonly string[]).includes(pod);

/** The sysop is exactly the configured Logto subject: never granted, never revoked, never demoted. */
export function roleFor(sub: string, stored: string | undefined, sysopSub: string | undefined): Role {
  if (sysopSub && sub === sysopSub) return 'sysop';
  return stored === 'admin' ? 'admin' : 'user';
}

export interface Grant {pod: string; expiresAt: Date | null}

/** The private pods a person may open now: all for the sysop, otherwise unexpired grants. */
export function podsFor(role: Role, grants: Grant[], now = new Date()): PrivatePod[] {
  if (role === 'sysop') return [...PRIVATE_PODS];
  return PRIVATE_PODS.filter(pod => grants.some(g => g.pod === pod && (!g.expiresAt || g.expiresAt > now)));
}

/** A same-site path to return to after sign-in; anything else (another host, //evil) goes home. */
export const safeReturn = (value: string | null | undefined) => value && /^\/(?![/\\])/.test(value) ? value : '/status';

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0) out[part.slice(0, at).trim()] = decodeURIComponent(part.slice(at + 1).trim());
  }
  return out;
}

export function cookie(name: string, value: string, {maxAge, path = '/', secure = true}: {maxAge: number; path?: string; secure?: boolean}): string {
  return `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
