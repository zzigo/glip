<script lang="ts">
	// A page a player opens from the legend of a score: what the technique is, how it is done, how it sounds.
	import type { Lang, Technique } from '$lib/dispomat/types';
	import type { PageData } from './$types';
	import Ranges from '$lib/dispomat/Ranges.svelte';

	let { data }: { data: PageData } = $props();
	const LANGS: Lang[] = ['es', 'en', 'nb', 'de'];
	const SAY = {
		es: { need: 'Hace falta', how: 'Cómo se hace', see: 'Cómo se ve', hear: 'Cómo suena', write: 'En la partitura', source: 'Fuente', draft: 'texto sin revisar', wait: 'Solo local: faltan los derechos', none: 'Todavía sin video ni sonido.', more: 'Más' },
		en: { need: 'You need', how: 'How to do it', see: 'How it looks', hear: 'How it sounds', write: 'In the score', source: 'Source', draft: 'text not checked yet', wait: 'Local only: rights not settled', none: 'No film or sound yet.', more: 'More' },
		nb: { need: 'Du trenger', how: 'Slik gjør du', see: 'Slik ser det ut', hear: 'Slik klinger det', write: 'I partituret', source: 'Kilde', draft: 'ikke kontrollert tekst', wait: 'Bare lokalt: rettigheter ikke avklart', none: 'Ingen film eller lyd ennå.', more: 'Mer' },
		de: { need: 'Man braucht', how: 'So geht es', see: 'So sieht es aus', hear: 'So klingt es', write: 'In der Partitur', source: 'Quelle', draft: 'Text noch nicht geprüft', wait: 'Nur lokal: Rechte nicht geklärt', none: 'Noch kein Film und kein Ton.', more: 'Mehr' }
	};
	let lang = $state<Lang>('es');
	$effect(() => { const own = navigator.language.slice(0, 2); if (own === 'no') lang = 'nb'; else if ((LANGS as string[]).includes(own)) lang = own as Lang; });
	const say = $derived(SAY[lang]), t = $derived(data.technique);
	const name = (f: { instrument?: string; names?: Partial<Record<Lang, string>> } | null) => (lang === 'en' ? undefined : f?.names?.[lang]) ?? f?.instrument ?? '';
	const src = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
	const pictures = (x: Technique) => x.symbols?.map((s) => s.svg) ?? (data.previews[x.id] ? [data.previews[x.id]] : []);
	const files = $derived([...(t?.media ?? []), ...(t?.pending ?? [])]);
	const film = (f: string) => /\.(mp4|webm)$/i.test(f), url = (f: string) => `/status/dispomat/asset?path=${encodeURIComponent(f)}`;
	/** triangle-up.mp4 → up */
	const label = (f: string) => f.split('/')[1].replace(/\.\w+$/, '').slice(t!.key.length + 1).replace(/-/g, ' ');
	/** The whole gesture first, then its parts. */
	const films = $derived(files.filter(film).sort((a, b) => Number(!!label(a)) - Number(!!label(b)))), sounds = $derived(files.filter((f) => !film(f)));
	const words = (x: Technique) => (x.sco === undefined ? [] : Array.isArray(x.sco) ? x.sco : [x.sco]);
	const written = (w: string) => (/^(mallet|node)/.test(w) ? `.${w}` : ({ 'head.tri': '<tri>', 'head.S': '<S>', 'head.x': '<x>' } as Record<string, string>)[w] ?? w);
	const crumbs = $derived((t ? `${data.at}/${t.key}` : data.at).split('/').map((p, i, all) => ({ p, to: '/' + all.slice(0, i + 1).join('/') })));
	const groups = $derived([...new Set(data.techniques.map((x) => x.axis ?? ''))].map((a) => ({ a, own: data.techniques.filter((x) => (x.axis ?? '') === a) })));
</script>

<svelte:head>
	<title>{t ? (t.name ?? t.key) : name(data.folder) || data.at} · {data.at}</title>
	<meta name="description" content={t?.text[lang] ?? t?.text.en ?? ''} />
</svelte:head>

{#snippet picture(x: Technique)}
	{#each pictures(x) as svg}<img src={src(svg)} alt={x.name ?? x.key} />{:else}<i>{x.print ?? x.key}</i>{/each}
{/snippet}

<main>
	<header>
		<nav aria-label="ruta">{#each crumbs as c, i}{#if i}<span>/</span>{/if}<a href={c.to} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.p}</a>{/each}</nav>
		<div class="langs">{#each LANGS as l}<button class:on={lang === l} aria-pressed={lang === l} onclick={() => (lang = l)}>{l}</button>{/each}</div>
	</header>

	{#if t}
		<div class="top" class:alone={!films.length}>
			<div>
				<div class="sign">{@render picture(t)}</div>
				<h1>{t.name ?? t.key}{#if t.term}{' '}<small>{t.term}</small>{/if}</h1>
				<p class="text">{t.text[lang] ?? t.text.en}</p>
				{#if t.draft?.includes(lang)}<p class="dim">{say.draft}</p>{/if}
				{#if t.needs}<h2>{say.need}</h2><ul>{#each t.needs[lang] ?? t.needs.en ?? [] as n}<li>{n}</li>{/each}</ul>{/if}
				{#if t.do}<h2>{say.how}</h2><ol>{#each t.do[lang] ?? t.do.en ?? [] as n}<li>{n}</li>{/each}</ol>{/if}
			</div>
			{#if films.length}
				<section aria-label={say.see}>
					{#if t.pending?.length}<p class="wait">{say.wait}</p>{/if}
					<div class="films">
						<!-- svelte-ignore a11y_media_has_caption -->
						{#each films as f, i (f)}<figure class:main={!i}><video src="{url(f)}#t=0.3" controls playsinline preload="metadata"></video>{#if label(f)}<figcaption>{label(f)}</figcaption>{/if}</figure>{/each}
					</div>
				</section>
			{/if}
		</div>
		{#if sounds.length}<h2>{say.hear}</h2>{#if !films.length && t.pending?.length}<p class="wait">{say.wait}</p>{/if}
			<div class="sounds">{#each sounds as f (f)}<label><span>{label(f) || t.name}</span><audio src={url(f)} controls preload="metadata"></audio></label>{/each}</div>{/if}
		{#if !files.length && t.do}<p class="dim">{say.none}</p>{/if}
		<dl>
			{#if words(t).length}<dt>{say.write}</dt><dd>{#each words(t) as w}<code>{written(w)}</code> {/each}</dd>{/if}
			{#if t.source}<dt>{say.source}</dt><dd>{t.source}{#if t.license} · {t.license}{/if}</dd>{/if}
			<dt>{say.more}</dt><dd><a href="/status#glyphs/{t.id}">glyphs</a> · <a href="https://github.com/zzigo/dispomat/blob/main/{t.id}.md">dispomat</a></dd>
		</dl>
	{:else}
		<h1>{name(data.folder) || data.at}</h1>
		{#if data.under.length}<ul class="under">{#each data.under as f}<li><a href="/{f.path}">{name(f)}</a></li>{/each}</ul>{/if}
	{/if}

	{#each data.tables as table (table.id)}{#if table.rows[0]?.low}<Ranges {table} {lang} />{/if}{/each}

	{#if !t}
		{#each groups as g (g.a)}
			{#if g.a}<h2>{g.a}</h2>{/if}
			<div class="grid">
				{#each g.own as x (x.id)}
					<a href="/{data.at}/{x.key}" class="card"><span class="pic">{@render picture(x)}</span><b>{x.name ?? x.key}</b><code>{x.key}</code>{#if x.media || x.pending || x.do}<small>{[(x.media ?? x.pending)?.some(film) && '▶ video', (x.media ?? x.pending)?.some((f) => !film(f)) && '♪', x.do && say.how.toLowerCase()].filter(Boolean).join(' · ')}</small>{/if}</a>
				{/each}
			</div>
		{/each}
	{/if}
</main>

<style>
	:global(html), :global(body) { background: #f1efe6; }
	main { max-width: 1040px; margin: 0 auto; padding: 18px 20px 60px; color: #14130f; font: 16px/1.5 system-ui, sans-serif; }
	header { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 22px; }
	nav { font: 14px ui-monospace, Menlo, monospace; display: flex; gap: 6px; flex-wrap: wrap; } a { color: inherit; } nav a { text-decoration: none; } nav a:hover, nav a[aria-current] { text-decoration: underline; }
	.langs { display: flex; } button { font: 13px ui-monospace, Menlo, monospace; border: 1px solid #14130f; background: transparent; color: inherit; padding: 6px 11px; cursor: pointer; } button + button { border-left: 0; } button.on { background: #14130f; color: #f1efe6; }
	h1 { font-size: 30px; line-height: 1.15; margin: 14px 0 8px; } h1 small { font-weight: normal; font-size: 18px; } h2 { font-size: 15px; margin: 24px 0 6px; }
	.text { font-size: 18px; max-width: 34em; margin: 0; } .dim { color: #6e6a5e; font-size: 13px; margin: 4px 0; } .wait { font-size: 13px; margin: 0 0 8px; padding: 3px 9px; border: 1px dashed #b3431f; color: #b3431f; display: inline-block; }
	ul, ol { margin: 0; padding-left: 1.3em; } li { margin: 3px 0; }
	.top { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 380px); gap: 34px; } .top.alone { grid-template-columns: 1fr; }
	.sign { background: #fff; padding: 14px 18px; display: inline-flex; gap: 14px; align-items: center; min-height: 64px; } .sign img { height: 74px; max-width: 260px; object-fit: contain; } i { font: italic 20px 'IBM Plex Mono', ui-monospace, monospace; }
	.films { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; } figure { margin: 0; } figure.main { grid-column: 1 / -1; } video { width: 100%; display: block; background: #14130f; max-height: 66vh; } figcaption { font: 12px ui-monospace, Menlo, monospace; padding-top: 3px; }
	.sounds { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; } .sounds label { display: grid; gap: 3px; font: 12px ui-monospace, Menlo, monospace; } audio { width: 100%; }
	dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 16px; margin: 28px 0 0; padding-top: 14px; border-top: 1px solid #c9c4b3; font-size: 14px; } dt { color: #6e6a5e; } dd { margin: 0; } code { font: 13px ui-monospace, Menlo, monospace; }
	.under { list-style: none; padding: 0; display: flex; gap: 10px; flex-wrap: wrap; } .under a { display: block; border: 1px solid #14130f; padding: 8px 16px; text-decoration: none; } .under a:hover { background: #14130f; color: #f1efe6; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; } .card { display: grid; align-content: start; gap: 1px; text-decoration: none; padding-bottom: 8px; border: 1px solid #c9c4b3; } .card:hover { border-color: #14130f; } .card > :not(.pic) { padding: 0 9px; } .card b { font-size: 13px; line-height: 1.25; margin-top: 6px; } .card code { font-size: 11px; color: #6e6a5e; } .card small { font-size: 11px; }
	.pic { background: #fff; height: 78px; display: flex; align-items: center; justify-content: center; padding: 10px; gap: 6px; overflow: hidden; text-align: center; box-sizing: border-box; } .pic img { height: 100%; min-width: 0; max-width: 100%; object-fit: contain; } .pic i { font-size: 15px; line-height: 1.2; }
	@media (max-width: 760px) { .top { grid-template-columns: minmax(0, 1fr); } .top section { order: -1; } }
</style>
