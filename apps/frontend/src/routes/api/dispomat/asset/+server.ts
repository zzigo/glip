// Serves binary 3D assets (e.g. 00-body/hands-rig.glb) from GLIP_DISPOMAT (local) or zzigo/dispomat on GitHub.
import { error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { RequestHandler } from './$types';

const REMOTE = 'https://raw.githubusercontent.com/zzigo/dispomat/HEAD';

export const GET: RequestHandler = async ({ url }) => {
	const rel = url.searchParams.get('path')?.trim() ?? '';
	if (!/^\d\d-[\w-]+\/[\w-]+\.glb$/i.test(rel)) throw error(400, 'Invalid GLB asset path.');

	const local = env.GLIP_DISPOMAT;
	if (local) {
		const abs = path.resolve(local, rel);
		if (!abs.startsWith(path.resolve(local) + path.sep)) throw error(400, 'Path escapes vault.');
		try {
			const bytes = await fs.readFile(abs);
			return new Response(bytes, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'no-cache' } });
		} catch {
			throw error(404, 'Asset not found in local dispomat.');
		}
	}

	const r = await fetch(`${REMOTE}/${rel}`, { signal: AbortSignal.timeout(8000) });
	if (!r.ok) throw error(r.status, 'Asset not found on GitHub dispomat.');
	return new Response(await r.arrayBuffer(), { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=600' } });
};
