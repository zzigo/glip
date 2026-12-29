// Serves the binary files of the vault, 3D models, films and sounds, from GLIP_DISPOMAT (local) or zzigo/dispomat on GitHub.
// GitHub sends them as plain bytes; a browser needs their type, and Safari asks for a film in parts.
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA } from '$lib/server/dispomat';
import type { RequestHandler } from './$types';

const REMOTE = 'https://raw.githubusercontent.com/zzigo/dispomat/HEAD';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const TYPES: Record<string, string> = { ...MEDIA, glb: 'model/gltf-binary' };

/** The whole file, or the part the browser asks for. */
function send(bytes: Uint8Array<ArrayBuffer>, type: string, cache: string, range: string | null) {
	const headers: Record<string, string> = { 'content-type': type, 'cache-control': cache, 'accept-ranges': 'bytes' };
	const [, a, b] = range?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
	if (!a && !b) return new Response(bytes, { headers });
	const size = bytes.length, from = a ? Number(a) : Math.max(0, size - Number(b)), to = a && b ? Math.min(Number(b), size - 1) : size - 1;
	if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
	return new Response(bytes.slice(from, to + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${from}-${to}/${size}` } });
}

export const GET: RequestHandler = async ({ url, request }) => {
	const rel = url.searchParams.get('path')?.trim() ?? '', type = TYPES[rel.split('.').pop()!.toLowerCase()], range = request.headers.get('range');
	if (!type || !/^\d\d-[\w-]+\/[\w-]+\.\w+$/.test(rel)) throw error(400, 'Invalid asset path.');

	const localCandidates = [
		env.GLIP_DISPOMAT,
		env.GLIP_DISPOMAT && path.join(env.GLIP_DISPOMAT, '_local/media'),
		path.resolve(process.cwd(), '../../../dispomat'),
		path.resolve(process.cwd(), '../dispomat'),
		path.resolve(HERE, '../../../../../../../../dispomat'),
	].filter((v): v is string => Boolean(v));

	for (const base of localCandidates) {
		const resolvedBase = path.resolve(base);
		const abs = path.resolve(resolvedBase, rel);
		if (!abs.startsWith(resolvedBase + path.sep)) continue;
		const bytes = await fs.readFile(abs).catch(() => null);
		if (bytes) return send(new Uint8Array(bytes), type, 'no-cache', range);
	}

	const r = await fetch(`${REMOTE}/${rel}`, { signal: AbortSignal.timeout(15000) }).catch(() => null);
	if (!r?.ok) throw error(404, `Asset ${rel} not found locally or on GitHub.`);
	return send(new Uint8Array(await r.arrayBuffer()), type, 'public, max-age=86400', range);
};
