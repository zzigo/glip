// The one official collection of signs: zzigo/dispomat (an Obsidian vault, one manifest). glip shows it and keeps no list of its own.
//
// GLIP_DISPOMAT  a local vault to read instead of GitHub, for work in progress (e.g. ../../../dispomat)
//
// The last collection read from GitHub is kept in data/status/dispomat.json, so the page stands when GitHub does not answer.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '$env/dynamic/private';
import type { Dispomat, Technique } from '$lib/dispomat/types';

const REMOTE = 'https://raw.githubusercontent.com/zzigo/dispomat/HEAD';
const KEPT = path.join(path.resolve(env.GLIP_STATUS || path.join(process.cwd(), '../../data/status')), 'dispomat.json');
const FRESH = 10 * 60_000;

/** What a note may carry beside its text, and how it is served. */
export const MEDIA: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', ogg: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac' };

let last: { at: number; value: Dispomat } | undefined, asking: Promise<Dispomat | null> | undefined;

const ask = async (name: string) => {
	const r = await fetch(`${REMOTE}/${name}`, { signal: AbortSignal.timeout(6000) });
	if (!r.ok) throw new Error(`${name}: ${r.status}`);
	return r.json();
};

/** _local/media/<folder>/ of a local vault: films and sounds that wait for their rights, shown to the composer only. A file belongs to the longest key it begins with. */
async function waiting(local: string, techniques: Technique[]) {
	const media = path.join(local, '_local/media');
	for (const folder of await fs.readdir(media).catch(() => [] as string[])) {
		const own = techniques.filter((t) => t.id.startsWith(folder + '/')).sort((a, b) => b.key.length - a.key.length);
		if (own.length) for (const file of (await fs.readdir(path.join(media, folder)).catch(() => [] as string[])).sort()) {
			const name = file.replace(/\.\w+$/, ''), t = MEDIA[file.split('.').pop()!.toLowerCase()] && own.find((x) => name === x.key || name.startsWith(x.key + '-'));
			if (t) (t.pending ??= []).push(`${folder}/${file}`);
		}
	}
}

async function read(): Promise<Dispomat | null> {
	const local = env.GLIP_DISPOMAT;
	if (local) {
		const own = async (name: string) => JSON.parse(await fs.readFile(path.join(local, name), 'utf8'));
		const manifest = await own('manifest.json');
		await waiting(local, manifest.techniques);
		return { ...manifest, previews: await own('previews.json').catch(() => ({})), from: 'local' };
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
