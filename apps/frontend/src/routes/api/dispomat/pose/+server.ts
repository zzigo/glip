// Local-only endpoint to save a pose (.pose.json + flat .svg) directly into GLIP_DISPOMAT and run build.mjs.
// Disabled whenever GLIP_DISPOMAT is not set (e.g. production reading GitHub).
import { json, error } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import type { RequestHandler } from './$types';
import { VRM_BONE_SET, compactPose, quatNorm, renderPoseSvg } from '$lib/dispomat/pose';
import type { PoseData } from '$lib/dispomat/types';

const run = promisify(execFile);

export const POST: RequestHandler = async ({ request }) => {
	const vault = env.GLIP_DISPOMAT;
	if (!vault) throw error(403, 'GLIP_DISPOMAT is not set: saving poses is available only against a local vault.');

	const body = (await request.json()) as { folder?: string; key?: string; pose?: PoseData; svg?: string; mirror?: boolean; of?: string; name?: string };
	const folder = body.folder?.trim() || '00-body';
	const key = body.key?.trim() || '';
	if (!/^\d\d-[\w-]+$/.test(folder) || !/^[a-z0-9][\w-]*$/.test(key)) throw error(400, 'Invalid folder or key.');
	if (!body.pose || typeof body.pose !== 'object') throw error(400, 'Missing pose data.');

	const clean = compactPose(body.pose);
	for (const [bone, q] of Object.entries(clean.joints)) {
		if (!VRM_BONE_SET.has(bone)) throw error(400, `Unknown VRM bone: ${bone}`);
		if (Math.abs(quatNorm(q) - 1) > 1e-3) throw error(400, `Bone ${bone} is not a unit quaternion.`);
	}

	const dir = path.resolve(vault, folder);
	const vaultAbs = path.resolve(vault);
	if (!dir.startsWith(vaultAbs + path.sep)) throw error(400, 'Path escapes vault.');

	await fs.mkdir(dir, { recursive: true });
	const customSvg = typeof body.svg === 'string' && body.svg.trim().startsWith('<svg') && !/<script|\son\w+=|<foreignObject|javascript:|(?:href|src)=["'](?!#)/i.test(body.svg) ? body.svg.trim() + '\n' : undefined;
	const svg = customSvg ?? renderPoseSvg(clean);
	await fs.writeFile(path.join(dir, `${key}.svg`), svg, 'utf8');
	if (!body.mirror) {
		await fs.writeFile(path.join(dir, `${key}.pose.json`), JSON.stringify(clean, null, 2) + '\n', 'utf8');
	}

	const mdPath = path.join(dir, `${key}.md`);
	try {
		await fs.access(mdPath);
	} catch {
		const view = clean.view?.preset ?? 'front';
		const lines = [
			'---',
			'type: technique',
			`key: ${key}`,
			...(body.of ? [`of: ${body.of}`] : []),
			`name: ${body.name?.trim() || key.replace(/-/g, ' ')}`,
			...(!body.of ? ['axis: posture', 'sign: glyph'] : []),
			...(body.mirror ? ['mirror: true'] : [`pose: ${key}.pose.json`]),
			`view: ${view}`,
			'draft: [en, es, nb, de]',
			`tags: [orq/${folder.slice(3)}]`,
			'---',
			'',
			'## en',
			'',
			`${body.name?.trim() || key.replace(/-/g, ' ')}.`,
			'',
			'## es',
			'',
			`${body.name?.trim() || key.replace(/-/g, ' ')}.`,
			'',
		];
		await fs.writeFile(mdPath, lines.join('\n'), 'utf8');
	}

	const { stdout, stderr } = await run('node', ['build.mjs'], { cwd: vaultAbs });
	return json({ ok: true, id: `${folder}/${key}`, svg, build: (stdout + stderr).trim() });
};
