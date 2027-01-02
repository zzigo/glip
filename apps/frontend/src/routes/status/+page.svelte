<script lang="ts">
	import GlyphEditor from '$lib/glyph/GlyphEditor.svelte';
	import Dispomat from '$lib/dispomat/Dispomat.svelte';
	import ModelMonitor from '$lib/models/ModelMonitor.svelte';
	import AccountBar from '$lib/AccountBar.svelte';

	let { data } = $props();
	const s = $derived(data.status);
	const mb = (b: number) => (b / 1e6).toFixed(1);

	// Techniques: instrument × technique, from the libraries on disk.
	const techniques = $derived.by(() => {
		const rows = new Map<string, Map<string, number>>();
		for (const l of s.libraries) {
			if (!rows.has(l.instrument)) rows.set(l.instrument, new Map());
			rows.get(l.instrument)!.set(l.technique, (rows.get(l.instrument)!.get(l.technique) ?? 0) + (l.entries ?? l.files));
		}
		const cols = [...new Set(s.libraries.map((l) => l.technique))];
		return { rows: [...rows], cols };
	});

	// Multiphonic & Tam-Tam browser: one library open at a time, items read from its manifest.
	type Mph = { id: string; file: string; partials: number[]; amplitudes: number[]; difficulty: string | null; dyn: (string | null)[]; duration: number; page?: number };
	type TtItem = { id: string; file: string; beater: string; beaterLabel: string; place: 'edge' | 'middle'; tech: string; dyn: string; dur: number; note: string; sco: string; svg?: string };
	let open = $state<string | null>(null), openKind = $state<'multiphonics' | 'tamtam' | null>(null), items = $state<Mph[]>([]), ttItems = $state<TtItem[]>([]), filter = $state(''), playing = $state<string | null>(null);
	// Graphics drawn by syNo's sco catalog (scripts/mph-graphics.sh), one PNG per entry it already writes.
	let drawn = $state<Set<string>>(new Set()), drawnDir = $state(''), onlyDrawn = $state(false);
	let audio: HTMLAudioElement;
	async function browse(p: string, kind: 'multiphonics' | 'tamtam' = 'multiphonics') {
		if (open === p) { open = null; openKind = null; return; }
		open = p; openKind = kind; filter = '';
		if (kind === 'tamtam') {
			ttItems = (await (await fetch(`/lib/${p}/tamtam.json`)).json()).items;
			items = []; drawn = new Set();
			return;
		}
		ttItems = [];
		items = (await (await fetch(`/lib/${p}/multiphonics.json`)).json()).items;
		drawnDir = `/media/multiphonics/${p.split('/')[0]}`;
		const r = await fetch(`${drawnDir}/index.json`);
		drawn = new Set(r.ok ? await r.json() : []);
	}
	const local = (id: string) => id.slice(id.indexOf('.') + 1);
	const ttShown = $derived(ttItems.filter((i) => !filter || `${i.id} ${i.beater} ${i.beaterLabel} ${i.place} ${i.tech} ${i.dyn} ${i.note}`.toLowerCase().includes(filter.toLowerCase())));

	// SCO instruments grouped in orchestral score order.
	// Each row is an independent instrument/sound; variants & aliases of the same instrument sit side by side.
	type ScoInst = { lib: string; name: string; short?: string; section: string | null; lanes: number };
	const SCO_FAMILIES: { id: string; label: string; rows: string[][]; sections?: string[] }[] = [
		{ id: 'woods', label: 'Maderas', rows: [['picc'], ['fl'], ['ob', 'ob.mph'], ['cl', 'clModel'], ['bcl'], ['bn']], sections: ['wind'] },
		{ id: 'brass', label: 'Metales', rows: [['hn'], ['tpt'], ['tbn'], ['tba', 'tuba.slide4']], sections: ['brass'] },
		{ id: 'perc', label: 'Percusión', rows: [['timp', 'timpM'], ['glock'], ['vib'], ['xyl'], ['mar'], ['cym', 'cymM'], ['cym2', 'cym2M'], ['hihat', 'hihatM'], ['tamtam', 'tamtamM'], ['gong', 'gongM'], ['tigergong', 'tigergongM'], ['bowl', 'bowlM'], ['perc']], sections: ['perc'] },
		{ id: 'keys', label: 'Teclados y pulsados', rows: [['pno', 'pnosampler'], ['hp'], ['gt'], ['ban']], sections: ['keys'] },
		{ id: 'voices', label: 'Voces', rows: [['sop'], ['mez'], ['alt'], ['ten'], ['bar'], ['bas'], ['choir'], ['vox', 'voc', 'sing'], ['nar'], ['female1'], ['female2', 'femal2'], ['male1'], ['male2'], ['child', 'child1']] },
		{ id: 'strings', label: 'Cuerdas', rows: [['vn', 'vnModel', 'vnModel.hands'], ['va', 'vaModel'], ['vc', 'vcModel'], ['cb', 'cbModel']], sections: ['strings'] },
		{ id: 'elec', label: 'Electrónica', rows: [['el', 'els']] },
	];
	const scoGroups = $derived.by(() => {
		const list: ScoInst[] = s.syno?.sco ?? [];
		const byId = new Map(list.map((x) => [x.lib, x]));
		const used = new Set<string>();
		const extras = new Map<string, ScoInst[]>(SCO_FAMILIES.map((f) => [f.id, []]));
		const other: ScoInst[] = [];
		const groups = SCO_FAMILIES.map((f) => {
			const rows: ScoInst[][] = [];
			for (const r of f.rows) {
				const found = r.map((id) => byId.get(id)).filter((x): x is ScoInst => !!x);
				if (found.length) {
					rows.push(found);
					for (const x of found) used.add(x.lib);
				}
			}
			return { id: f.id, label: f.label, rows };
		});
		for (const x of list) {
			if (used.has(x.lib)) continue;
			const bySec = x.section ? SCO_FAMILIES.find((f) => f.sections?.includes(x.section!)) : undefined;
			if (bySec) extras.get(bySec.id)!.push(x);
			else other.push(x);
		}
		for (const g of groups) {
			for (const x of extras.get(g.id) ?? []) g.rows.push([x]);
		}
		const out = groups.filter((g) => g.rows.length > 0).map((g) => ({ ...g, count: g.rows.reduce((a, r) => a + r.length, 0) }));
		if (other.length) out.push({ id: 'other', label: 'Otros', rows: other.map((x) => [x]), count: other.length });
		return out;
	});
	async function copyText(id: string, text: string) { await navigator.clipboard.writeText(text); copied = id; setTimeout(() => (copied = null), 1200); }
	function playFile(lib: string, id: string, file: string) {
		if (playing === id) { audio.pause(); playing = null; return; }
		audio.src = `/lib/${lib}/${file}`;
		audio.play();
		playing = id;
	}

	// Discrete syNo: the multiphonic as its six strongest partials, one sine each, level from amplitude (0–127 → v1–9).
	const discrete = (it: Mph) => it.partials.slice(0, 6).map((mc, k) => `0s[m ${(mc / 100).toFixed(2).replace(/\.?0+$/, '')}]'${it.duration}v${Math.max(1, Math.round((it.amplitudes[k] / 127) * 9))}`).join('\n');
	let copied = $state<string | null>(null);
	async function copy(it: Mph) { await navigator.clipboard.writeText(discrete(it)); copied = it.id; setTimeout(() => (copied = null), 1200); }

	// Global multiphonic search by pitch: every multiphonic library, rows exact / near (octave, 2nd) / the rest.
	const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
	type Query = { kind: 'pc' | 'n'; values: number[] } | null;
	function parseQuery(q: string): Query {
		const t = q.replace(/[[\]]/g, ' ').trim().split(/\s+/).filter(Boolean);
		if (!t.length) return null;
		if (t[0] === 'pc') return { kind: 'pc', values: t.slice(1).map(Number).filter((v) => !isNaN(v)).map((v) => ((v % 12) + 12) % 12) };
		if (t[0] === 'm') return { kind: 'n', values: t.slice(1).map(Number).filter((v) => !isNaN(v)) };
		const head = t[0].match(/^n(\d)?$/);
		if (!head) return null;
		let oct = Number(head[1] ?? 4);
		const values: number[] = [];
		for (const w of t.slice(1)) {
			const m = w.toLowerCase().match(/^([a-g])(#|b)?(-?\d)?([+-]\d+)?$/);
			if (!m) continue;
			if (m[3] !== undefined) oct = Number(m[3]);
			values.push(12 * (oct + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + Number(m[4] ?? 0) / 100);
		}
		return { kind: 'n', values };
	}
	let query = $state(''), all = $state<{ lib: string; it: Mph }[]>([]);
	async function loadAll() {
		if (all.length) return;
		const libs = s.libraries.filter((l) => l.kind === 'multiphonics').map((l) => l.path);
		for (const lib of libs) { const r = await fetch(`/media/multiphonics/${lib.split('/')[0]}/index.json`); if (r.ok) for (const id of await r.json()) drawnAll.add(`${lib.split('/')[0]}:${id}`); }
		all = (await Promise.all(libs.map(async (lib) => ((await (await fetch(`/lib/${lib}/multiphonics.json`)).json()).items as Mph[]).map((it) => ({ lib, it }))))).flat();
	}
	const drawnAll = new Set<string>();
	const pc = (x: number) => ((x % 12) + 12) % 12, circ = (a: number, b: number) => { const d = Math.abs(pc(a) - pc(b)); return Math.min(d, 12 - d); };
	/** Per target, the closest of the six strongest partials: 0 exact, 1 near (another octave or a 2nd away), 2 farther. */
	function rank(q: NonNullable<Query>, it: Mph): { row: number; dist: number } {
		const ps = it.partials.slice(0, 6).map((mc) => mc / 100);
		let row = 0, dist = 0;
		for (const t of q.values) {
			const exact = ps.some((p) => (q.kind === 'pc' ? circ(p, t) : Math.abs(p - t)) <= 0.25);
			const near = ps.some((p) => circ(p, t) <= 0.25 || (q.kind === 'pc' ? circ(p, t) : Math.abs(p - t)) <= 2.25);
			row = Math.max(row, exact ? 0 : near ? 1 : 2);
			dist += Math.min(...ps.map((p) => (q.kind === 'pc' ? circ(p, t) : Math.min(Math.abs(p - t), circ(p, t) + 0.5))));
		}
		return { row, dist };
	}
	const found = $derived.by(() => {
		const q = parseQuery(query);
		if (!q || !q.values.length || !all.length) return null;
		const rows: { lib: string; it: Mph; dist: number }[][] = [[], [], []];
		for (const x of all) { const r = rank(q, x.it); rows[r.row].push({ ...x, dist: r.dist }); }
		for (const row of rows) row.sort((a, b) => a.dist - b.dist);
		return rows;
	});
	const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
	function pitch(mc: number) {
		const m = Math.round(mc / 100), c = Math.round(mc - m * 100);
		return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}${c ? (c > 0 ? '+' : '') + c : ''}`;
	}
	const shown = $derived(items.filter((i) => (!onlyDrawn || drawn.has(local(i.id))) && (!filter || i.id.toLowerCase().includes(filter.toLowerCase()) || i.partials.slice(0, 4).map(pitch).join(' ').includes(filter))));
	function play(lib: string, it: Mph) {
		if (playing === it.id) { audio.pause(); playing = null; return; }
		audio.src = `/lib/${lib}/${it.file}`;
		audio.play();
		playing = it.id;
	}

	// Glyph3 /Woodwinds keyboard (Spanish ISO): one character, one fingering element.
	const GLYPH3: [string, string][][] = [
		[['!', 'llave cerrada'], ['"', 'tres cuartos cerrada'], ['·', 'medio cerrada'], ['$', 'un cuarto cerrada'], ['%', 'llave abierta'], ['&', 'solo anillo'], ['>', 'llave pequeña']],
		[['n', 'lateral vertical abierta'], ['m', 'lateral vertical cerrada'], ['k', 'lateral vertical abierta, elevada'], ['l', 'lateral vertical cerrada, elevada'], ["'", 'lateral horizontal abierta, baja'], ['p', 'lateral horizontal cerrada, baja'], ['i', 'llave larga abierta'], ['o', 'llave larga cerrada'], ['y', 'palanca inferior-izquierda'], ['u', 'palanca superior-derecha']],
		[['q', 'embocadura cerrada'], ['w', 'embocadura ¾'], ['e', 'embocadura ½'], ['r', 'embocadura ¼'], ['t', 'embocadura abierta']],
		[['a', 'presión de aire muy fuerte'], ['s', 'presión fuerte'], ['d', 'presión normal'], ['f', 'presión débil'], ['g', 'presión muy débil']],
		[['z', 'caña completa'], ['x', 'tres cuartos de caña'], ['c', 'media caña'], ['v', 'un cuarto de caña'], ['b', 'mínimo de caña']],
		[['h', 'presión de labios débil'], ['j', 'presión de labios fuerte']]
	];
	let typed = $state('!!!|!!!');

	let editing = $state(false), saved = $state<string | null>(null);
</script>

{#snippet card(lib: string, it: Mph, isDrawn: boolean)}
	<div class="card" class:on={playing === it.id}>
		<button class="play" onclick={() => play(lib, it)} title={`${it.difficulty ?? ''} ${it.dyn.filter(Boolean).join('–')} · ${it.duration}s${it.page ? ' · p. ' + it.page : ''}`}>
			<b>{it.id}</b>
			<span>{it.partials.slice(0, 4).map(pitch).join(' ')}</span>
			<i>{it.dyn.filter(Boolean).join('–')} {it.difficulty ?? ''}</i>
			{#if isDrawn}<img src={`/media/multiphonics/${lib.split('/')[0]}/${local(it.id)}.png`} alt={`${it.id} en sco`} loading="lazy" />{/if}
		</button>
		<button class="copy" onclick={() => copy(it)} title={`copiar syNo discreto (6 parciales):\n${discrete(it)}`} aria-label="copiar syNo discreto">{copied === it.id ? '✓' : '⧉'}</button>
	</div>
{/snippet}

<svelte:head><title>glip · estado</title></svelte:head>
<audio bind:this={audio} onended={() => (playing = null)}></audio>

<main>
	<header>
		<div class="top"><h1>glip · estado de los datos</h1><AccountBar /></div>
		<p class="dim">{new Date(s.generated).toLocaleString('es')} · biblioteca <code>{s.lib}</code></p>
		<dl class="totals">
			<div><dt>bibliotecas</dt><dd>{s.libraries.length}</dd></div>
			<div><dt>archivos de audio</dt><dd>{s.totals.files}</dd></div>
			<div><dt>MB</dt><dd>{mb(s.totals.bytes)}</dd></div>
			<div><dt>anotaciones</dt><dd>{s.annotations}</dd></div>
			<div><dt>syNo</dt><dd>{s.syno ? s.syno.commit : '—'}</dd></div>
		</dl>
		<nav><a href="#samples">samples</a><a href="#tecnicas">técnicas</a><a href="#syno">syNo</a><a href="#modelos">modelos</a><a href="#glyphs">glyphs</a><a href="#editor">editor</a></nav>
	</header>

	<section id="samples">
		<h2>Samples</h2>
		<h3>Multifónicos por altura <span class="dim">· todos los instrumentos</span></h3>
		<input class="search" placeholder="pc 0 4 7   ·   n4 c e g   ·   n c5 f#6+50" bind:value={query} onfocus={loadAll} aria-label="buscar multifónicos por altura" />
		<small class="help dim">syNo: <code>pc 0 4 7</code> clases de altura (sin octava, 4.5 = cuarto de tono) · <code>n4 c e g</code> notas desde la octava 4 · <code>n c5 f#6+50</code> octava y cents · <code>m 60 64.5</code> midi. Compara con los 6 parciales más fuertes.</small>
		{#if found}
			{#each [['exactos', 0], ['cercanos · otra octava o a una 2ª', 1], ['el resto', 2]] as [title, k]}
				<h4>{title} <span class="dim">{found[k as number].length}</span></h4>
				<div class="mph">{#each found[k as number].slice(0, k === 2 ? 48 : 200) as x (x.lib + x.it.id)}{@render card(x.lib, x.it, drawnAll.has(`${x.lib.split('/')[0]}:${local(x.it.id)}`))}{/each}</div>
			{/each}
		{/if}
		<table>
			<thead><tr><th>biblioteca</th><th>técnica</th><th>autor</th><th class="n">entradas</th><th class="n">archivos</th><th class="n">MB</th><th>formatos</th><th>en syNo</th></tr></thead>
			<tbody>
				{#each s.libraries as l}
					<tr>
						<td><code>{l.path}</code></td>
						<td>{l.technique}</td>
						<td>{l.author ?? ''}</td>
						<td class="n">{l.entries ?? ''}</td>
						<td class="n">{l.files}</td>
						<td class="n">{mb(l.bytes)}</td>
						<td class="dim">{Object.entries(l.formats).map(([k, v]) => `${v} ${k}`).join(' · ')}</td>
						<td>{#if l.syno.length}<span class="ok">{l.syno.join(' · ')}</span> {/if}{#if l.kind === 'multiphonics' || l.kind === 'tamtam'}<button onclick={() => browse(l.path, l.kind as 'multiphonics' | 'tamtam')}>{open === l.path ? 'cerrar' : 'explorar'}</button>{:else if !l.syno.length}<span class="dim">—</span>{/if}</td>
					</tr>
					{#if open === l.path}
						<tr class="browser"><td colspan="8">
							{#if openKind === 'tamtam'}
								<input placeholder="filtrar: bow, edge, ff, superball, brush, soft…" bind:value={filter} />
								<span class="dim">{ttShown.length} de {ttItems.length}</span>
								<div class="mph tt-grid">
									{#each ttShown as it (it.id)}
										<div class="card tt-card" class:on={playing === it.id}>
											<button class="play" onclick={() => playFile(l.path, it.id, it.file)} title={`${it.beaterLabel} · ${it.place} · ${it.tech} · ${it.dyn} · ${it.dur}s`}>
												<b>{it.beaterLabel}</b>
												<span>{it.place} · {it.tech} · <b>{it.dyn}</b></span>
												<i>{it.file} · {it.dur}s</i>
												{#if it.svg}<img src={`/media/tamtam/${it.svg}`} alt={`${it.id} en sco`} loading="lazy" />{/if}
											</button>
											<pre class="sco-code">{it.sco}</pre>
											<button class="copy" onclick={() => copyText(it.id, it.sco)} title={`copiar syNo sco:\n${it.sco}`} aria-label="copiar syNo sco">{copied === it.id ? '✓' : '⧉'}</button>
										</div>
									{/each}
								</div>
							{:else}
								<input placeholder="filtrar: ob.M322 o una altura (B♭5)" bind:value={filter} />
								<span class="dim">{shown.length} de {items.length}</span>
								{#if drawn.size}<label class="dim"><input type="checkbox" bind:checked={onlyDrawn} /> solo dibujados en syNo ({drawn.size})</label>{/if}
								<div class="mph">
									{#each shown.slice(0, 400) as it (it.id)}{@render card(l.path, it, drawn.has(local(it.id)))}{/each}
								</div>
							{/if}
						</td></tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</section>

	<section id="tecnicas">
		<h2>Técnicas habilitadas</h2>
		<p class="dim">Instrumento × técnica; cada celda cuenta entradas (multifónicos, bancos) en la biblioteca.</p>
		<table>
			<thead><tr><th>instrumento</th>{#each techniques.cols as c}<th>{c}</th>{/each}</tr></thead>
			<tbody>
				{#each techniques.rows as [inst, cells]}
					<tr><td><code>{inst}</code></td>{#each techniques.cols as c}<td class="n">{#if cells.get(c)}<span class="ok">{cells.get(c)}</span>{:else}<span class="dim">·</span>{/if}</td>{/each}</tr>
				{/each}
			</tbody>
		</table>
	</section>

	<section id="syno">
		<h2>syNo</h2>
		{#if s.syno}
			<p class="dim">Snapshot del commit <code>{s.syno.commit}</code> ({s.syno.date}); se regenera con <code>scripts/syno-status.mts</code> desde el repo de syNo.</p>
			<div class="cols">
				<div>
					<h3>Instrumentos de samples</h3>
					<ul>{#each s.syno.samples as x}<li><code>{x.name}</code> <span class="dim">{x.aliases.join(' ')} · {x.catalogue} · {x.banks} bancos · {x.base}</span></li>{/each}</ul>
					<h3>Instrumentos de sco <span class="dim">({s.syno.sco.length})</span></h3>
					<div class="sco-families">
						{#each scoGroups as g}
							<div class="sco-fam">
								<h4>{g.label} <span class="dim">{g.count}</span></h4>
								<ul class="sco-rows">
									{#each g.rows as row}
										<li>{#each row as x, idx}{#if idx > 0}<span class="dim"> · </span>{/if}<code title={`${x.name} · ${x.lanes} ${x.lanes === 1 ? 'carril' : 'carriles'}`}>{x.lib}</code>{/each}</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
				</div>
				<div>
					<h3>Comandos documentados y probados ({s.syno.chapters.reduce((a: number, c: { sections: string[] }) => a + c.sections.length, 0)})</h3>
					{#each s.syno.chapters as c}
						<details><summary>{c.num} · {c.title} <span class="dim">({c.sections.length})</span></summary><ul>{#each c.sections as t}<li>{t}</li>{/each}</ul></details>
					{/each}
				</div>
			</div>
		{:else}
			<p>Sin snapshot: correr <code>npx tsx scripts/syno-status.mts</code> desde el repo de syNo.</p>
		{/if}
	</section>

	<section id="modelos">
		<h2>Modelos</h2>
		<p class="dim">Violín, piano, clarinete y timbales de syNo calculados mientras suenan, con todos sus parámetros. Los timbales tienen además grabaciones: el preset guarda cuál suena.</p>
		<ModelMonitor />
	</section>

	<section id="glyphs">
		<h2>Glyphs</h2>
		{#if data.dispomat}
			<Dispomat d={data.dispomat} />
		{:else}
			<p>No se pudo leer zzigo/dispomat y no hay copia guardada.</p>
		{/if}
		<h3>Glyph3 en el teclado <span class="dim">· para escribir digitaciones a mano; sus signos están arriba, en maderas</span></h3>
		<input class="g3 typed" bind:value={typed} aria-label="texto en Glyph3" />
		<details><summary>qué carácter es cada elemento</summary>
			<div class="keys">
				{#each GLYPH3 as group}
					<div class="group">{#each group as [k, d]}<div class="key" title={d}><span class="g3">{k}</span><code>{k}</code><small>{d}</small></div>{/each}</div>
				{/each}
			</div>
		</details>
	</section>

	<section id="editor">
		<h2>Editor de símbolos</h2>
		<p class="dim">Portado de Syntactile. Ubica glyphs, escala, y fija la cabeza de nota de la que salen las plicas.</p>
		{#if editing}
			<GlyphEditor codepoints="E010 E020" lang="es" onsave={(r: { svgWithStem: string }) => { saved = r.svgWithStem; editing = false; }} oncancel={() => (editing = false)} />
		{:else}
			<button onclick={() => (editing = true)}>abrir editor</button>
		{/if}
		{#if saved}<div class="saved">{@html saved}</div>{/if}
	</section>
</main>

<style>
	@font-face { font-family: 'Glyph3'; src: url('/fonts/glyph3/Glyph3-Woodwinds.otf') format('opentype'); }
	main { --bg: #f1efe6; --text: #1b1b1b; --text-dim: #6e6a5e; --border: #d8d4c6; --accent: #e8452c; background: var(--bg); min-height: 100vh; max-width: none; padding: 24px max(24px, calc((100vw - 1200px) / 2)); margin: 0; font: 14px/1.45 system-ui, sans-serif; color: var(--text, #111); }
	h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 17px; margin: 36px 0 10px; border-bottom: 1px solid var(--border, #ddd); padding-bottom: 4px; } h3 { font-size: 14px; margin: 18px 0 6px; }
	.top { display: flex; align-items: baseline; gap: 16px; flex-wrap: wrap; }
	.dim { color: var(--text-dim, #777); font-weight: normal; }
	.ok { color: #1a7f37; }
	code { font: 12px ui-monospace, Menlo, monospace; }
	.totals { display: flex; gap: 28px; margin: 14px 0; } .totals dt { font-size: 11px; color: var(--text-dim, #777); } .totals dd { margin: 0; font-size: 20px; font-variant-numeric: tabular-nums; }
	nav { display: flex; gap: 14px; position: sticky; top: 0; background: var(--bg, #f1efe6); padding: 6px 0; z-index: 2; }
	table { border-collapse: collapse; width: 100%; } th, td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--border, #e3e0d6); vertical-align: top; } th { font-size: 11px; color: var(--text-dim, #777); font-weight: 500; }
	.n { text-align: right; font-variant-numeric: tabular-nums; }
	button { font: inherit; border: 1px solid var(--border, #ccc); background: transparent; padding: 3px 10px; cursor: pointer; }
	input { font: inherit; padding: 4px 8px; border: 1px solid var(--border, #ccc); background: transparent; }
	.browser td { background: rgba(0, 0, 0, 0.02); }
	.mph { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); align-items: start; gap: 4px; margin-top: 8px; max-height: 420px; overflow: auto; }
	.tt-grid { grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); max-height: 620px; gap: 8px; }
	.sco-code { margin: 0; padding: 6px 7px; border-top: 1px solid var(--border, #ccc); font: 11px/1.35 ui-monospace, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; background: rgba(0, 0, 0, 0.03); }
	.card.on .sco-code { background: rgba(255, 255, 255, 0.08); border-top-color: rgba(255, 255, 255, 0.25); }
	.card { position: relative; display: grid; border: 1px solid var(--border, #ccc); } .card.on { background: var(--text, #111); color: var(--bg, #fff); }
	.card .play { display: grid; text-align: left; padding: 5px 7px; border: 0; color: inherit; } .card .copy { position: absolute; top: 2px; right: 2px; padding: 0 5px; border: 0; font-size: 14px; color: inherit; opacity: 0.6; } .card .copy:hover { opacity: 1; }
	.search { width: 100%; max-width: 520px; } .help { display: block; margin: 4px 0 8px; font-size: 11px; } h4 { font-size: 12px; margin: 12px 0 2px; font-weight: 600; }
	.mph span { font-size: 12px; } .mph img { width: 100%; background: #fff; margin-top: 4px; } .mph i { font-size: 11px; color: var(--text-dim, #777); }
	.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
	.sco-families { display: grid; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); gap: 12px 14px; margin-top: 8px; }
	.sco-fam { border-top: 1px solid var(--border, #d8d4c6); padding-top: 6px; }
	.sco-fam h4 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-dim, #6e6a5e); }
	.sco-rows { list-style: none; padding: 0; margin: 0; display: grid; gap: 2px; }
	.sco-rows li { line-height: 1.35; }
	details ul { margin: 4px 0 8px; font-size: 13px; columns: 2; }
	.g3 { font-family: 'Glyph3'; font-size: 30px; line-height: 1; }
	.typed { width: 100%; font-size: 40px; padding: 8px; }
	.keys { display: grid; gap: 10px; margin: 12px 0; } .group { display: flex; flex-wrap: wrap; gap: 6px; }
	.key { display: grid; justify-items: center; width: 96px; padding: 6px; border: 1px solid var(--border, #ddd); } .key small { font-size: 10px; text-align: center; color: var(--text-dim, #777); }
	.saved { margin-top: 12px; width: 200px; border: 1px solid var(--border, #ddd); }
	@media (max-width: 800px) { .cols { grid-template-columns: 1fr; } }
</style>
