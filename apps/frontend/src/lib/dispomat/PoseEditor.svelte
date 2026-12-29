<script lang="ts">
	// Interactive B/W Poser editor for zzigo/dispomat (00-body). Zero 3D dependencies; reads/writes local GLIP_DISPOMAT.
	import { onMount } from 'svelte';
	import type { PoseData, PoseView } from './types';
	import {
		POSE_VERSION, NEUTRAL_ROOT, type VrmBone,
		eulerDegFromQuat, quatFromEulerDeg, mirrorPose, projectPose2D, renderHandSvg, compactPose,
	} from './pose';
	import { parseHandGlb, projectGlbHand2D, type ParsedHandGlb, type FingerId } from './glb-hand';

	let {
		initial,
		folder = '00-body',
		keyName = 'new-pose',
		canSave = false,
		onclose,
		onsaved,
	}: {
		initial?: PoseData;
		folder?: string;
		keyName?: string;
		canSave?: boolean;
		onclose?: () => void;
		onsaved?: (id: string) => void;
	} = $props();

	const clone = (p?: PoseData): PoseData =>
		p ? JSON.parse(JSON.stringify(p)) : { version: POSE_VERSION, view: { preset: 'front' }, root: [...NEUTRAL_ROOT], joints: {} };

	let pose = $state<PoseData>(clone(initial));
	let targetFolder = $state(folder);
	let targetKey = $state(keyName);
	let bone = $state<VrmBone>('rightUpperArm');
	let status = $state('');
	let saving = $state(false);
	let useRig = $state(false);
	let handGlb = $state<ParsedHandGlb | null>(null);
	let rigError = $state('');
	let activeFinger = $state<FingerId | null>(null);
	let drag = $state<{ kind: 'body' | 'wrist' | 'finger'; finger?: (typeof FINGERS)[number]; startX: number; startY: number; startEuler: [number, number, number] } | null>(null);

	onMount(async () => {
		try {
			const r = await fetch('/status/dispomat/asset?path=00-body/hands-rig.glb');
			if (r.ok) handGlb = parseHandGlb(await r.arrayBuffer());
			else rigError = `GLB HTTP ${r.status}`;
		} catch (e) { rigError = e instanceof Error ? e.message : String(e); }
	});

	const EDITABLE: VrmBone[] = [
		'hips', 'spine', 'chest', 'neck', 'head',
		'leftUpperArm', 'leftLowerArm', 'rightUpperArm', 'rightLowerArm',
		'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
	];

	const proj = $derived(projectPose2D(pose));
	const isHand = $derived(Boolean(pose.hand));
	const isRealistic = $derived(pose.style === 'realistic');
	const wristBone = $derived<VrmBone>(pose.hand === 'left' ? 'leftHand' : 'rightHand');
	const wristEuler = $derived(eulerDegFromQuat(pose.joints[wristBone] ?? [0, 0, 0, 1]));
	const glbProj = $derived(isHand && useRig && handGlb ? projectGlbHand2D(handGlb, pose) : null);
	const currentSvg = $derived(isHand ? (glbProj ? glbProj.svg : renderHandSvg(pose)) : proj.svg);
	const fingerHandles = $derived<Record<FingerId, { x: number; y: number }>>(
		glbProj?.handles ?? {
			Thumb: { x: 26, y: 54 }, Index: { x: 38, y: 20 }, Middle: { x: 50, y: 15 }, Ring: { x: 62, y: 20 }, Little: { x: 74, y: 28 },
		}
	);
	const euler = $derived(eulerDegFromQuat(pose.joints[bone] ?? [0, 0, 0, 1]));
	const rootY = $derived(Math.round(((pose.root ?? NEUTRAL_ROOT)[1]) * 100) / 100);
	const viewPreset = $derived<NonNullable<PoseView['preset']>>(pose.view?.preset ?? 'front');

	const FINGERS = [
		{ id: 'Thumb', label: 'pulgar', bones: ['ThumbMetacarpal', 'ThumbProximal', 'ThumbDistal'] },
		{ id: 'Index', label: 'índice', bones: ['IndexProximal', 'IndexIntermediate', 'IndexDistal'] },
		{ id: 'Middle', label: 'medio', bones: ['MiddleProximal', 'MiddleIntermediate', 'MiddleDistal'] },
		{ id: 'Ring', label: 'anular', bones: ['RingProximal', 'RingIntermediate', 'RingDistal'] },
		{ id: 'Little', label: 'meñique', bones: ['LittleProximal', 'LittleIntermediate', 'LittleDistal'] },
	] as const;

	function setMode(mode: 'body' | 'hand') {
		if (mode === 'hand') {
			pose = { version: POSE_VERSION, hand: pose.hand ?? 'right', view: { preset: 'side', azimuth: -82, elevation: 3 }, joints: {} };
			bone = 'rightHand';
		} else {
			pose = { version: POSE_VERSION, view: { preset: 'front' }, root: [...NEUTRAL_ROOT], joints: {} };
			bone = 'rightUpperArm';
		}
	}

	function fingerXY(finger: (typeof FINGERS)[number]): [number, number] {
		const side = pose.hand ?? 'right';
		const b = `${side}${finger.bones[0]}`;
		const [rx, ry] = eulerDegFromQuat(pose.joints[b] ?? [0, 0, 0, 1]);
		return [rx, ry];
	}

	function setFingerXY(finger: (typeof FINGERS)[number], rx: number, ry: number) {
		const side = pose.hand ?? 'right';
		const next = { ...pose.joints };
		const weights = finger.id === 'Thumb' ? [0.45, 0.55, 0.45] : [1.0, 1.05, 0.65];
		finger.bones.forEach((part, idx) => {
			const b = `${side}${part}`;
			if (rx === 0 && ry === 0) delete next[b];
			// X = horizontal spread/abduction (applied mostly at proximal joint), Y = vertical flexion/curl (distributed across phalanges)
			else next[b] = quatFromEulerDeg(idx === 0 ? rx : Math.round(rx * 0.25), Math.round(ry * weights[idx]), 0);
		});
		pose = { ...pose, joints: next };
	}

	function setEuler(rx: number, ry: number, rz: number) {
		const q = quatFromEulerDeg(rx, ry, rz);
		const next = { ...pose.joints };
		if (rx === 0 && ry === 0 && rz === 0) delete next[bone];
		else next[bone] = q;
		pose = { ...pose, joints: next };
	}

	function setRootY(y: number) {
		const r = pose.root ?? [...NEUTRAL_ROOT];
		pose = { ...pose, root: [r[0], Math.round(y * 100) / 100, r[2]] };
	}

	function setView(preset: NonNullable<PoseView['preset']>) {
		pose = { ...pose, view: { preset } };
	}

	function setWristEuler(rx: number, ry: number, rz: number) {
		const next = { ...pose.joints };
		if (rx === 0 && ry === 0 && rz === 0) delete next[wristBone];
		else next[wristBone] = quatFromEulerDeg(rx, ry, rz);
		pose = { ...pose, joints: next };
	}

	function toggleRealistic() {
		pose = { ...pose, style: isRealistic ? 'plain' : 'realistic' };
	}

	function onHandGizmoDown(e: PointerEvent) {
		if (!isHand) return;
		drag = { kind: 'wrist', startX: e.clientX, startY: e.clientY, startEuler: [...wristEuler] as [number, number, number] };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}

	function onFingerHandleDown(e: PointerEvent, f: (typeof FINGERS)[number]) {
		e.stopPropagation();
		activeFinger = f.id;
		const [fx, fy] = fingerXY(f);
		drag = { kind: 'finger', finger: f, startX: e.clientX, startY: e.clientY, startEuler: [fx, fy, 0] };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}

	function onPointerDown(e: PointerEvent, b: VrmBone) {
		e.stopPropagation();
		bone = b;
		drag = { kind: 'body', startX: e.clientX, startY: e.clientY, startEuler: [...euler] as [number, number, number] };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		if (!drag) return;
		const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
		if (drag.kind === 'finger' && drag.finger) {
			const nx = Math.max(-75, Math.min(75, Math.round(drag.startEuler[0] + dx * 0.8)));
			const ny = Math.max(-35, Math.min(95, Math.round(drag.startEuler[1] + dy * 0.9)));
			setFingerXY(drag.finger, nx, ny);
			return;
		}
		if (drag.kind === 'wrist') {
			const rx = Math.max(-175, Math.min(175, Math.round(drag.startEuler[0] + dy * 0.9)));
			const ry = Math.max(-175, Math.min(175, Math.round(drag.startEuler[1] + dx * 0.9)));
			setWristEuler(rx, ry, drag.startEuler[2]);
			return;
		}
		const rx = Math.max(-175, Math.min(175, Math.round(drag.startEuler[0] + dy * 0.9)));
		const rz = Math.max(-175, Math.min(175, Math.round(drag.startEuler[2] + dx * 0.9)));
		setEuler(rx, drag.startEuler[1], rz);
	}

	function onPointerUp() { drag = null; }

	async function copyText(text: string, label: string) {
		await navigator.clipboard.writeText(text);
		status = `${label} copiado`;
		setTimeout(() => (status = ''), 1800);
	}

	async function save() {
		saving = true; status = '';
		try {
			const res = await fetch('/status/dispomat/pose', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ folder: targetFolder, key: targetKey, pose: compactPose(pose), ...(useRig && handGlb ? { svg: currentSvg } : {}) }),
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
			status = `Guardado ${data.id} · ${data.build}`;
			onsaved?.(data.id);
		} catch (e) {
			status = `Error: ${e instanceof Error ? e.message : String(e)}`;
		} finally {
			saving = false;
		}
	}
</script>

<section class="poser" aria-label="Editor de poses">
	<header>
		<b>Poser · {targetFolder}/{targetKey}</b>
		<span class="views">
			<button type="button" class:on={!isHand} onclick={() => setMode('body')}>cuerpo</button>
			<button type="button" class:on={isHand} onclick={() => setMode('hand')}>mano</button>
			{#if isHand}<button type="button" class:on={isRealistic} onclick={toggleRealistic}>realistic</button>{/if}
			{#if isHand}<button type="button" class:on={useRig} disabled={!handGlb} title={rigError || 'Proyectar malla 3D hands-rig.glb'} onclick={() => (useRig = !useRig)}>{handGlb ? '3D rig' : rigError ? '3D rig (!)' : '3D rig…'}</button>{/if}
		</span>
		<span class="views">
			{#each ['front', 'side', 'threequarter', 'top'] as v}
				<button type="button" class:on={viewPreset === v} onclick={() => setView(v as NonNullable<PoseView['preset']>)}>{v}</button>
			{/each}
		</span>
		{#if onclose}<button type="button" onclick={onclose}>cerrar ×</button>{/if}
	</header>

	<div class="body">
		<div class="stage">
			<svg viewBox="0 0 100 100" class="canvas" class:grab={isHand} onpointerdown={onHandGizmoDown} onpointermove={onPointerMove} onpointerup={onPointerUp} onpointercancel={onPointerUp}>
				{#if isHand}
					{#each FINGERS as f}
						{@const h = fingerHandles[f.id]}
						<circle
							cx={h.x} cy={h.y} r={activeFinger === f.id ? 2.8 : 2.1}
							fill={activeFinger === f.id ? '#ff4d5a' : '#111'} stroke="#fff" stroke-width="0.7"
							class="handle" role="button" tabindex="0" aria-label={f.label}
							onpointerdown={(e) => onFingerHandleDown(e, f)}
							onclick={(e) => { e.stopPropagation(); activeFinger = f.id; }}
						/>
					{/each}
				{:else}<line x1="8" y1={proj.bottomY} x2="92" y2={proj.bottomY} stroke="#ddd" stroke-width="0.7" />{/if}
				{@html currentSvg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '')}
				{#if isHand}
					{#each FINGERS as f}
						{@const h = fingerHandles[f.id]}
						<circle
							cx={h.x} cy={h.y} r={activeFinger === f.id ? 2.8 : 2.1}
							fill={activeFinger === f.id ? '#ff4d5a' : '#111'} stroke="#fff" stroke-width="0.7"
							class="handle" role="button" tabindex="0" aria-label={f.label}
							onpointerdown={(e) => onFingerHandleDown(e, f)}
							onclick={(e) => { e.stopPropagation(); activeFinger = f.id; }}
						/>
					{/each}
				{:else}
					{#each EDITABLE as b}
						{@const h = proj.handles[b]}
						<circle
							cx={h.x} cy={h.y} r={bone === b ? 2.6 : 1.7}
							fill={bone === b ? '#e8452c' : '#111'} stroke="#fff" stroke-width="0.6"
							class="handle" role="button" tabindex="0" aria-label={b}
							onpointerdown={(e) => onPointerDown(e, b)}
							onclick={() => (bone = b)}
						/>
					{/each}
				{/if}
			</svg>
			<div class="real-size" title="Legibilidad a 3 mm (tamaño en partitura)">
				<img src={`data:image/svg+xml;utf8,${encodeURIComponent(currentSvg)}`} alt="3mm preview" />
				<span>3 mm</span>
			</div>
		</div>

		<div class="controls">
			<div class="row">
				<label>carpeta <input bind:value={targetFolder} size="9" /></label>
				<label>clave <input bind:value={targetKey} size="14" /></label>
			</div>

			{#if isHand}
				<div class="gizmo-box">
					<small>muñeca XYZ (o arrastrá la mano)</small>
					<label>X (pitch) <span>{wristEuler[0]}°</span>
						<input type="range" min="-175" max="175" value={wristEuler[0]} oninput={(e) => setWristEuler(+e.currentTarget.value, wristEuler[1], wristEuler[2])} />
					</label>
					<label>Y (yaw) <span>{wristEuler[1]}°</span>
						<input type="range" min="-175" max="175" value={wristEuler[1]} oninput={(e) => setWristEuler(wristEuler[0], +e.currentTarget.value, wristEuler[2])} />
					</label>
					<label>Z (roll) <span>{wristEuler[2]}°</span>
						<input type="range" min="-175" max="175" value={wristEuler[2]} oninput={(e) => setWristEuler(wristEuler[0], wristEuler[1], +e.currentTarget.value)} />
					</label>
				</div>
				{#each FINGERS as f}
					{@const [fx, fy] = fingerXY(f)}
					<div class="finger-row" class:active={activeFinger === f.id}>
						<small>{f.label}</small>
						<label>X <span>{fx}°</span>
							<input type="range" min="-75" max="75" value={fx} oninput={(e) => setFingerXY(f, +e.currentTarget.value, fy)} />
						</label>
						<label>Y <span>{fy}°</span>
							<input type="range" min="-35" max="95" value={fy} oninput={(e) => setFingerXY(f, fx, +e.currentTarget.value)} />
						</label>
					</div>
				{/each}
			{:else}
				<label>articulación
					<select bind:value={bone}>
						{#each EDITABLE as b}<option value={b}>{b}</option>{/each}
					</select>
				</label>

				<label>X (flexión) <span>{euler[0]}°</span>
					<input type="range" min="-175" max="175" value={euler[0]} oninput={(e) => setEuler(+e.currentTarget.value, euler[1], euler[2])} />
				</label>
				<label>Y (giro) <span>{euler[1]}°</span>
					<input type="range" min="-175" max="175" value={euler[1]} oninput={(e) => setEuler(euler[0], +e.currentTarget.value, euler[2])} />
				</label>
				<label>Z (abducción) <span>{euler[2]}°</span>
					<input type="range" min="-175" max="175" value={euler[2]} oninput={(e) => setEuler(euler[0], euler[1], +e.currentTarget.value)} />
				</label>
				<label>altura cadera <span>{rootY} m</span>
					<input type="range" min="0.1" max="1.2" step="0.02" value={rootY} oninput={(e) => setRootY(+e.currentTarget.value)} />
				</label>
			{/if}

			<div class="actions">
				<button type="button" onclick={() => setEuler(0, 0, 0)}>reset hueso</button>
				<button type="button" onclick={() => (pose = mirrorPose(pose))}>espejar L↔R</button>
				<button type="button" onclick={() => (pose = clone())}>neutral</button>
				<button type="button" onclick={() => copyText(JSON.stringify(compactPose(pose), null, 2), 'JSON')}>copiar JSON</button>
				<button type="button" onclick={() => copyText(`!legend[ @zzigo/dispomat ${targetFolder}/${targetKey} ]`, '!legend')}>copiar !legend</button>
				<button type="button" onclick={() => copyText(`st 0.5 pose ${targetKey}`, 'SCO pose')}>copiar pose SCO</button>
				{#if canSave}
					<button type="button" class="on" disabled={saving} onclick={save}>{saving ? 'guardando…' : 'guardar en dispomat'}</button>
				{/if}
			</div>
			{#if status}<p class="status">{status}</p>{/if}
		</div>
	</div>
</section>

<style>
	.poser { border: 1px solid var(--text, #111); padding: 12px; margin: 10px 0; background: var(--bg, #fff); }
	header { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 10px; }
	.views { display: flex; } .views button + button { border-left: 0; }
	.body { display: grid; grid-template-columns: minmax(220px, 280px) 1fr; gap: 16px; align-items: start; }
	.stage { position: relative; background: #fff; border: 1px solid var(--border, #ccc); padding: 8px; }
	.canvas { width: 100%; height: auto; display: block; touch-action: none; }
	.canvas.grab { cursor: grab; }
	.gizmo-box { display: grid; gap: 4px; padding: 6px 8px; border: 1px dashed var(--border, #ccc); }
	.gizmo-box small { font-size: 10px; opacity: 0.7; }
	.finger-row { display: grid; grid-template-columns: 52px 1fr 1fr; gap: 6px; align-items: center; padding: 2px 4px; }
	.finger-row.active { background: rgba(255, 77, 90, 0.08); }
	.finger-row small { font-size: 11px; }
	.handle { cursor: grab; }
	.real-size { position: absolute; right: 8px; bottom: 8px; display: flex; align-items: center; gap: 4px; background: #fff; padding: 2px 4px; border: 1px solid #ddd; font-size: 9px; color: #666; }
	.real-size img { width: 3.5mm; height: 3.5mm; }
	.controls { display: grid; gap: 7px; font-size: 12px; }
	.row { display: flex; flex-wrap: wrap; gap: 8px; }
	label { display: grid; gap: 2px; }
	label span { font: 11px ui-monospace, Menlo, monospace; opacity: 0.75; }
	.actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
	button, input, select { font: inherit; border: 1px solid var(--border, #ccc); background: transparent; padding: 3px 8px; color: inherit; }
	button { cursor: pointer; } button.on { background: var(--text, #111); color: var(--bg, #fff); }
	.status { margin: 4px 0 0; font: 11px ui-monospace, Menlo, monospace; color: var(--text-dim, #555); }
	@media (max-width: 700px) { .body { grid-template-columns: 1fr; } }
</style>
