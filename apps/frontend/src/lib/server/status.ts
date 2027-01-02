// What glip holds right now: sample libraries on disk, techniques, the syNo snapshot and annotations.
// Read from the filesystem on each request (the library is small); nothing here is hand-maintained.
//
// GLIP_LIB      sample library root, default <repo>/lib   (VPS: /opt/glip/lib)
// GLIP_STATUS   snapshots from scripts/*.mts, default <repo>/data/status

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '$env/dynamic/private';

const LIB = path.resolve(env.GLIP_LIB || path.join(process.cwd(), '../../lib'));
const STATUS = path.resolve(env.GLIP_STATUS || path.join(process.cwd(), '../../data/status'));
const AUDIO = new Set(['ogg', 'mp3', 'wav', 'flac', 'opus', 'm4a']);

export type Library = {
	path: string; name: string; instrument: string; technique: string; author: string | null;
	kind: string; files: number; bytes: number; formats: Record<string, number>; entries: number | null;
	syno: string[];
};

async function walk(dir: string): Promise<string[]> {
	const out: string[] = [];
	for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
		if (e.name.startsWith('.') || e.name === 'node_modules') continue;
		const p = path.join(dir, e.name);
		if (e.isDirectory()) out.push(...(await walk(p)));
		else out.push(p);
	}
	return out;
}

const readJson = async (p: string) => JSON.parse(await fs.readFile(p, 'utf8'));

/** Every folder that carries a manifest is one library; its audio is every audio file below it. */
async function libraries(synoBases: Map<string, string[]>): Promise<Library[]> {
	const files = await walk(LIB);
	const manifests = files.filter((f) => /(^|\/)(instrument|strudel|multiphonics|tamtam)\.json$/.test(f));
	const dirs = [...new Set(manifests.map((m) => path.dirname(m)))].sort();
	const libs: Library[] = [];
	for (const dir of dirs) {
		const own = manifests.filter((m) => path.dirname(m) === dir);
		const audio = files.filter((f) => f.startsWith(dir + '/') && AUDIO.has(f.split('.').pop()!.toLowerCase()));
		const formats: Record<string, number> = {};
		let bytes = 0;
		for (const f of audio) {
			const ext = f.split('.').pop()!.toLowerCase();
			formats[ext] = (formats[ext] ?? 0) + 1;
			bytes += (await fs.stat(f)).size;
		}
		const rel = path.relative(LIB, dir);
		const parts = rel.split('/');
		let instrument = parts[0], technique = 'ordinario', author: string | null = null, kind = 'strudel', entries: number | null = null;
		const mph = own.find((m) => m.endsWith('multiphonics.json'));
		const tt = own.find((m) => m.endsWith('tamtam.json'));
		let synoNames = synoBases.get(parts.at(-1)!) ?? [];
		if (mph) {
			const m = await readJson(mph);
			[instrument, technique, author, kind, entries] = [parts[0], m.technique, m.author, 'multiphonics', m.count];
		} else if (tt) {
			const m = await readJson(tt);
			[instrument, technique, author, kind, entries] = [m.instrument ?? parts[0], m.technique, m.author, 'tamtam', m.count];
			synoNames = ['tamtam', 'tamtamM'];
		} else if (own.some((m) => m.endsWith('instrument.json'))) {
			const m = await readJson(own.find((x) => x.endsWith('instrument.json'))!);
			kind = 'instrument';
			entries = Object.keys(m).filter((k) => !k.startsWith('_')).length;
			technique = (m._syno?.facets && Object.keys(m._syno.facets).join(' · ')) || 'banks';
		} else {
			const m = await readJson(own[0]);
			entries = Object.keys(m).filter((k) => !k.startsWith('_')).length;
		}
		const name = parts.at(-1)!;
		libs.push({ path: rel, name, instrument, technique, author, kind, files: audio.length, bytes, formats, entries, syno: synoNames });
	}
	return libs;
}

export async function status() {
	const syno = await readJson(path.join(STATUS, 'syno.json')).catch(() => null);
	// syNo names its sample service by library: _base "/samples/lib/piano/" is glip's lib/…/piano.
	const synoBases = new Map<string, string[]>();
	for (const s of syno?.samples ?? []) {
		const lib = String(s.base ?? '').split('/').filter(Boolean).pop();
		if (lib) synoBases.set(lib, [s.name, ...s.aliases]);
	}
	const libs = await libraries(synoBases);
	const annotations = (await fs.readdir(path.resolve(env.GLIP_NOTES_DIR || path.join(process.cwd(), '../../data/annotations'))).catch(() => []))
		.filter((f) => f.endsWith('.json')).length;
	return {
		generated: new Date().toISOString(),
		lib: LIB,
		libraries: libs,
		totals: { files: libs.reduce((a, l) => a + l.files, 0), bytes: libs.reduce((a, l) => a + l.bytes, 0) },
		annotations,
		syno
	};
}
