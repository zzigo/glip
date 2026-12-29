<script lang="ts">
	// The Glyphs section of /status: the vault zzigo/dispomat as it is, by instrument, axis and family of instances.
	import { onMount } from 'svelte';
	import type { Dispomat, Lang, Technique } from './types';
	import PoseEditor from './PoseEditor.svelte';

	let { d }: { d: Dispomat } = $props();

	const LANGS: Lang[] = ['es', 'en', 'nb', 'de'];
	let lang = $state<Lang>('es'), folder = $state(''), axis = $state(''), query = $state(''), inherited = $state(true), drafts = $state(false), open = $state<string | null>(null), copied = $state('');
	let poser = $state<{ folder: string; key: string; pose?: Technique['pose'] } | null>(null);
	const byId = $derived(new Map(d.techniques.map((t) => [t.id, t])));
	const place = (t: { id: string }) => t.id.slice(0, t.id.indexOf('/'));
	const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
	const folderName = (f: string) => (lang === 'en' ? undefined : d.folders[f]?.names?.[lang]) ?? d.folders[f]?.instrument ?? f;

	/** What an instrument reads, the nearest first: 09-tu, 00-brass, 00-orq. A name found nearer hides the same name farther away, as in SCO. */
	const chain = (f: string) => {
		const out: string[] = [];
		for (let at: string | undefined = f; at && d.folders[at] && !out.includes(at); at = d.folders[at].inherits) out.push(at);
		return out;
	};
	const reads = $derived.by(() => {
		if (!folder) return d.techniques;
		const taken = new Set<string>(), out: Technique[] = [];
		for (const f of inherited ? chain(folder) : [folder])
			for (const t of d.techniques) if (place(t) === f && !taken.has(t.key)) { taken.add(t.key); out.push(t); }
		return out;
	});
	const words = (t: Technique) => [t.id, t.name, t.term, t.axis, t.print, t.syno, t.glyph?.code, ...(t.alias ?? []), ...list(t.sco), ...Object.values(t.text)].join(' ').toLowerCase();
	const found = $derived.by(() => {
		const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
		return reads.filter((t) => (!drafts || t.draft?.includes(lang)) && q.every((w) => words(t).includes(w)));
	});
	const axisOf = (t: Technique) => t.axis ?? '—';
	const axes = $derived([...found.reduce((m, t) => m.set(axisOf(t), (m.get(axisOf(t)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => a[0].localeCompare(b[0])));
	const shown = $derived(axis ? found.filter((t) => axisOf(t) === axis) : found);
	const groups = $derived((folder ? chain(folder) : Object.keys(d.folders))
		.map((f) => ({ f, own: shown.filter((t) => place(t) === f).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.key.localeCompare(b.key)) }))
		.filter((g) => g.own.length));
	const counts = $derived(d.techniques.reduce((m, t) => m.set(place(t), (m.get(place(t)) ?? 0) + 1), new Map<string, number>()));

	/** The sign at the root of a family; every note with the same root is a version of it. */
	const root = (t: Technique) => {
		let at = t;
		for (const been = new Set<string>(); at.of && byId.has(at.of) && !been.has(at.id); at = byId.get(at.of)!) been.add(at.id);
		return at.id;
	};
	const kin = (t: Technique) => d.techniques.filter((x) => root(x) === root(t));

	// Sonova UC: the vault holds the code of a sign and not its outline; glip draws it from its own licensed palette.
	type Outline = { cp: string; d: string; box: number[] };
	let sonova = $state<Record<string, Outline>>({});
	onMount(async () => {
		const at = decodeURIComponent(location.hash).match(/^#glyphs\/(.+)$/)?.[1];
		if (at && byId.has(at)) { open = at; document.getElementById('glyphs')?.scrollIntoView(); }
		const r = await fetch('/media/sonova-palette/palette.json').catch(() => null);
		if (!r?.ok) return;
		const palette: { groups: { glyphs: Outline[] }[] } = await r.json();
		sonova = Object.fromEntries(palette.groups.flatMap((g) => g.glyphs).map((g) => [g.cp.replace(/^U\+/, ''), g]));
	});
	const src = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
	const pictures = (t: Technique) => t.symbols?.map((s) => s.svg) ?? (d.previews[t.id] ? [d.previews[t.id]] : []);
	const legend = (t: Technique) => `!legend[ @zzigo/dispomat ${t.id} ]`;
	async function copy(text: string) { await navigator.clipboard.writeText(text); copied = text; setTimeout(() => (copied = ''), 1200); }
	const show = (id: string) => { folder = ''; axis = ''; query = ''; drafts = false; open = id; };
	const totals = $derived({ drawn: d.techniques.filter((t) => t.symbols || t.glyph || t.print || d.previews[t.id]).length, instances: d.techniques.filter((t) => t.of).length, drafts: d.techniques.filter((t) => t.draft?.includes(lang)).length });
</script>

{#snippet picture(t: Technique, all = false)}
	{@const own = pictures(t)}
	{@const g = t.glyph && sonova[t.glyph.code]}
	{#if g}
		<svg viewBox="{g.box[0] - 80} {g.box[1] - 80} {g.box[2] + 160} {g.box[3] + 160}" aria-hidden="true"><path d={g.d} /></svg>
	{:else if own.length}
		{#each all ? own : own.slice(0, 6) as svg, i}<figure><img src={src(svg)} alt={t.states?.[i] ?? ''} loading="lazy" />{#if all && t.states?.[i]}<figcaption>{t.states[i]}</figcaption>{/if}</figure>{/each}
	{:else}<i>{t.print ?? t.key}</i>{/if}
{/snippet}

<p class="dim">Una sola colección: <a href="https://github.com/zzigo/dispomat">zzigo/dispomat</a>. {d.techniques.length} signos ({totals.drawn} con dibujo), {totals.instances} instancias, {d.phrases?.length ?? 0} frases globales; {totals.drafts} textos en borrador en {lang}.
	{#if d.from === 'kept'}<b>GitHub no responde: es la copia del {d.read?.slice(0, 10)}.</b>{:else if d.from === 'local'}<b>Leído de la carpeta local.</b>{/if}</p>

<div class="bar">
	<input placeholder="buscar: silbido, freeze, E010, v.half" bind:value={query} aria-label="buscar signos" />
	<select bind:value={folder} aria-label="instrumento">
		<option value="">todos los instrumentos</option>
		{#each Object.keys(d.folders).filter((f) => f !== '00-globals') as f}<option value={f}>{f} · {folderName(f)}{counts.get(f) ? ` (${counts.get(f)})` : ''}</option>{/each}
	</select>
	{#if folder}<label><input type="checkbox" bind:checked={inherited} /> con lo que hereda ({chain(folder).join(' → ')})</label>{/if}
	<label><input type="checkbox" bind:checked={drafts} /> solo borradores</label>
	<button class:on={!!poser} onclick={() => (poser = poser ? null : { folder: '00-body', key: 'new-pose' })}>Poser</button>
	<span class="langs">{#each LANGS as l}<button class:on={lang === l} onclick={() => (lang = l)}>{l}</button>{/each}</span>
</div>
{#if poser}
	<PoseEditor
		initial={poser.pose}
		folder={poser.folder}
		keyName={poser.key}
		canSave={d.from === 'local'}
		onclose={() => (poser = null)}
	/>
{/if}
<div class="axes">
	<button class:on={!axis} onclick={() => (axis = '')}>todos los ejes ({found.length})</button>
	{#each axes as [a, n]}<button class:on={axis === a} onclick={() => (axis = axis === a ? '' : a)}>{a} ({n})</button>{/each}
</div>

{#each groups as g (g.f)}
	<h3>{folderName(g.f)} <span class="dim">{g.f}{folder && g.f !== folder ? ' · heredado' : ''}</span></h3>
	<div class="grid">
		{#each g.own as t (t.id)}
			<button class="sign" class:on={open === t.id} onclick={() => (open = open === t.id ? null : t.id)} aria-expanded={open === t.id} title={t.text[lang] ?? t.text.en}>
				<span class="pic">{@render picture(t)}</span>
				<b>{t.name ?? t.key}</b><code>{t.key}</code>
				{#if t.of}<small>de {t.of}</small>{/if}
			</button>
			{#if open === t.id}
				<div class="detail">
					<div class="big">{@render picture(t, true)}</div>
					<dl>
						{#each LANGS as l}{#if t.text[l]}<dt>{l}{#if t.draft?.includes(l)}{' '}<em>borrador</em>{/if}</dt><dd>{#if t.term}<b>{t.term}.</b> {/if}{t.text[l]}</dd>{/if}{/each}
						{#if t.sco}<dt>SCO</dt><dd>{#each list(t.sco) as w}<code>{w}</code> {/each}</dd>{/if}
						{#if t.syno}<dt>syNo</dt><dd><code>{t.syno}</code></dd>{/if}
						{#if t.print}<dt>imprime</dt><dd><i>{t.print}</i></dd>{/if}
						{#if t.example}<dt>ejemplo</dt><dd><pre>{t.example}</pre></dd>{/if}
						{#if kin(t).length > 1}<dt>familia</dt><dd>{#each kin(t) as k}<button class="kin" class:on={k.id === t.id} onclick={() => show(k.id)}>{k.id}</button>{/each}</dd>{/if}
						{#each (d.datasets ?? []).filter((x) => x.technique === t.id) as x}<dt>colección</dt><dd>{x.name}: {x.count} · <a href="#samples">escuchar en samples</a> <span class="dim">{x.source} · {x.license}</span></dd>{/each}
						{#if t.view}<dt>vista</dt><dd><code>{t.view}</code>{#if t.mirror} · espejada (L↔R){/if}</dd>{/if}
						{#if d.folders[place(t)]?.path}<dt>página</dt><dd><a href="/{d.folders[place(t)].path}/{t.key}">/{d.folders[place(t)].path}/{t.key}</a>{#if t.do || t.media || t.pending} · {[t.do && 'cómo se hace', (t.media || t.pending) && 'video y sonido'].filter(Boolean).join(', ')}{/if}</dd>{/if}
						{#if t.model}<dt>modelo 3D</dt><dd><code>{t.model}</code></dd>{/if}
						{#if t.source}<dt>fuente</dt><dd>{t.source}{#if t.license} · {t.license}{/if}</dd>{/if}
						<dt>usar</dt><dd>
							<button onclick={() => copy(legend(t))}>{copied === legend(t) ? 'copiado' : legend(t)}</button>
							{#if t.pose}<button onclick={() => (poser = { folder: place(t), key: t.key, pose: t.pose })}>editar en Poser</button>{/if}
							<a href="https://github.com/zzigo/dispomat/blob/main/{t.id}.md">nota</a>
						</dd>
					</dl>
				</div>
			{/if}
		{/each}
	</div>
{:else}<p>Ningún signo con esa búsqueda.</p>{/each}

{#if d.phrases?.length && !folder && !axis && !query}
	<h3>Frases globales <span class="dim">00-globals · {'!globals[ … ]'}</span></h3>
	<ul class="phrases">{#each d.phrases as p}<li><code>{p.key}</code> {p.text[lang] ?? p.text.en}{#if p.draft?.includes(lang)}{' '}<em>borrador</em>{/if}</li>{/each}</ul>
{/if}

<style>
	.dim { color: var(--text-dim, #777); font-weight: normal; }
	h3 { font-size: 14px; margin: 18px 0 6px; } code { font: 12px ui-monospace, Menlo, monospace; } a { color: inherit; }
	em { font-size: 10px; color: var(--accent, #e8452c); font-style: normal; }
	button, input, select { font: inherit; border: 1px solid var(--border, #ccc); background: transparent; padding: 3px 9px; color: inherit; max-width: 100%; box-sizing: border-box; }
	button { cursor: pointer; } button.on { background: var(--text, #111); color: var(--bg, #fff); }
	.bar { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin: 10px 0; } .bar > input { flex: 1 1 240px; }
	.langs { display: flex; margin-left: auto; } .langs button + button { border-left: 0; }
	.axes { display: flex; flex-wrap: wrap; gap: 4px; } .axes button { font-size: 11px; padding: 1px 7px; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
	.sign { display: grid; gap: 1px; align-content: start; justify-items: start; text-align: left; padding: 0 0 6px; } .sign > :not(.pic) { padding: 0 8px; }
	.sign b { font-size: 12px; line-height: 1.25; margin-top: 5px; } .sign code, .sign small { font-size: 10px; opacity: 0.7; overflow-wrap: anywhere; }
	.pic { width: 100%; height: 62px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 5px; padding: 8px; background: #fff; color: #111; overflow: hidden; }
	figure { margin: 0; display: grid; justify-items: center; min-width: 0; height: 100%; } .pic img, .pic svg { max-width: 100%; height: 100%; min-height: 0; object-fit: contain; }
	i { font: italic 18px 'IBM Plex Mono', ui-monospace, monospace; }
	.detail { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(180px, 1fr) 2fr; gap: 18px; border: 1px solid var(--text, #111); padding: 14px; }
	.big { background: #fff; color: #111; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 14px; padding: 16px; }
	.big figure { height: auto; } .big img { height: 64px; max-width: 100%; object-fit: contain; } .big svg { height: 110px; max-width: 100%; } .big figure:only-child { width: 100%; } .big figure:only-child img { height: 120px; width: 100%; } .big figcaption { font-size: 10px; color: #6e6a5e; }
	dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 12px; margin: 0; } dt { font-size: 11px; color: var(--text-dim, #777); } dd { margin: 0; }
	pre { margin: 0; font: 12px ui-monospace, Menlo, monospace; white-space: pre-wrap; } .kin { font-size: 11px; padding: 1px 6px; margin: 0 4px 4px 0; }
	.phrases { list-style: none; padding: 0; display: grid; gap: 4px; }
	@media (max-width: 700px) { .detail { grid-template-columns: 1fr; } .langs { margin-left: 0; } }
</style>
