// Serves binary 3D assets (e.g. 00-body/hands-rig.glb) from GLIP_DISPOMAT (local) or zzigo/dispomat on GitHub.
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RequestHandler } from './$types';

const REMOTE = 'https://raw.githubusercontent.com/zzigo/dispomat/HEAD';
const HERE = path.dirname(fileURLToPath(import.meta.url));

export const GET: RequestHandler = async ({ url }) => {
	const rel = url.searchParams.get('path')?.trim() ?? '';
	if (!/^\d\d-[\w-]+\/[\w-]+\.glb$/i.test(rel)) throw error(400, 'Invalid GLB asset path.');

	const localCandidates = [
		env.GLIP_DISPOMAT,
		path.resolve(process.cwd(), '../../../dispomat'),
		path.resolve(process.cwd(), '../dispomat'),
		path.resolve(HERE, '../../../../../../../../dispomat'),
	].filter((v): v is string => Boolean(v));

	for (const base of localCandidates) {
		const resolvedBase = path.resolve(base);
		const abs = path.resolve(resolvedBase, rel);
		if (!abs.startsWith(resolvedBase + path.sep)) continue;
		try {
			const bytes = await fs.readFile(abs);
			return new Response(new Uint8Array(bytes), {
				headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'no-cache' },
			});
		} catch { /* try next candidate */ }
	}

	try {
		const r = await fetch(`${REMOTE}/${rel}`, { signal: AbortSignal.timeout(8000) });
		if (!r.ok) throw error(r.status, 'Asset not found on GitHub dispomat.');
		return new Response(new Uint8Array(await r.arrayBuffer()), {
			headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=600' },
		});
	} catch (e) {
		throw error(404, `Asset ${rel} not found locally or on GitHub: ${e instanceof Error ? e.message : String(e)}`);
	}
};
