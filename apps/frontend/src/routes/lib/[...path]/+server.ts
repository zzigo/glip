// Serves the sample library in development. On the VPS, Caddy answers /lib/* from /opt/glip/lib first.
import { error } from '@sveltejs/kit';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

const LIB = path.resolve(env.GLIP_LIB || path.join(process.cwd(), '../../lib'));
const TYPES: Record<string, string> = { ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', json: 'application/json', md: 'text/markdown; charset=utf-8' };

export const GET: RequestHandler = async ({ params }) => {
	const file = path.resolve(LIB, params.path);
	if (!file.startsWith(LIB + path.sep)) throw error(404);
	const type = TYPES[file.split('.').pop()!.toLowerCase()];
	if (!type) throw error(404);
	const body = await fs.readFile(file).catch(() => null);
	if (!body) throw error(404);
	return new Response(body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=3600' } });
};
