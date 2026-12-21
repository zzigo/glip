<script lang="ts">
	import GlyphEditor from '$lib/glyph/GlyphEditor.svelte';
	import { onMount } from 'svelte';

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

	// Multiphonic browser: one library open at a time, items read from its manifest.
	type Mph = { id: string; file: string; partials: number[]; amplitudes: number[]; difficulty: string | null; dyn: (string | null)[]; duration: number; page?: number };
	let open = $state<string | null>(null), items = $state<Mph[]>([]), filter = $state(''), playing = $state<string | null>(null);
	// Graphics drawn by syNo's sco catalog (scripts/mph-graphics.sh), one PNG per entry it already writes.
	let drawn = $state<Set<string>>(new Set()), drawnDir = $state(''), onlyDrawn = $state(false);
	let audio: HTMLAudioElement;
	async function browse(p: string) {
		if (open === p) { open = null; return; }
		open = p;
		items = (await (await fetch(`/lib/${p}/multiphonics.json`)).json()).items;
		drawnDir = `/media/multiphonics/${p.split('/')[0]}`;
		const r = await fetch(`${drawnDir}/index.json`);
		drawn = new Set(r.ok ? await r.json() : []);
	}
	const local = (id: string) => id.slice(id.indexOf('.') + 1);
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

	let sonova = $state<{ groups: { key: string; name: string[]; glyphs: { cp: string; name: string[]; d: string; box: number[] }[] }[] } | null>(null);
	let editing = $state(false), saved = $state<string | null>(null);
	onMount(async () => { sonova = await (await fetch('/media/sonova-palette/palette.json')).json(); });
</script>

<svelte:head><title>glip · estado</title></svelte:head>
<audio bind:this={audio} onended={() => (playing = null)}></audio>

<main>
	<header>
		<h1>glip · estado de los datos</h1>
		<p class="dim">{new Date(s.generated).toLocaleString('es')} · biblioteca <code>{s.lib}</code></p>
		<dl class="totals">
			<div><dt>bibliotecas</dt><dd>{s.libraries.length}</dd></div>
			<div><dt>archivos de audio</dt><dd>{s.totals.files}</dd></div>
			<div><dt>MB</dt><dd>{mb(s.totals.bytes)}</dd></div>
			<div><dt>anotaciones</dt><dd>{s.annotations}</dd></div>
			<div><dt>syNo</dt><dd>{s.syno ? s.syno.commit : '—'}</dd></div>
		</dl>
		<nav><a href="#samples">samples</a><a href="#tecnicas">técnicas</a><a href="#syno">syNo</a><a href="#glyphs">glyphs</a><a href="#editor">editor</a></nav>
	</header>

	<section id="samples">
		<h2>Samples</h2>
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
						<td>{#if l.syno.length}<span class="ok">{l.syno.join(' · ')}</span>{:else if l.kind === 'multiphonics'}<button onclick={() => browse(l.path)}>{open === l.path ? 'cerrar' : 'explorar'}</button>{:else}<span class="dim">—</span>{/if}</td>
					</tr>
					{#if open === l.path}
						<tr class="browser"><td colspan="8">
							<input placeholder="filtrar: ob.M322 o una altura (B♭5)" bind:value={filter} />
							<span class="dim">{shown.length} de {items.length}</span>
							{#if drawn.size}<label class="dim"><input type="checkbox" bind:checked={onlyDrawn} /> solo dibujados en syNo ({drawn.size})</label>{/if}
							<div class="mph">
								{#each shown.slice(0, 400) as it (it.id)}
									<button class:on={playing === it.id} onclick={() => play(l.path, it)} title={`${it.difficulty ?? ''} ${it.dyn.filter(Boolean).join('–')} · ${it.duration}s${it.page ? ' · p. ' + it.page : ''}`}>
										<b>{it.id}</b>
										<span>{it.partials.slice(0, 4).map(pitch).join(' ')}</span>
										<i>{it.dyn.filter(Boolean).join('–')} {it.difficulty ?? ''}</i>
										{#if drawn.has(local(it.id))}<img src={`${drawnDir}/${local(it.id)}.png`} alt={`${it.id} en sco`} loading="lazy" />{/if}
									</button>
								{/each}
							</div>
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
					<h3>Instrumentos de sco</h3>
					<ul class="inline">{#each s.syno.sco as x}<li title={`${x.name} · ${x.section ?? ''} · ${x.lanes} carriles`}><code>{x.lib}</code></li>{/each}</ul>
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

	<section id="glyphs">
		<h2>Glyphs</h2>
		<h3>Glyph3 /Woodwinds <span class="dim">· Sebastiani et al., UNTREF 2019 · SIL OFL</span></h3>
		<p class="dim">Un carácter, un elemento de digitación. Escribí para probar:</p>
		<input class="g3 typed" bind:value={typed} aria-label="texto en Glyph3" />
		<div class="keys">
			{#each GLYPH3 as group}
				<div class="group">{#each group as [k, d]}<div class="key" title={d}><span class="g3">{k}</span><code>{k}</code><small>{d}</small></div>{/each}</div>
			{/each}
		</div>
		<h3>Sonova UC <span class="dim">· Hedman · contornos para anotación, la fuente no se distribuye</span></h3>
		{#if sonova}
			{#each sonova.groups as g}
				<div class="sonova"><b>{g.name[0]}</b>{#each g.glyphs as x}<span title={`${x.cp} · ${x.name[0]}`}><svg viewBox="{x.box[0] - 80} {x.box[1] - 80} {x.box[2] + 160} {x.box[3] + 160}"><path d={x.d} /></svg><small>{x.name[0]}</small></span>{/each}</div>
			{/each}
		{/if}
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
	.mph { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px; margin-top: 8px; max-height: 420px; overflow: auto; }
	.mph button { display: grid; text-align: left; padding: 5px 7px; } .mph button.on { background: var(--text, #111); color: var(--bg, #fff); }
	.mph span { font-size: 12px; } .mph img { width: 100%; background: #fff; margin-top: 4px; } .mph i { font-size: 11px; color: var(--text-dim, #777); }
	.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
	ul.inline { display: flex; flex-wrap: wrap; gap: 6px; list-style: none; padding: 0; }
	details ul { margin: 4px 0 8px; font-size: 13px; columns: 2; }
	.g3 { font-family: 'Glyph3'; font-size: 30px; line-height: 1; }
	.typed { width: 100%; font-size: 40px; padding: 8px; }
	.keys { display: grid; gap: 10px; margin: 12px 0; } .group { display: flex; flex-wrap: wrap; gap: 6px; }
	.key { display: grid; justify-items: center; width: 96px; padding: 6px; border: 1px solid var(--border, #ddd); } .key small { font-size: 10px; text-align: center; color: var(--text-dim, #777); }
	.sonova { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 6px 0; } .sonova b { width: 150px; font-size: 12px; }
	.sonova span { display: grid; justify-items: center; width: 74px; } .sonova svg { width: 100%; height: 36px; } .sonova small { font-size: 9px; color: var(--text-dim, #777); }
	.saved { margin-top: 12px; width: 200px; border: 1px solid var(--border, #ddd); }
	@media (max-width: 800px) { .cols { grid-template-columns: 1fr; } }
</style>
