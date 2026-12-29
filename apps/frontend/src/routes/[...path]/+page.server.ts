// The permalinks of the vault, by the path each folder has in the manifest: /perc, /perc/timpani, /perc/timpani/triangle.
// The legends of the scores print them, so an address that was given once keeps working: an alias or an inherited sign is sent to its own page.
import { error, redirect } from '@sveltejs/kit';
import { dispomat } from '$lib/server/dispomat';
import type { PageServerLoad } from './$types';

const WORDS: Record<string, string> = { percussion: 'perc', percusion: 'perc', timbales: 'timpani', baquetas: 'mallets' };

export const load: PageServerLoad = async ({ params }) => {
	const asked = params.path.replace(/\/+$/, ''), d = await dispomat();
	if (!d) throw error(503, 'La colección no responde.');
	const parts = asked.split('/').map((p, i, all) => (i === all.length - 1 && i > 1 ? p : (WORDS[p] ?? p))), at = parts.join('/');
	const folders = Object.entries(d.folders), byPath = new Map(folders.filter(([, f]) => f.path).map(([id, f]) => [f.path!, id]));
	const own = byPath.get(at), under = folders.filter(([, f]) => f.path?.startsWith(at + '/')).map(([id, f]) => ({ id, ...f }));
	const slim = (f: string) => d.techniques.filter((t) => t.id.startsWith(f + '/')).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
	const previews = (ids: string[]) => Object.fromEntries(ids.filter((id) => d.previews[id]).map((id) => [id, d.previews[id]]));
	if (own || under.length) {
		if (at !== asked) throw redirect(308, `/${at}`);
		const techniques = own ? slim(own) : [];
		return { at, folder: own ? { id: own, ...d.folders[own] } : null, under, techniques, tables: (d.tables ?? []).filter((t) => own && t.id.startsWith(own + '/')), previews: previews(techniques.map((t) => t.id)), technique: null, local: d.from === 'local' };
	}
	const key = parts.at(-1)!, place = parts.slice(0, -1).join('/'), home = byPath.get(place);
	if (home) {
		for (let f: string | undefined = home; f; f = d.folders[f]?.inherits) {
			const t = d.techniques.find((x) => x.id.startsWith(f + '/') && (x.key === key || x.alias?.includes(key)));
			if (!t) continue;
			const to = d.folders[f].path ? `${d.folders[f].path}/${t.key}` : null;
			if (!to) throw redirect(307, `/status#glyphs/${t.id}`);
			if (to !== asked) throw redirect(308, `/${to}`);
			const near = slim(f);
			return { at: place, folder: { id: f, ...d.folders[f] }, under: [], techniques: near, tables: [], previews: previews(near.map((x) => x.id)), technique: t, local: d.from === 'local' };
		}
	}
	throw error(404, 'No hay nada con esa dirección.');
};
