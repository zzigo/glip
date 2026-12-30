/** Signed-in person on glip.zztt.org, from glip-api's /auth/me. Localhost has no account service. */

export type AccountUser = {name: string | null; email: string | null; avatar: string | null; role: string};
export type Account = {user: AccountUser | null; pods: string[]};

export const localHost = () => typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1');

export const signInUrl = (ret = '/status') => `/auth/sign-in?return=${encodeURIComponent(ret)}`;

export async function readAccount(): Promise<Account> {
	if (localHost()) return {user: null, pods: []};
	try {
		const response = await fetch('/auth/me', {credentials: 'same-origin', headers: {Accept: 'application/json'}});
		if (!response.ok) return {user: null, pods: []};
		return await response.json() as Account;
	} catch {
		return {user: null, pods: []};
	}
}
