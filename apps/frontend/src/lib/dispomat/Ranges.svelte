<script lang="ts">
	// The range of each drum by maker, one bar each, so that what they agree on and where they part is seen at once.
	import type { Lang, Table } from './types';
	let { table, lang }: { table: Table; lang: Lang } = $props();
	const SAY = { es: ['Tamaños y registros por constructor', 'lo que dan todos los de pedal', 'octava deducida: el constructor solo da el nombre de la nota'], en: ['Sizes and ranges by maker', 'what every pedal drum gives', 'octave inferred: the maker prints the note name only'], nb: ['Størrelser og omfang etter produsent', 'det alle pedalpauker gir', 'oktaven er utledet: produsenten oppgir bare tonenavnet'], de: ['Größen und Umfänge nach Hersteller', 'was alle Pedalpauken geben', 'Oktave erschlossen: der Hersteller nennt nur den Notennamen'] };
	const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
	const midi = (n: string) => { const m = n.match(/^([A-G])([♯♭])?\(?(\d)\)?$/); return m ? STEP[m[1]] + (m[2] === '♯' ? 1 : m[2] === '♭' ? -1 : 0) + 12 * (Number(m[3]) + 1) : NaN; };
	const plain = (n: string) => n.replace(/[()]/g, '');
	const inches = (s: string) => parseFloat(s) + ({ '¼': 0.25, '½': 0.5, '¾': 0.75 }[s.slice(-1)] ?? 0);
	const USUAL = [32, 29, 26, 23, 20];
	const rows = $derived(table.rows.map((r) => ({ maker: r.maker, model: r.model, size: r.size, low: r.low, high: r.high, a: midi(r.low), b: midi(r.high), guess: /\(/.test(r.low), group: USUAL.reduce((p, q) => (Math.abs(q - inches(r.size)) < Math.abs(p - inches(r.size)) ? q : p)), pedal: !/Wiener/.test(r.maker) })).filter((r) => r.a && r.b));
	const groups = $derived(USUAL.map((size) => { const own = rows.filter((r) => r.group === size), pedal = own.filter((r) => r.pedal); return { size, own, a: Math.max(...pedal.map((r) => r.a)), b: Math.min(...pedal.map((r) => r.b)) }; }).filter((g) => g.own.length));
	const LOW = 36, HIGH = 63, at = (m: number) => ((m - LOW) / (HIGH - LOW)) * 100;
	const ticks = [38, 41, 45, 48, 52, 53, 57, 60, 62], NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
	const noted = (m: number) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
</script>

<section>
	<h2>{SAY[lang][0]}</h2>
	<div class="axis" aria-hidden="true"><span></span><div>{#each ticks.filter((t) => t !== 53) as t}<i style="left:{at(t)}%">{noted(t)}</i>{/each}</div></div>
	{#each groups as g (g.size)}
		<div class="group">
			<h3>{g.size}″ <span>{SAY[lang][1]}: {noted(g.a)}–{noted(g.b)}</span></h3>
			<div class="common"><span></span><div><b style="left:{at(g.a - 0.4)}%;width:{at(g.b + 0.4) - at(g.a - 0.4)}%"></b></div></div>
			{#each g.own as r}
				<div class="row"><span>{r.maker} <small>{r.model}{inches(r.size) === g.size ? '' : ` · ${r.size}″`}</small></span><div><em class:guess={r.guess} style="left:{at(r.a - 0.4)}%;width:{at(r.b + 0.4) - at(r.a - 0.4)}%"><u>{plain(r.low)}</u><u>{plain(r.high)}</u></em></div></div>
			{/each}
		</div>
	{/each}
	<p><em class="key"></em> {SAY[lang][2]}. <a href="https://github.com/zzigo/dispomat/blob/main/{table.id}.md">{table.name}</a></p>
</section>

<style>
	section { margin: 26px 0; --w: 270px; } h2 { font-size: 15px; margin: 0 0 8px; } h3 { font-size: 14px; margin: 12px 0 2px; } h3 span { font-weight: normal; color: #6e6a5e; }
	.axis, .row, .common { display: grid; grid-template-columns: var(--w) 1fr; gap: 12px; align-items: center; } .axis > div, .row > div, .common > div { position: relative; height: 22px; } .axis i { position: absolute; transform: translateX(-50%); font: 11px ui-monospace, Menlo, monospace; color: #6e6a5e; }
	.group { position: relative; } .common { position: absolute; inset: 24px 0 0; } .common > div { height: 100%; } .common b { position: absolute; top: 0; bottom: 0; background: #dcd7c5; }
	.row { position: relative; font-size: 13px; } .row > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small { color: #6e6a5e; }
	em { position: absolute; top: 3px; height: 16px; background: #14130f; color: #fff; display: flex; justify-content: space-between; align-items: center; padding: 0 5px; box-sizing: border-box; } em.guess, .key { background: #f1efe6; color: #14130f; border: 1px dashed #14130f; } u { text-decoration: none; font: 11px ui-monospace, Menlo, monospace; }
	p { font-size: 12px; color: #6e6a5e; margin: 12px 0 0; } .key { position: static; display: inline-block; width: 26px; height: 11px; vertical-align: -1px; } a { color: inherit; }
	@media (max-width: 760px) { .axis, .row, .common { grid-template-columns: 1fr; gap: 0; } .axis > span, .common > span { display: none; } .common { inset: 24px 0 0; } .row > span { font-size: 11px; } }
</style>
