<script lang="ts">
	// syNo's modelled violin, piano, clarinet and timpani, live, with every parameter. The engine is a build of syNo: scripts/syno-models.mts.
	import { onMount } from 'svelte';
	import { ABOUT, GROUPS, LABELS } from './es';
	import { localHost, readAccount } from '$lib/account';

	type Kind = 'violin' | 'piano' | 'clarinet' | 'timpani' | 'bronze';
	/** The timpani are recordings, as `timp` in a score, or the model, as `timpM`. */
	type Source = 'sample' | 'model';
	type Param = { group: string; id: string; label: string; unit: string; min: number; value: number; max: number; about: string };
	type Matter = Record<string, number>;
	type Model = { output: AudioNode; noteOn(m: number, v: number): void; noteOff(m: number): void; gesture(n: string, v: number): void; setMatter(m: Matter): void; allOff(): void; dispose(): void };
	type Engine = { VIOLIN_PARAMS: Param[]; PIANO_PARAMS: Param[]; CLARINET_PARAMS: Param[]; TIMPANI_PARAMS?: Param[]; BRONZE_PARAMS?: Param[]; TIMPANI_BEATERS: string[]; TIMPANI_THINGS: string[]; BRONZE_FAMILIES?: string[]; BRONZE_TECHS_LIVE?: string[]; loadTakes(base: string, init?: RequestInit): Promise<unknown[]>; createRecordedTimpani(ctx: AudioContext, takes: unknown[]): Model; ordinary(p: Param[], c?: Matter): Matter; createLiveModel(ctx: AudioContext, kind: Kind, sources: { worklet: string; worker: () => Worker }, changes?: Matter): Promise<Model> };
	type Preset = { model: Kind; name: string; changes: Matter; source?: Source; hand?: Partial<Record<'place' | 'beater' | 'on' | 'dead', number>> };
	const BASE = '/media/syno-models', STORE = 'glip.models.presets', KINDS: [Kind, string][] = [['violin', 'violín'], ['piano', 'piano'], ['clarinet', 'clarinete'], ['timpani', 'timbales'], ['bronze', 'bronce']];
	const paramsOf = (k: Kind): Param[] => (!engine ? [] : k === 'violin' ? engine.VIOLIN_PARAMS : k === 'piano' ? engine.PIANO_PARAMS : k === 'clarinet' ? engine.CLARINET_PARAMS : k === 'timpani' ? engine.TIMPANI_PARAMS : engine.BRONZE_PARAMS) ?? [];
	const BRONZE_LABEL: Record<string, string> = { cym: 'platillo', cym2: 'platos a2', hihat: 'hi-hat', tamtam: 'tam-tam', gong: 'gong', tigergong: 'gong tigre', bowl: 'cuenco' };
	const BRONZE_TECH_LABEL: Record<string, string> = { hit: 'golpe', bow: 'arco', scrape: 'raspado', sizzle: 'sizzle', choke: 'choke', freeze: 'freeze' };
	const BRONZE_HAND = { family: 0, place: 6, tech: 0, pedal: 1 };
	let bronze = $state({ ...BRONZE_HAND });
	// The recordings may be played but not passed on: they stay behind this site's sign-in, same account as syNo.
	const TAKES = localHost() ? '/local-timpani/' : '/private/samples/timpani/';
	const BEATER: Record<string, string> = { middle: 'media', soft: 'blanda', hard: 'dura', wood: 'madera', metal: 'metal', hand: 'mano', finger: 'dedo', superball: 'superball', bow: 'arco' }, THING: Record<string, string> = { '': 'nada', triangle: 'triángulo', crotale: 'crótalo', cymbal: 'platillo', bowl: 'cuenco' };
	const MALLET: Record<string, string> = { superball: 'S' };
	let source = $state<Source>('sample'), takes: unknown[] | undefined;
	const DRUM = { place: 7, beater: 0, on: 0, dead: 0, bend: 0 };
	let drum = $state({ ...DRUM });

	// The commit goes in the address: Cloudflare keeps these files for hours, and an old worker must not meet a new worklet.
	const file = (name: string) => `${BASE}/${name}?v=${encodeURIComponent(from?.commit ?? '')}`;
	let engine = $state.raw<Engine | null>(null), from = $state<{ commit: string; date: string } | null>(null), problem = $state('');
	let kind = $state<Kind>('violin'), on = $state(false), starting = $state(false);
	const special = $derived(kind === 'timpani' && (drum.on > 0 || drum.beater > 2 || drum.place < 5 || drum.place > 8));
	// Only what differs from the ordinary instrument is kept: that is also what a preset holds.
	let memory = $state<Record<Kind, [Matter, Matter]>>({ violin: [{}, {}], piano: [{}, {}], clarinet: [{}, {}], timpani: [{}, {}], bronze: [{}, {}] }), slot = $state<0 | 1>(0);
	const params = $derived(kind === 'timpani' && source === 'sample' ? [] : paramsOf(kind));
	// syNo writes the violin from 0 to 9, 5 ordinary. Piano and clarinet have no words yet: the same scale is shown so the mapping can be read.
	const WORDS: Record<string, string> = {weight: 'bowweight', bite: 'bowbite', near: 'bownear', hair: 'bowhair', tremble: 'bowshake', vibrato: 'vib', vibratoRate: 'vibvel', finger: 'finger', pluckPlace: 'pluckpos', stick: 'rosinstick', slide: 'rosinslide', fall: 'rosinfall', twist: 'twistvel', twistKeep: 'twistkeep', twistZ: 'twistz', bridge: 'bridge', open: 'nut', size: 'bodysize', ring: 'bodyring', hill: 'bodyhill', top: 'bodytop'};
	const wordOf = (p: Param) => kind === 'violin' ? (WORDS[p.id] ?? p.id) : p.id;
	const heads: Record<Kind, string> = {violin: 'vnmodel', piano: 'pnomodel', clarinet: 'clmodel', timpani: 'timp', bronze: 'cymM'};
	const nine = (p: Param, x: number) => {
		if (Math.abs(x - p.value) < 1e-9) return 5;
		const side = (a: number, b: number) => a > 0 && b / a >= 4 ? Math.log(Math.max(x, 1e-12) / a) / Math.log(b / a) : (b === a ? 0 : (x - a) / (b - a));
		const v = x < p.value ? 5 * side(p.min, p.value) : 5 + 4 * side(p.value, p.max);
		return Math.round(Math.min(9, Math.max(0, v)) * 10) / 10;
	};
	const spell = (n: number) => String(n);
	let travel = $state<{id: string; from: number} | null>(null);
	const LETTER = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
	const scoName = (m: number) => `${LETTER[m % 12]}${Math.floor(m / 12) - 1}`;
	const groups = $derived([...new Set(params.map((p) => p.group))]);
	const changes = $derived(memory[kind][slot]);
	const valueOf = (p: Param) => changes[p.id] ?? p.value;

	let ctx: AudioContext | undefined, model: Model | undefined, out: GainNode | undefined, analyser: AnalyserNode | undefined, serial = 0;
	let volume = $state(0.7), velocity = $state(0.7), octave = $state(4), latch = $state(false), pedal = $state(false), down = $state<number[]>([]), midi = $state('');
	const HAND = { place: 0, level: 0.7, press: 1, bend: 0, pluck: 0 };
	let hand = $state({ ...HAND }), moved = $state(false);

	onMount(() => {
		(async () => {
			try {
				// The stamp decides which copy of the models is asked for: a cached index would keep an old engine under a new page.
				from = await (await fetch(`${BASE}/index.json`, {cache: 'no-store'})).json();
				engine = await import(/* @vite-ignore */ `${location.origin}${file('live-model.js')}`);
				presets = JSON.parse(localStorage.getItem(STORE) ?? '[]').map(read).filter(Boolean);
				if (engine && !engine.CLARINET_PARAMS) problem = 'Recargá la página: estos modelos todavía no tienen el clarinete.';
			} catch { if (!engine) problem = 'No se pudieron cargar los modelos.'; }
		})();
		const quiet = () => { if (!latch) letGo(); };
		window.addEventListener('blur', quiet);
		return () => { window.removeEventListener('blur', quiet); serial++; model?.dispose(); ctx?.close(); cancelAnimationFrame(frame); for (const i of inputs) i.onmidimessage = null; };
	});

	async function start(next: Kind = kind) {
		if (!engine || starting) return;
		problem = ''; starting = true; const mine = ++serial;
		try {
			if (!ctx) {
				ctx = new AudioContext({ latencyHint: 'interactive' });
				// Far from the ordinary instrument the level can jump: the limiter guards ears and loudspeakers.
				const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -8; limit.knee.value = 4; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.12;
				out = ctx.createGain(); analyser = ctx.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.6;
				out.connect(limit).connect(analyser).connect(ctx.destination);
			}
			await ctx.resume(); letGo(); model?.dispose(); model = undefined;
			if (next === 'clarinet' && !engine.CLARINET_PARAMS) throw Error('Recargá la página: estos modelos todavía no tienen el clarinete.');
			if (next === 'timpani' && !engine.TIMPANI_PARAMS) throw Error('Recargá la página: estos modelos todavía no tienen los timbales.');
			const sampled = next === 'timpani' && source === 'sample' && !special;
			if (sampled && !takes) {
				try { takes = await engine.loadTakes(TAKES, { credentials: 'same-origin' }); }
				catch {
					source = 'model';
					const account = await readAccount();
					problem = !account.user
						? 'Las grabaciones piden tu sesión: entrá con tu cuenta, arriba, y volvé a elegir «grabación». Mientras tanto suena el modelo.'
						: !account.pods.includes('sco')
							? 'Las grabaciones piden el permiso SCO de syNo. Mientras tanto suena el modelo.'
							: 'No se pudieron cargar las grabaciones. Mientras tanto suena el modelo.';
				}
			}
			const made = sampled && takes ? engine.createRecordedTimpani(ctx, takes) : await engine.createLiveModel(ctx, next, { worklet: file('worklet.js'), worker: () => new Worker(file('worker.js')) }, $state.snapshot(memory[next][slot]));
			if (mine !== serial) { made.dispose(); return; }
			model = made; model.output.connect(out!); out!.gain.value = volume; on = true;
			if (next === 'violin' && moved) for (const [n, v] of Object.entries(hand)) model.gesture(n, v);
			if (next === 'piano') model.gesture('pedal', pedal ? 1 : 0);
			if (next === 'timpani') for (const [n, v] of Object.entries(drum)) model.gesture(n, v);
			if (next === 'bronze') for (const [n, v] of Object.entries(bronze)) model.gesture(n, v);
			cancelAnimationFrame(frame); draw();
		} catch (e) { on = false; problem = e instanceof Error ? e.message : 'No se pudo encender el sonido.'; } finally { starting = false; }
	}
	async function choose(next: Kind) { if (next === kind || starting) return; letGo(); kind = next; text = ''; travel = null; if (kind === 'timpani') octave = 2; if (on) await start(next); }
	async function pickSource(s: Source) { if (s === source || starting) return; source = s; if (on) await start(); }
	/** What was never recorded is played by the model, as in a score. */
	async function strike(n: keyof typeof DRUM, v: number) { const before = special; drum[n] = v; if (on && source === 'sample' && special !== before) await start(); else if (kind === 'timpani') model?.gesture(n, v); }
	let copied = $state(false);
	async function copyMessage() { try { await navigator.clipboard.writeText(message); copied = true; setTimeout(() => (copied = false), 1200); } catch { copied = false; } }

	// Parameters
	let pending = 0;
	function send() { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => model?.setMatter($state.snapshot(memory[kind][slot]))); }
	function set(p: Param, x: number) {
		if (!Number.isFinite(x)) return;
		x = Math.min(p.max, Math.max(p.min, x));
		const from = nine(p, valueOf(p));
		if (!travel || travel.id !== p.id) travel = {id: p.id, from};
		const { [p.id]: _, ...rest } = memory[kind][slot];
		memory[kind][slot] = x === p.value ? rest : { ...rest, [p.id]: x }; send();
	}
	// A wide range moves by ratios, so that both ends can be reached with care.
	const wide = (p: Param) => p.min > 0 && p.max / p.min >= 12;
	const toSlider = (p: Param, x: number) => (wide(p) ? Math.log(x / p.min) / Math.log(p.max / p.min) : (x - p.min) / (p.max - p.min)) * 1000;
	const fromSlider = (p: Param, s: number) => { const u = s / 1000, x = wide(p) ? p.min * (p.max / p.min) ** u : p.min + u * (p.max - p.min); return p.id === 'strings' ? Math.round(x) : Number(x.toPrecision(4)); };
	const load = (m: Matter) => { memory[kind][slot] = clean(kind, m); send(); };
	const pick = (s: 0 | 1) => { slot = s; send(); };

	// Presets: text to copy, and a list kept in this browser only.
	let presets = $state<Preset[]>([]), name = $state(''), text = $state(''), note = $state('');
	function clean(k: Kind, c: unknown): Matter {
		const all = paramsOf(k), full = engine!.ordinary(all, c && typeof c === 'object' ? (c as Matter) : {});
		return Object.fromEntries(all.filter((p) => full[p.id] !== p.value).map((p) => [p.id, full[p.id]]));
	}
	function read(x: unknown): Preset | null {
		const p = x as Preset; if (!p || (p.model !== 'violin' && p.model !== 'piano' && p.model !== 'clarinet' && p.model !== 'timpani' && p.model !== 'bronze')) return null;
		return { model: p.model, name: String(p.name ?? '').slice(0, 60), changes: clean(p.model, p.changes), ...(p.model === 'timpani' ? { source: p.source === 'model' ? ('model' as const) : ('sample' as const), hand: Object.fromEntries((['place', 'beater', 'on', 'dead'] as const).filter((n) => Number.isFinite(p.hand?.[n])).map((n) => [n, Number(p.hand![n])])) } : {}) };
	}
	const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(presets)); } catch { note = 'Este navegador no deja guardar.'; } };
	const current = (): Preset => ({ model: kind, name: name.trim() || 'sin nombre', changes: $state.snapshot(changes), ...(kind === 'timpani' ? { source, hand: { place: drum.place, beater: drum.beater, on: drum.on, dead: drum.dead } } : {}) });
	function save() { const p = current(); presets = [...presets.filter((q) => q.model !== p.model || q.name !== p.name), p]; note = `Guardado: ${p.name}`; keep(); }
	async function copy() { text = JSON.stringify(current()); try { await navigator.clipboard.writeText(text); note = 'Copiado'; } catch { note = 'Copialo del cuadro'; } }
	async function use(p: Preset) { if (p.model !== kind) await choose(p.model); name = p.name; if (p.model === 'timpani') { drum = { ...DRUM, ...p.hand }; source = p.source ?? 'sample'; memory.timpani[slot] = clean('timpani', p.changes); if (on) await start(); } else load(p.changes); }
	async function paste() { let p: Preset | null = null; try { p = read(JSON.parse(text)); } catch {} if (!p) { note = 'Ese texto no es un preset.'; return; } await use(p); note = `Cargado: ${p.name}`; }

	// Keys, from the screen, the computer and MIDI.
	async function press(m: number, v = velocity) {
		if (!model) return;
		if (latch && down.includes(m)) { release(m, true); return; }
		const before = latch ? [...down] : []; down = [...down.filter((x) => x !== m), m]; model.noteOn(m, v);
		// With the hold on, the violin goes from one key to the next in one bow; the piano gathers a chord.
		if (kind === 'violin' || kind === 'clarinet') for (const x of before) release(x, true);
	}
	function release(m: number, sure = false) { if ((latch && !sure) || !down.includes(m)) return; down = down.filter((x) => x !== m); model?.noteOff(m); }
	function letGo() { for (const m of [...down]) release(m, true); }
	function silence() { down = []; model?.allOff(); }
	const LETTERS = 'awsedftgyhujkolpñ', typed = new Map<string, number>();
	const typing = (e: KeyboardEvent) => (e.target as HTMLElement)?.matches?.('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]');
	function keydown(e: KeyboardEvent) {
		if (!on || e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e)) return;
		const k = e.key.toLowerCase(), i = LETTERS.indexOf(k);
		if (i >= 0) { const m = 12 * (octave + 1) + i; typed.set(k, m); press(m); } else if (k === 'z') octave = Math.max(1, octave - 1); else if (k === 'x') octave = Math.min(7, octave + 1);
	}
	function keyup(e: KeyboardEvent) { const k = e.key.toLowerCase(), m = typed.get(k); if (m !== undefined) { typed.delete(k); release(m); } }
	const NAMES = ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'], BLACK = [1, 3, 6, 8, 10];
	const words = $derived(params.filter((p) => p.id in changes || travel?.id === p.id).map((p) => {
		const now = nine(p, valueOf(p)), word = wordOf(p);
		return travel?.id === p.id && travel.from !== now ? `.${word}${spell(travel.from)}>${spell(now)}` : `.${word}${spell(now)}`;
	}).join(''));
	const pitch = $derived(down.length ? down.map((m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1} · m ${m}${kind === 'clarinet' ? ` · escrito ${NAMES[(m + 2) % 12]}${Math.floor((m + 2) / 12) - 1}` : ''}`).join(', ') : '');
	const message = $derived.by(() => {
		const dyn = down.length ? `v${Math.max(1, Math.round(velocity * 9))}` : '';
		const notes = down.length ? `[m ${down.join(' ')}]` : '';
		// Plain syNo reads the violin words on the head. Interpolation with > is written in sco, on the note.
		if (kind === 'timpani') {
			const b = engine?.TIMPANI_BEATERS[drum.beater] ?? 'middle', on = engine?.TIMPANI_THINGS[drum.on] ?? '';
			const how = `${drum.beater ? `.mallet${MALLET[b] ?? b}` : ''}${drum.place === 7 ? '' : `.node${Math.round(drum.place)}`}`, head = drum.dead ? '{<x>}' : b === 'superball' ? '{<S>}' : on === 'triangle' ? '{<tri>}' : '', lies = on && on !== 'triangle' ? ` muta"${on} on"` : '';
			return `@t ${source === 'sample' ? 'timp' : 'timpM'}\nt[n2 ${(down.length ? down : [43]).map((m, i) => scoName(m) + head + (i ? '' : how) + (drum.bend ? `>${scoName(m + Math.round(drum.bend))}` : '')).join(' ')}]:n4${lies}`;
		}
		const syno = kind === 'clarinet' ? '' : `${heads[kind]}${kind === 'violin' ? words.replace(/[0-9.]+>([0-9.]+)/g, '$1') : ''}${notes}${dyn}`;
		const alias = kind === 'violin' ? 'v' : kind === 'piano' ? 'pno' : 'cl';
		const sounded = down.map((m) => scoName(kind === 'clarinet' ? m + 2 : m));
		// > is sco: the note travels from the value the parameter had to the one it has now.
		const sco = sounded.length ? `${alias}[n4 ${sounded.join(' ')}${kind === 'violin' ? words : ''}]:n4` : '';
		const travelLine = !sounded.length && words.includes('>') ? words : '';
		return [syno || (kind === 'clarinet' ? heads.clarinet : ''), sco, travelLine, kind === 'violin' ? '' : words].filter(Boolean).join('\n') || heads[kind];
	});
	const keys = $derived(Array.from({ length: 25 }, (_, i) => 12 * (octave + 1) + i)), whites = $derived(keys.filter((m) => !BLACK.includes(m % 12)));
	let under: number | null = null;
	function slide(e: PointerEvent) {
		if (!(e.buttons & 1)) return;
		const at = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-midi]'), m = at ? Number(at.dataset.midi) : null;
		if (m === under) return; const old = under; under = m; if (m !== null) press(m); if (old !== null) release(old);
	}
	function lift() { if (under !== null) release(under); under = null; }

	let inputs: MIDIInput[] = [];
	async function connect() {
		if (!navigator.requestMIDIAccess) { midi = 'Este navegador no tiene MIDI; probá con Chrome.'; return; }
		try {
			const access = await navigator.requestMIDIAccess();
			const listen = () => { inputs = [...access.inputs.values()]; for (const i of inputs) i.onmidimessage = hear; midi = inputs.length ? inputs.map((i) => i.name).join(', ') : 'No hay ningún teclado conectado.'; };
			access.onstatechange = listen; listen();
		} catch { midi = 'El navegador no dio permiso para MIDI.'; }
	}
	function hear({ data }: MIDIMessageEvent) {
		if (!data) return; const [status, a = 0, b = 0] = data, type = status & 0xf0;
		if (type === 0x90 && b) press(a, b / 127); else if (type === 0x80 || type === 0x90) release(a);
		else if (type === 0xb0 && a === 64) setPedal(b >= 64); else if (type === 0xb0 && a === 1 && kind === 'violin') { const p = params.find((q) => q.id === 'vibrato'); if (p) set(p, (b / 127) * 60); }
		else if (type === 0xb0 && (a === 120 || a === 123)) silence();
		else if (type === 0xe0) { const bend = ((((b << 7) | a) - 8192) / 8192) * (kind === 'timpani' ? 7 : 2); if (kind === 'timpani') strike('bend', bend); else gesture('bend', bend); } else if (type === 0xd0) gesture('press', 1 + 5 * (a / 127) ** 2);
	}
	function setPedal(x: boolean) { pedal = x; if (kind === 'piano') model?.gesture('pedal', x ? 1 : 0); }
	function gesture(n: keyof typeof HAND, v: number) { hand[n] = v; if (n === 'level' || n === 'place') moved = true; if (kind === 'violin') model?.gesture(n, v); }

	/** The bow goes back to its place, and the keys decide the dynamic again. */
	function ordinaryBow() { hand = { ...HAND }; moved = false; if (kind === 'violin') for (const [n, v] of Object.entries({ ...HAND, level: -1 })) model?.gesture(n, v); }

	// The bow: across, from the bridge to the fingerboard; upwards, faster.
	function bow(e: PointerEvent) {
		if (e.type === 'pointerdown') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); else if (!(e.buttons & 1)) return;
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect(), u = (x: number) => Math.min(1, Math.max(0, x));
		gesture('place', Number((u((e.clientX - r.left) / r.width) * 3 - 1.5).toFixed(3))); gesture('level', Number((1 - u((e.clientY - r.top) / r.height)).toFixed(3)));
		if (e.pointerType === 'pen' && e.pressure) gesture('press', Number((0.1 + 5.9 * e.pressure ** 2).toFixed(2)));
	}
	function bowKeys(e: KeyboardEvent) {
		const d: Record<string, [number, number]> = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }, s = d[e.key]; if (!s) return; e.preventDefault();
		gesture('place', Math.min(1.5, Math.max(-1.5, Number((hand.place + s[0]).toFixed(3))))); gesture('level', Math.min(1, Math.max(0, Number((hand.level + s[1]).toFixed(3)))));
	}

	// Waveform, held still at a rising zero, and spectrum from 30 Hz to 16 kHz.
	let wave = $state<HTMLCanvasElement>(), spectrum = $state<HTMLCanvasElement>(), frame = 0;
	const LOW = 30, HIGH = 16000, FLOOR = -100, xOf = (f: number, w: number) => (Math.log(f / LOW) / Math.log(HIGH / LOW)) * w;
	const time = new Float32Array(8192), bins = new Float32Array(4096);
	function draw() {
		frame = requestAnimationFrame(draw); if (!analyser || !ctx || !wave || !spectrum) return;
		const ink = getComputedStyle(wave).color, prepare = (c: HTMLCanvasElement) => { const d = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } const g = c.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.strokeStyle = g.fillStyle = ink; g.font = '10px system-ui'; return { g, w, h }; };
		analyser.getFloatTimeDomainData(time); analyser.getFloatFrequencyData(bins);
		{
			const { g, w, h } = prepare(wave), n = Math.round(ctx.sampleRate * 0.025); let from = 0, peak = 0.02;
			for (let i = 0; i < time.length; i++) peak = Math.max(peak, Math.abs(time[i]));
			for (let i = 1; i < time.length - n; i++) if (time[i - 1] < 0 && time[i] >= 0) { from = i; break; }
			g.beginPath(); for (let i = 0; i < n; i++) g.lineTo((i / n) * w, h / 2 - (time[from + i] / peak) * h * 0.45); g.stroke();
		}
		{
			const { g, w, h } = prepare(spectrum); g.globalAlpha = 0.25;
			for (const f of [100, 1000, 10000]) { const x = xOf(f, w); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
			g.globalAlpha = 0.6; for (const f of [100, 1000, 10000]) g.fillText(f < 1000 ? `${f}` : `${f / 1000}k`, xOf(f, w) + 3, 10); g.globalAlpha = 1;
			g.beginPath(); for (let i = Math.ceil((LOW * 8192) / ctx.sampleRate); i < bins.length; i++) { const f = (i * ctx.sampleRate) / 8192; if (f > HIGH) break; g.lineTo(xOf(f, w), Math.min(h, Math.max(0, (bins[i] / FLOOR) * h))); } g.stroke();
		}
	}
	$effect(() => { if (out) out.gain.value = volume; });
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} onpointermove={slide} onpointerup={lift} onpointercancel={lift} />

<div class="monitor">
	<div class="row">
		<div class="tabs" role="group" aria-label="modelo">{#each KINDS as [k, n]}<button aria-pressed={kind === k} disabled={starting} onclick={() => choose(k)}>{n}</button>{/each}</div>
		<button class="main" disabled={!engine || starting || on} onclick={() => start()}>{starting ? 'encendiendo…' : on ? 'encendido' : 'encender'}</button>
		<button disabled={!on} onclick={silence}>silencio</button>
		<button onclick={connect}>conectar MIDI</button>
		<label>volumen <input type="range" min="0" max="1" step="0.01" bind:value={volume} /></label>
		{#if midi}<span class="dim" role="status">{midi}</span>{/if}
	</div>
	{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

	<div class="scopes">
		<figure><canvas bind:this={wave} aria-label="forma de onda"></canvas><figcaption>onda · 25 ms</figcaption></figure>
		<div class="side">
			<div class="message">
				<div class="said"><span class="dim">{pitch || 'sin tecla'}</span><button type="button" class="clip" aria-label="copiar el mensaje" title={copied ? 'copiado' : 'copiar'} onclick={copyMessage}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5" y="3" width="8" height="10" rx="1" fill="none" stroke="currentColor"/><path d="M3 5.5V13h7" fill="none" stroke="currentColor"/></svg></button></div>
				<code>{message}</code>
				{#if kind === 'piano' || kind === 'clarinet'}<span class="dim">0 a 9, 5 ordinario. syNo todavía no lee estas palabras del piano ni del clarinete.</span>{/if}
			</div>
			<figure><canvas bind:this={spectrum} aria-label="espectro"></canvas><figcaption>espectro · Hz, 0 a −100 dB</figcaption></figure>
		</div>
	</div>

	<div class="row">
		<button onclick={() => (octave = Math.max(1, octave - 1))} aria-label="octava más grave">−8ª</button><span class="dim">do{octave}</span><button onclick={() => (octave = Math.min(7, octave + 1))} aria-label="octava más aguda">+8ª</button>
		<label>fuerza de la tecla <input type="range" min="0.05" max="1" step="0.01" bind:value={velocity} /></label>
		<label><input type="checkbox" checked={latch} onchange={(e) => { latch = e.currentTarget.checked; if (!latch) letGo(); }} /> sostener</label>
		{#if kind === 'piano'}<label><input type="checkbox" checked={pedal} onchange={(e) => setPedal(e.currentTarget.checked)} /> pedal</label>{/if}
		<span class="dim">también con las teclas <code>a w s e d f…</code>, y <code>z x</code> para la octava</span>
	</div>
	<div class="keys" class:off={!on} style:--n={whites.length}>
		{#each keys as m (m)}
			{@const black = BLACK.includes(m % 12)}
			<button data-midi={m} class:black class:down={down.includes(m)} disabled={!on} style:--i={whites.filter((w) => w < m).length} aria-label={`${NAMES[m % 12]}${Math.floor(m / 12) - 1}`} onpointerdown={(e) => { if (e.button) return; under = m; press(m); }} onkeydown={(e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press(m); } }} onkeyup={(e) => { if (e.key === 'Enter' || e.key === ' ') release(m); }}></button>
		{/each}
	</div>

	{#if kind === 'violin'}
		<div class="bowing">
			<div class="bow" role="slider" tabindex="0" aria-label="arco: a los lados, lugar; hacia arriba, velocidad" aria-valuenow={hand.level} aria-valuemin="0" aria-valuemax="1" aria-valuetext={`lugar ${hand.place}, velocidad ${hand.level}`} onpointerdown={bow} onpointermove={bow} onkeydown={bowKeys}>
				<i style:left={`${((hand.place + 1.5) / 3) * 100}%`} style:top={`${(1 - hand.level) * 100}%`}></i><span>puente</span><span>ordinario</span><span>diapasón</span>
			</div>
			<div class="hand">
				<label>presión <input type="range" min="0.05" max="8" step="0.01" value={hand.press} oninput={(e) => gesture('press', e.currentTarget.valueAsNumber)} /> <output>{hand.press.toFixed(2)}</output></label>
				<label>glissando <input type="range" min="-12" max="12" step="0.05" value={hand.bend} oninput={(e) => gesture('bend', e.currentTarget.valueAsNumber)} /> <output>{hand.bend.toFixed(2)}</output></label>
				<label><input type="checkbox" checked={hand.pluck > 0} onchange={(e) => gesture('pluck', e.currentTarget.checked ? 1 : 0)} /> pizzicato</label>
				<p class="dim">Tocá una tecla, o dejala con <em>sostener</em>, y mové el arco: a los lados cambia el lugar, hacia arriba la velocidad.</p>
				<button onclick={ordinaryBow}>arco ordinario</button>
			</div>
		</div>
	{:else if kind === 'timpani'}
		<div class="drums">
			<div class="row"><span>sonido</span><div class="tabs" role="group" aria-label="sonido de los timbales"><button aria-pressed={source === 'sample'} disabled={starting} onclick={() => pickSource('sample')}>grabación · timp</button><button aria-pressed={source === 'model'} disabled={starting} onclick={() => pickSource('model')}>modelo · timpM</button></div>
				{#if source === 'sample' && special}<span class="dim">esto no está grabado: suena el modelo, igual que con <code>timp</code> en una partitura</span>{/if}</div>
			<div class="row"><span>baqueta</span><div class="tabs" role="group" aria-label="baqueta">{#each engine?.TIMPANI_BEATERS ?? [] as b, i}<button aria-pressed={drum.beater === i} disabled={starting} onclick={() => strike('beater', i)}>{BEATER[b] ?? b}</button>{/each}</div></div>
			<div class="row"><span>sobre el parche</span><div class="tabs" role="group" aria-label="objeto sobre el parche">{#each engine?.TIMPANI_THINGS ?? [] as o, i}<button aria-pressed={drum.on === i} disabled={starting} onclick={() => strike('on', i)}>{THING[o] ?? o}</button>{/each}</div>
				<label><input type="checkbox" checked={!!drum.dead} onchange={(e) => strike('dead', e.currentTarget.checked ? 1 : 0)} /> golpe muerto ×</label></div>
			<div class="row"><label>lugar, del centro al borde <input type="range" min="0" max="9" step="1" value={drum.place} oninput={(e) => strike('place', e.currentTarget.valueAsNumber)} /> <output>{drum.place}</output></label>
				<label>pedal <input type="range" min="-7" max="7" step="0.05" value={drum.bend} oninput={(e) => strike('bend', e.currentTarget.valueAsNumber)} ondblclick={() => strike('bend', 0)} /> <output>{drum.bend.toFixed(2)}</output></label></div>
			<p class="dim">Cinco timbales, de re2 a si3. Siguen sonando al soltar la tecla; el superball y el arco paran con ella. Grabaciones: Jack McKenzie, Pianobook.</p>
		</div>
	{:else if kind === 'bronze'}
		<div class="drums">
			<div class="row"><span>instrumento</span><div class="tabs" role="group" aria-label="familia de bronce">{#each engine?.BRONZE_FAMILIES ?? [] as f, i}<button aria-pressed={bronze.family === i} disabled={starting} onclick={() => { bronze.family = i; model?.gesture('family', i); }}>{BRONZE_LABEL[f] ?? f}</button>{/each}</div></div>
			<div class="row"><span>técnica</span><div class="tabs" role="group" aria-label="técnica de bronce">{#each engine?.BRONZE_TECHS_LIVE ?? [] as t, i}<button aria-pressed={bronze.tech === i} disabled={starting} onclick={() => { bronze.tech = i; model?.gesture('tech', i); }}>{BRONZE_TECH_LABEL[t] ?? t}</button>{/each}</div></div>
			<div class="row"><label>lugar (campana → borde) <input type="range" min="0" max="9" step="1" value={bronze.place} oninput={(e) => { bronze.place = e.currentTarget.valueAsNumber; model?.gesture('place', bronze.place); }} /> <output>{bronze.place}</output></label>
				{#if (engine?.BRONZE_FAMILIES?.[bronze.family]) === 'hihat'}<label>pedal hi-hat <input type="range" min="0" max="1" step="0.02" value={bronze.pedal} oninput={(e) => { bronze.pedal = e.currentTarget.valueAsNumber; model?.gesture('pedal', bronze.pedal); }} /> <output>{bronze.pedal.toFixed(2)}</output></label>{/if}</div>
			<p class="dim">Siete idiófonos de bronce en un motor modal de filtros fasor con cascada no lineal. En gong, gong tigre y cuenco la tecla afina la fundamental; en arco elige el parcial.</p>
		</div>
	{:else if kind === 'clarinet'}<p class="dim">Las teclas son la altura que suena, un tono bajo lo escrito. Una tecla con otra todavía abajo liga y cambia la digitación. El aliento sigue a la fuerza de la tecla.</p>
	{:else}<p class="dim">Martillo, cuerdas y caída cambian desde la próxima tecla; la tabla armónica, enseguida.</p>{/if}

	<div class="row">
		<div class="tabs" role="group" aria-label="memoria"><button aria-pressed={slot === 0} onclick={() => pick(0)}>A</button><button aria-pressed={slot === 1} onclick={() => pick(1)}>B</button></div>
		<button onclick={() => { memory[kind][slot ? 0 : 1] = { ...$state.snapshot(changes) }; note = `Copiado a ${slot ? 'A' : 'B'}`; }}>copiar a {slot ? 'A' : 'B'}</button>
		<button disabled={!Object.keys(changes).length} onclick={() => load({})}>todo ordinario</button>
		<span class="dim">{Object.keys(changes).length} cambios sobre {params.length} parámetros</span>
	</div>
	<div class="groups">
		{#each groups as g (kind + g)}
			<fieldset><legend>{GROUPS[g] ?? g}</legend>
				{#each params.filter((p) => p.group === g) as p (p.id)}
					{@const x = valueOf(p)}
					<div class="param" class:changed={p.id in changes} title={ABOUT[p.id] ?? p.about}>
						<label for={`m-${kind}-${p.id}`}><span>{LABELS[p.label] ?? p.label}{#if p.unit}<small>{' '}{p.unit}</small>{/if}</span><i>.{wordOf(p)}</i></label>
						<input id={`m-${kind}-${p.id}`} type="range" min="0" max="1000" step={p.id === 'strings' ? 1000 / 3 : 1} value={toSlider(p, x)} oninput={(e) => set(p, fromSlider(p, e.currentTarget.valueAsNumber))} ondblclick={() => set(p, p.value)} />
						<input type="number" aria-label={`${LABELS[p.label] ?? p.label}, valor`} min={p.min} max={p.max} step="any" value={x} onchange={(e) => { set(p, e.currentTarget.valueAsNumber); e.currentTarget.value = String(valueOf(p)); }} />
						<button disabled={!(p.id in changes)} aria-label={`${LABELS[p.label] ?? p.label}: volver a ${p.value}`} onclick={() => set(p, p.value)}>↺</button>
					</div>
				{/each}
			</fieldset>
		{/each}
	</div>

	<h3>Presets <span class="dim">· quedan sólo en este navegador; el texto sirve para pasarlos</span></h3>
	<div class="row"><input placeholder="nombre" maxlength="60" bind:value={name} aria-label="nombre del preset" /><button disabled={!engine} onclick={save}>guardar</button><button disabled={!engine} onclick={copy}>copiar como texto</button>{#if note}<span class="dim" role="status">{note}</span>{/if}</div>
	<div class="row"><textarea rows="2" placeholder={'{"model":"violin","name":"…","changes":{…}}'} bind:value={text} aria-label="preset como texto"></textarea><button disabled={!engine || !text.trim()} onclick={paste}>cargar texto</button></div>
	{#if presets.length}<ul>{#each presets as p}<li><button onclick={() => use(p)}>{p.name}</button> <span class="dim">{KINDS.find(([k]) => k === p.model)![1]}{p.model === 'timpani' ? (p.source === 'model' ? ' · modelo' : ' · grabación') : ''}</span> <button aria-label={`borrar ${p.name}`} onclick={() => { if (confirm(`¿Borrar ${p.name}?`)) { presets = presets.filter((q) => q !== p); keep(); } }}>×</button></li>{/each}</ul>{/if}
	{#if from}<p class="dim">Modelos de syNo <code>{from.commit}</code> ({from.date}) · piano a partir de coopiano, © 2026 Peter Cooper, <a href={`${BASE}/coopiano-MIT.txt`}>licencia MIT</a></p>{/if}
</div>

<style>
	.monitor { display: grid; gap: 12px; } h3 { font-size: 14px; margin: 10px 0 0; } .dim { color: var(--text-dim, #777); font-weight: normal; } p { margin: 0; } .problem { color: var(--accent, #c00); } code { font: 12px ui-monospace, Menlo, monospace; }
	button, input, textarea { font: inherit; color: inherit; border: 1px solid var(--border, #ccc); background: transparent; } button { padding: 3px 10px; cursor: pointer; } button:disabled { opacity: 0.45; cursor: default; } input:not([type='range']):not([type='checkbox']), textarea { padding: 3px 6px; } textarea { flex: 1; min-width: 200px; font: 12px ui-monospace, Menlo, monospace; }
	input[type='range'] { padding: 0; border: 0; accent-color: var(--text, #111); min-width: 0; } :is(button, input, textarea, .bow):focus-visible { outline: 2px solid var(--accent, #e8452c); outline-offset: 1px; }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; } .row label { display: flex; align-items: center; gap: 6px; } .tabs { display: flex; } .tabs button + button { border-left: 0; } [aria-pressed='true'] { background: var(--text, #111); color: var(--bg, #fff); }
	.scopes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } figure { margin: 0; } canvas { display: block; width: 100%; height: 130px; border: 1px solid var(--border, #ccc); } figcaption { font-size: 11px; color: var(--text-dim, #777); }
	.side { display: grid; gap: 8px; align-content: start; } .message { display: grid; gap: 4px; border: 1px solid var(--border, #ccc); padding: 6px 8px; min-height: 52px; } .said { display: flex; justify-content: space-between; align-items: center; gap: 8px; } .message code { font: italic 12px/1.35 ui-monospace, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; } .clip { padding: 2px 6px; display: grid; place-items: center; }
	.param label { display: grid; gap: 1px; min-width: 0; } .param i { font: italic 11px ui-monospace, Menlo, monospace; color: var(--text-dim, #777); font-weight: normal; }
	.keys { position: relative; height: 110px; touch-action: none; user-select: none; } .keys button { position: absolute; top: 0; padding: 0; height: 100%; width: calc(100% / var(--n)); left: calc(100% / var(--n) * var(--i)); background: #fff; border-color: #999; } .keys button.black { height: 62%; width: calc(60% / var(--n)); left: calc(100% / var(--n) * var(--i) - 30% / var(--n)); background: #1b1b1b; z-index: 1; } .keys button.down { background: var(--accent, #e8452c); } .keys.off { opacity: 0.4; }
	.bowing { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .bow { position: relative; height: 180px; border: 1px solid var(--border, #ccc); touch-action: none; cursor: crosshair; display: flex; justify-content: space-between; align-items: flex-end; padding: 4px 6px; font-size: 11px; color: var(--text-dim, #777); } .bow i { position: absolute; width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: var(--accent, #e8452c); pointer-events: none; }
	.drums { display: grid; gap: 10px; } .drums .tabs { flex-wrap: wrap; } .drums .row > span:first-child { min-width: 108px; }
	.hand { display: grid; gap: 8px; align-content: start; justify-items: start; } .hand label { display: flex; gap: 8px; align-items: center; } output { font-variant-numeric: tabular-nums; }
	.groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 12px; align-items: start; } fieldset { border: 1px solid var(--border, #ddd); margin: 0; padding: 6px 10px 10px; min-width: 0; } legend { font-weight: 600; font-size: 12px; }
	.param { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 72px 28px; gap: 6px; align-items: center; padding: 2px 0; font-size: 12px; } .param small { color: var(--text-dim, #777); } .param button { padding: 2px 0; } .param input[type='number'] { width: 100%; box-sizing: border-box; font-variant-numeric: tabular-nums; } .changed label { font-weight: 600; }
	ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 16px; }
	@media (max-width: 800px) { .scopes, .bowing { grid-template-columns: 1fr; } .groups { grid-template-columns: minmax(0, 1fr); } }
</style>
