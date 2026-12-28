// The one official collection of signs: zzigo/dispomat (an Obsidian vault, one manifest). glip shows it and keeps no list of its own.
//
// GLIP_DISPOMAT  a local vault to read instead of GitHub, for work in progress (e.g. ../../../dispomat)
//
// The last collection read from GitHub is kept in data/status/dispomat.json, so the page stands when GitHub does not answer.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '$env/dynamic/private';
import type { Dispomat } from '$lib/dispomat/types';

const REMOTE = 'https://raw.githubusercontent.com/zzigo/dispomat/HEAD';
const KEPT = path.join(path.resolve(env.GLIP_STATUS || path.join(process.cwd(), '../../data/status')), 'dispomat.json');
const FRESH = 10 * 60_000;

let last: { at: number; value: Dispomat } | undefined, asking: Promise<Dispomat | null> | undefined;

const ask = async (name: string) => {
	const r = await fetch(`${REMOTE}/${name}`, { signal: AbortSignal.timeout(6000) });
	if (!r.ok) throw new Error(`${name}: ${r.status}`);
	return r.json();
};

async function read(): Promise<Dispomat | null> {
	const local = env.GLIP_DISPOMAT;
	if (local) {
		const own = async (name: string) => JSON.parse(await fs.readFile(path.join(local, name), 'utf8'));
		return { ...(await own('manifest.json')), previews: await own('previews.json').catch(() => ({})), from: 'local' };
	}
	try {
		const [manifest, previews] = await Promise.all([ask('manifest.json'), ask('previews.json').catch(() => ({}))]);
		const value: Dispomat = { ...manifest, previews, from: 'github', read: new Date().toISOString() };
		last = { at: Date.now(), value };
		await fs.writeFile(KEPT, JSON.stringify(value)).catch(() => {});
		return value;
	} catch {
		if (last) return last.value;
		return fs.readFile(KEPT, 'utf8').then((t) => ({ ...JSON.parse(t), from: 'kept' }) as Dispomat).catch(() => null);
	}
}

export async function dispomat(): Promise<Dispomat | null> {
	if (!env.GLIP_DISPOMAT && last && Date.now() - last.at < FRESH) return last.value;
	return (asking ??= read().finally(() => (asking = undefined)));
}
