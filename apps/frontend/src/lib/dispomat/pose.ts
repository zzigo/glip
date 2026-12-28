// Canonical VRM humanoid skeleton, quaternion FK/Euler conversion, mirror, and B/W capsule SVG projector for glip Poser.
// Mirrors dispomat/tools/pose.mjs with zero external dependencies.
import type { PoseData, PoseView } from './types';

export const POSE_VERSION = 'pose/0';

export const VRM_FINGER_BONES = [
	'leftThumbMetacarpal', 'leftThumbProximal', 'leftThumbDistal',
	'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
	'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
	'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
	'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
	'rightThumbMetacarpal', 'rightThumbProximal', 'rightThumbDistal',
	'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
	'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
	'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
	'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
] as const;

export const VRM_BONES = [
	'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
	'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
	'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
	'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
	'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
	...VRM_FINGER_BONES,
] as const;

export type VrmBone = (typeof VRM_BONES)[number];
export type Quat = [number, number, number, number];
export type Vec3 = [number, number, number];

export const VRM_BONE_SET = new Set<string>(VRM_BONES);

export const SKELETON: Record<VrmBone, { parent: VrmBone | null; offset: Vec3 }> = {
	hips:          { parent: null,           offset: [0, 0, 0] },
	spine:         { parent: 'hips',         offset: [0, 0.12, 0] },
	chest:         { parent: 'spine',        offset: [0, 0.16, 0] },
	upperChest:    { parent: 'chest',        offset: [0, 0.14, 0] },
	neck:          { parent: 'upperChest',   offset: [0, 0.10, 0] },
	head:          { parent: 'neck',         offset: [0, 0.12, 0] },
	leftShoulder:  { parent: 'upperChest',   offset: [0.07, 0.06, 0] },
	leftUpperArm:  { parent: 'leftShoulder', offset: [0.11, -0.02, 0] },
	leftLowerArm:  { parent: 'leftUpperArm', offset: [0, -0.28, 0] },
	leftHand:      { parent: 'leftLowerArm', offset: [0, -0.26, 0] },
	rightShoulder: { parent: 'upperChest',   offset: [-0.07, 0.06, 0] },
	rightUpperArm: { parent: 'rightShoulder',offset: [-0.11, -0.02, 0] },
	rightLowerArm: { parent: 'rightUpperArm',offset: [0, -0.28, 0] },
	rightHand:     { parent: 'rightLowerArm',offset: [0, -0.26, 0] },
	leftUpperLeg:  { parent: 'hips',         offset: [0.095, -0.04, 0] },
	leftLowerLeg:  { parent: 'leftUpperLeg', offset: [0, -0.42, 0] },
	leftFoot:      { parent: 'leftLowerLeg', offset: [0, -0.40, 0] },
	leftToes:      { parent: 'leftFoot',     offset: [0, -0.04, 0.14] },
	rightUpperLeg: { parent: 'hips',         offset: [-0.095, -0.04, 0] },
	rightLowerLeg: { parent: 'rightUpperLeg',offset: [0, -0.42, 0] },
	rightFoot:     { parent: 'rightLowerLeg',offset: [0, -0.40, 0] },
	rightToes:     { parent: 'rightFoot',    offset: [0, -0.04, 0.14] },
	leftThumbMetacarpal:    { parent: 'leftHand',               offset: [-0.036, 0.028, 0.012] },
	leftThumbProximal:      { parent: 'leftThumbMetacarpal',    offset: [-0.018, 0.032, 0.008] },
	leftThumbDistal:        { parent: 'leftThumbProximal',      offset: [-0.010, 0.026, 0.004] },
	leftIndexProximal:      { parent: 'leftHand',               offset: [-0.028, 0.088, 0.002] },
	leftIndexIntermediate:  { parent: 'leftIndexProximal',      offset: [0, 0.034, 0] },
	leftIndexDistal:        { parent: 'leftIndexIntermediate',  offset: [0, 0.024, 0] },
	leftMiddleProximal:     { parent: 'leftHand',               offset: [-0.009, 0.093, 0] },
	leftMiddleIntermediate: { parent: 'leftMiddleProximal',     offset: [0, 0.038, 0] },
	leftMiddleDistal:       { parent: 'leftMiddleIntermediate', offset: [0, 0.026, 0] },
	leftRingProximal:       { parent: 'leftHand',               offset: [0.011, 0.089, -0.002] },
	leftRingIntermediate:   { parent: 'leftRingProximal',       offset: [0, 0.034, 0] },
	leftRingDistal:         { parent: 'leftRingIntermediate',   offset: [0, 0.024, 0] },
	leftLittleProximal:     { parent: 'leftHand',               offset: [0.029, 0.080, -0.005] },
	leftLittleIntermediate: { parent: 'leftLittleProximal',     offset: [0, 0.027, 0] },
	leftLittleDistal:       { parent: 'leftLittleIntermediate', offset: [0, 0.020, 0] },
	rightThumbMetacarpal:    { parent: 'rightHand',               offset: [0.036, 0.028, 0.012] },
	rightThumbProximal:      { parent: 'rightThumbMetacarpal',    offset: [0.018, 0.032, 0.008] },
	rightThumbDistal:        { parent: 'rightThumbProximal',      offset: [0.010, 0.026, 0.004] },
	rightIndexProximal:      { parent: 'rightHand',               offset: [0.028, 0.088, 0.002] },
	rightIndexIntermediate:  { parent: 'rightIndexProximal',      offset: [0, 0.034, 0] },
	rightIndexDistal:        { parent: 'rightIndexIntermediate',  offset: [0, 0.024, 0] },
	rightMiddleProximal:     { parent: 'rightHand',               offset: [0.009, 0.093, 0] },
	rightMiddleIntermediate: { parent: 'rightMiddleProximal',     offset: [0, 0.038, 0] },
	rightMiddleDistal:       { parent: 'rightMiddleIntermediate', offset: [0, 0.026, 0] },
	rightRingProximal:       { parent: 'rightHand',               offset: [-0.011, 0.089, -0.002] },
	rightRingIntermediate:   { parent: 'rightRingProximal',       offset: [0, 0.034, 0] },
	rightRingDistal:         { parent: 'rightRingIntermediate',   offset: [0, 0.024, 0] },
	rightLittleProximal:     { parent: 'rightHand',               offset: [-0.029, 0.080, -0.005] },
	rightLittleIntermediate: { parent: 'rightLittleProximal',     offset: [0, 0.027, 0] },
	rightLittleDistal:       { parent: 'rightLittleIntermediate', offset: [0, 0.020, 0] },
};

export const NEUTRAL_ROOT: Vec3 = [0, 0.9, 0];

export const VIEW_PRESETS: Record<'front' | 'side' | 'threequarter' | 'top', { azimuth: number; elevation: number }> = {
	front:        { azimuth: 0,   elevation: 4 },
	side:         { azimuth: -90, elevation: 4 },
	threequarter: { azimuth: -35, elevation: 8 },
	top:          { azimuth: 0,   elevation: 82 },
};

const ID_Q: Quat = [0, 0, 0, 1];
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
const round2 = (n: number) => Math.round(n * 100) / 100;

export const quatNorm = (q: Quat) => Math.hypot(q[0], q[1], q[2], q[3]);

export function quatNormalize(q: Quat): Quat {
	const n = quatNorm(q);
	return n > 1e-9 ? [q[0] / n, q[1] / n, q[2] / n, q[3] / n] : [0, 0, 0, 1];
}

export function quatMul(a: Quat, b: Quat): Quat {
	const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
	return [
		aw * bx + ax * bw + ay * bz - az * by,
		aw * by - ax * bz + ay * bw + az * bx,
		aw * bz + ax * by - ay * bx + az * bw,
		aw * bw - ax * bx - ay * by - az * bz,
	];
}

export function quatRotateVec(q: Quat, v: Vec3): Vec3 {
	const [qx, qy, qz, qw] = q, [vx, vy, vz] = v;
	const tx = 2 * (qy * vz - qz * vy);
	const ty = 2 * (qz * vx - qx * vz);
	const tz = 2 * (qx * vy - qy * vx);
	return [vx + qw * tx + (qy * tz - qz * ty), vy + qw * ty + (qz * tx - qx * tz), vz + qw * tz + (qx * ty - qy * tx)];
}

export function quatFromEulerDeg(rx = 0, ry = 0, rz = 0): Quat {
	const d = Math.PI / 360;
	const cx = Math.cos(rx * d), sx = Math.sin(rx * d);
	const cy = Math.cos(ry * d), sy = Math.sin(ry * d);
	const cz = Math.cos(rz * d), sz = Math.sin(rz * d);
	const q = quatNormalize([
		sx * cy * cz + cx * sy * sz,
		cx * sy * cz - sx * cy * sz,
		cx * cy * sz + sx * sy * cz,
		cx * cy * cz - sx * sy * sz,
	]);
	return [round4(q[0]), round4(q[1]), round4(q[2]), round4(q[3])];
}

/** Approximate intrinsic XYZ Euler degrees from a unit quaternion (for UI sliders). */
export function eulerDegFromQuat(q: Quat): Vec3 {
	const [x, y, z, w] = quatNormalize(q);
	const m11 = 1 - 2 * (y * y + z * z), m12 = 2 * (x * y - z * w), m13 = 2 * (x * z + y * w);
	const m22 = 1 - 2 * (x * x + z * z), m23 = 2 * (y * z - x * w);
	const m32 = 2 * (y * z + x * w), m33 = 1 - 2 * (x * x + y * y);
	const sy = Math.max(-1, Math.min(1, m13));
	const ry = Math.asin(sy);
	let rx = 0, rz = 0;
	if (Math.abs(sy) < 0.9999) {
		rx = Math.atan2(-m23, m33);
		rz = Math.atan2(-m12, m11);
	} else {
		rx = Math.atan2(m32, m22);
	}
	const k = 180 / Math.PI;
	return [Math.round(rx * k), Math.round(ry * k), Math.round(rz * k)];
}

export function mirrorBoneName(name: string): string {
	if (name.startsWith('left')) return 'right' + name.slice(4);
	if (name.startsWith('right')) return 'left' + name.slice(5);
	return name;
}

export function mirrorQuat(q: Quat): Quat {
	const clean = (v: number) => (Object.is(v, -0) ? 0 : round4(v));
	return [clean(q[0]), clean(-q[1]), clean(-q[2]), clean(q[3])];
}

export function mirrorPose(pose: PoseData): PoseData {
	const joints: Record<string, Quat> = {};
	for (const [bone, q] of Object.entries(pose.joints ?? {})) joints[mirrorBoneName(bone)] = mirrorQuat(q);
	const root = pose.root ? ([-pose.root[0], pose.root[1], pose.root[2]].map((v) => (Object.is(v, -0) ? 0 : round4(v))) as Vec3) : undefined;
	return {
		version: pose.version ?? POSE_VERSION,
		...(pose.hand ? { hand: pose.hand === 'right' ? 'left' : 'right' } : {}),
		...(pose.style ? { style: pose.style } : {}),
		...(pose.view ? { view: { ...pose.view } } : {}),
		...(root ? { root } : {}),
		joints,
		...(pose.props?.length ? {
			props: pose.props.map((p) => ({
				...p,
				bone: mirrorBoneName(p.bone),
				...(p.position ? { position: [-p.position[0], p.position[1], p.position[2]] as Vec3 } : {}),
				...(p.rotation ? { rotation: mirrorQuat(p.rotation) } : {}),
			})),
		} : {}),
	};
}

export function solveFK(pose: PoseData): Record<VrmBone, { pos: Vec3; rot: Quat }> {
	const root = pose.root ?? NEUTRAL_ROOT;
	const joints = pose.joints ?? {};
	const world = {} as Record<VrmBone, { pos: Vec3; rot: Quat }>;
	for (const bone of VRM_BONES) {
		const def = SKELETON[bone];
		const localQ = joints[bone] ? quatNormalize(joints[bone]) : ID_Q;
		if (!def.parent) {
			world[bone] = { pos: [...root] as Vec3, rot: localQ };
		} else {
			const p = world[def.parent];
			const d = quatRotateVec(p.rot, def.offset);
			world[bone] = { pos: [p.pos[0] + d[0], p.pos[1] + d[1], p.pos[2] + d[2]], rot: quatMul(p.rot, localQ) };
		}
	}
	return world;
}

const CAPSULES: [VrmBone, VrmBone, number][] = [
	['hips', 'upperChest', 0.085],
	['leftUpperArm', 'leftLowerArm', 0.042], ['leftLowerArm', 'leftHand', 0.034],
	['rightUpperArm', 'rightLowerArm', 0.042], ['rightLowerArm', 'rightHand', 0.034],
	['leftUpperLeg', 'leftLowerLeg', 0.056], ['leftLowerLeg', 'leftFoot', 0.044], ['leftFoot', 'leftToes', 0.032],
	['rightUpperLeg', 'rightLowerLeg', 0.056], ['rightLowerLeg', 'rightFoot', 0.044], ['rightFoot', 'rightToes', 0.032],
];

function projectPoint(p: Vec3, azDeg: number, elDeg: number): Vec3 {
	const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
	const ca = Math.cos(-az), sa = Math.sin(-az);
	const x1 = p[0] * ca + p[2] * sa, y1 = p[1], z1 = -p[0] * sa + p[2] * ca;
	const ce = Math.cos(el), se = Math.sin(el);
	return [-x1, y1 * ce - z1 * se, y1 * se + z1 * ce];
}

function capsulePath(x1: number, y1: number, x2: number, y2: number, r: number): string | null {
	const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
	if (len < 0.25) return null;
	const nx = (-dy / len) * r, ny = (dx / len) * r, rr = round2(r);
	return `M${round2(x1 + nx)} ${round2(y1 + ny)} L${round2(x2 + nx)} ${round2(y2 + ny)} A${rr} ${rr} 0 0 0 ${round2(x2 - nx)} ${round2(y2 - ny)} L${round2(x1 - nx)} ${round2(y1 - ny)} A${rr} ${rr} 0 0 0 ${round2(x1 + nx)} ${round2(y1 + ny)} Z`;
}

export function projectPose2D(pose: PoseData, viewOverride?: PoseView) {
	const world = solveFK(pose);
	const presetName = viewOverride?.preset ?? pose.view?.preset ?? 'front';
	const preset = VIEW_PRESETS[presetName] ?? VIEW_PRESETS.front;
	const az = viewOverride?.azimuth ?? pose.view?.azimuth ?? preset.azimuth;
	const el = viewOverride?.elevation ?? pose.view?.elevation ?? preset.elevation;

	const proj = {} as Record<VrmBone, Vec3>;
	for (const bone of VRM_BONES) proj[bone] = projectPoint(world[bone].pos, az, el);

	const headRadiusM = 0.115;
	const headCenter: Vec3 = [proj.head[0], proj.head[1] + 0.05, proj.head[2]];

	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	const expand = (x: number, y: number, r: number) => {
		if (x - r < minX) minX = x - r;
		if (x + r > maxX) maxX = x + r;
		if (y - r < minY) minY = y - r;
		if (y + r > maxY) maxY = y + r;
	};
	expand(headCenter[0], headCenter[1], headRadiusM);
	for (const [a, b, r] of CAPSULES) { expand(proj[a][0], proj[a][1], r); expand(proj[b][0], proj[b][1], r); }

	const pad = 10, w = Math.max(0.25, maxX - minX), h = Math.max(0.25, maxY - minY);
	const scale = (100 - 2 * pad) / Math.max(w, h);
	const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
	const toX = (x: number) => round2(50 + (x - cx) * scale);
	const toY = (y: number) => round2(50 - (y - cy) * scale);

	const handles = {} as Record<VrmBone, { x: number; y: number }>;
	for (const bone of VRM_BONES) handles[bone] = { x: toX(proj[bone][0]), y: toY(proj[bone][1]) };

	const items: { z: number; svg: string }[] = [];
	for (const [a, b, r] of CAPSULES) {
		const pa = proj[a], pb = proj[b], z = (pa[2] + pb[2]) / 2;
		const x1 = toX(pa[0]), y1 = toY(pa[1]), x2 = toX(pb[0]), y2 = toY(pb[1]), sr = Math.max(2.2, r * scale);
		const d = capsulePath(x1, y1, x2, y2, sr);
		items.push(d
			? { z, svg: `<path d="${d}" fill="#fff" stroke="#000" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>` }
			: { z, svg: `<circle cx="${x1}" cy="${y1}" r="${round2(sr)}" fill="#fff" stroke="#000" stroke-width="3.2"/>` });
	}
	items.push({ z: headCenter[2] + 0.02, svg: `<circle cx="${toX(headCenter[0])}" cy="${toY(headCenter[1])}" r="${round2(Math.max(4.5, headRadiusM * scale))}" fill="#fff" stroke="#000" stroke-width="3.2"/>` });
	items.sort((a, b) => a.z - b.z);

	const bottomY = round2(Math.min(96, 50 + (cy - minY) * scale));
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-anchor-x="50" data-anchor-y="${bottomY}">\n${items.map((i) => `  ${i.svg}`).join('\n')}\n</svg>\n`;
	return { svg, handles, bottomY };
}

export function renderHandSvg(pose: PoseData, viewOverride?: PoseView): string {
	const joints = pose.joints ?? {};
	const hasLeft = Object.keys(joints).some((b) => b.startsWith('left'));
	const hasRight = Object.keys(joints).some((b) => b.startsWith('right'));
	const side: 'right' | 'left' = pose.hand ?? (hasLeft && !hasRight ? 'left' : 'right');
	const sgn = side === 'right' ? 1 : -1;
	const wristBone: VrmBone = side === 'right' ? 'rightHand' : 'leftHand';
	const wristQ = joints[wristBone] ? quatNormalize(joints[wristBone]) : ID_Q;

	const presetName = viewOverride?.preset ?? pose.view?.preset ?? 'front';
	const preset = VIEW_PRESETS[presetName] ?? VIEW_PRESETS.front;
	const az = viewOverride?.azimuth ?? pose.view?.azimuth ?? preset.azimuth;
	const el = viewOverride?.elevation ?? pose.view?.elevation ?? preset.elevation;

	const localPos = (p: Vec3, rot: Quat, off: Vec3): Vec3 => {
		const d = quatRotateVec(rot, off);
		return [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
	};

	const fingerDefs: { bones: VrmBone[]; tip: Vec3; r: [number, number, number] }[] = [
		{ bones: [`${side}LittleProximal`, `${side}LittleIntermediate`, `${side}LittleDistal`] as VrmBone[], tip: [0, 0.017, 0], r: [0.0085, 0.0075, 0.0065] },
		{ bones: [`${side}RingProximal`, `${side}RingIntermediate`, `${side}RingDistal`] as VrmBone[], tip: [0, 0.020, 0], r: [0.0095, 0.0085, 0.007] },
		{ bones: [`${side}MiddleProximal`, `${side}MiddleIntermediate`, `${side}MiddleDistal`] as VrmBone[], tip: [0, 0.022, 0], r: [0.010, 0.009, 0.0075] },
		{ bones: [`${side}IndexProximal`, `${side}IndexIntermediate`, `${side}IndexDistal`] as VrmBone[], tip: [0, 0.020, 0], r: [0.0098, 0.0088, 0.0072] },
		{ bones: [`${side}ThumbMetacarpal`, `${side}ThumbProximal`, `${side}ThumbDistal`] as VrmBone[], tip: [sgn * 0.004, 0.022, 0.003], r: [0.0125, 0.0105, 0.0088] },
	];

	const wPos: Vec3 = [0, 0, 0];
	const palmPts3D: Vec3[] = ([
		[sgn * -0.026, -0.055, -0.004], [sgn * -0.024, 0.0, -0.004], [sgn * -0.036, 0.078, -0.005],
		[sgn * -0.012, 0.094, 0.0], [sgn * 0.034, 0.088, 0.002], [sgn * 0.042, 0.040, 0.010],
		[sgn * 0.030, -0.002, 0.006], [sgn * 0.026, -0.055, 0.004],
	] as Vec3[]).map((p) => localPos(wPos, wristQ, p));

	const projPalm = palmPts3D.map((p) => projectPoint(p, az, el));
	const projFingers = fingerDefs.map((f) => {
		const pts: Vec3[] = [];
		let p = wPos, rot = wristQ;
		for (const b of f.bones) { p = localPos(p, rot, SKELETON[b].offset); rot = quatMul(rot, joints[b] ? quatNormalize(joints[b]) : ID_Q); pts.push(p); }
		pts.push(localPos(p, rot, f.tip));
		return { ...f, proj: pts.map((pt) => projectPoint(pt, az, el)) };
	});

	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	const expand = (x: number, y: number, r = 0.01) => {
		if (x - r < minX) minX = x - r;
		if (x + r > maxX) maxX = x + r;
		if (y - r < minY) minY = y - r;
		if (y + r > maxY) maxY = y + r;
	};
	for (const p of projPalm) expand(p[0], p[1], 0.012);
	for (const f of projFingers) for (let i = 0; i < f.proj.length; i++) expand(f.proj[i][0], f.proj[i][1], f.r[Math.min(i, 2)]);

	const pad = 9, w = Math.max(0.08, maxX - minX), h = Math.max(0.08, maxY - minY);
	const scale = (100 - 2 * pad) / Math.max(w, h), cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
	const toX = (x: number) => round2(50 + (x - cx) * scale), toY = (y: number) => round2(50 - (y - cy) * scale);

	const fingerSilhouette = (pts2: [number, number][], radii: number[]) => {
		const leftSide: [number, number][] = [], rightSide: [number, number][] = [];
		for (let i = 0; i < pts2.length; i++) {
			const prev = pts2[Math.max(0, i - 1)], next = pts2[Math.min(pts2.length - 1, i + 1)];
			const dx = next[0] - prev[0], dy = next[1] - prev[1], len = Math.hypot(dx, dy) || 1;
			const nx = -dy / len, ny = dx / len, r = radii[i];
			leftSide.push([round2(pts2[i][0] + nx * r), round2(pts2[i][1] + ny * r)]);
			rightSide.push([round2(pts2[i][0] - nx * r), round2(pts2[i][1] - ny * r)]);
		}
		const tipR = round2(radii[radii.length - 1]), baseR = round2(radii[0]);
		const l0 = leftSide[0], rLast = rightSide[rightSide.length - 1];
		let d = `M${l0[0]} ${l0[1]}`;
		for (let i = 1; i < leftSide.length; i++) d += ` L${leftSide[i][0]} ${leftSide[i][1]}`;
		d += ` A${tipR} ${tipR} 0 0 0 ${rLast[0]} ${rLast[1]}`;
		for (let i = rightSide.length - 2; i >= 0; i--) d += ` L${rightSide[i][0]} ${rightSide[i][1]}`;
		return `${d} A${baseR} ${baseR} 0 0 0 ${l0[0]} ${l0[1]} Z`;
	};

	const items: { z: number; svg: string }[] = [];
	const realistic = pose.style === 'realistic';
	const outerW = realistic ? '1.35' : '2.8', fingerW = realistic ? '1.25' : '2.6', skinFill = realistic ? '#f4f2ee' : '#fff';
	const palmZ = projPalm.reduce((s, p) => s + p[2], 0) / projPalm.length;
	const p2 = projPalm.map((p) => [toX(p[0]), toY(p[1])]);
	let palmSvg = `<path d="M${p2[0][0]} ${p2[0][1]} ${p2.slice(1).map((pt) => `L${pt[0]} ${pt[1]}`).join(' ')} Z" fill="${skinFill}" stroke="#000" stroke-width="${outerW}" stroke-linejoin="round" stroke-linecap="round"/>`;
	if (realistic) {
		const cxP = round2((p2[2][0] + p2[4][0] + p2[5][0] + p2[6][0]) / 4);
		const cyP = round2((p2[2][1] + p2[4][1] + p2[5][1] + p2[6][1]) / 4);
		palmSvg += `\n  <path d="M${p2[5][0]} ${p2[5][1]} Q${cxP} ${cyP} ${p2[6][0]} ${p2[6][1]}" fill="none" stroke="#000" stroke-width="0.65" stroke-dasharray="2.2 1.6" stroke-linecap="round" opacity="0.7"/>`;
		palmSvg += `\n  <path d="M${round2((p2[2][0] + p2[3][0]) / 2)} ${round2((p2[2][1] + p2[3][1]) / 2 + 4)} Q${cxP} ${round2(cyP - 2)} ${round2((p2[4][0] + p2[5][0]) / 2)} ${round2((p2[4][1] + p2[5][1]) / 2)}" fill="none" stroke="#000" stroke-width="0.6" stroke-dasharray="2 1.6" stroke-linecap="round" opacity="0.55"/>`;
	}
	items.push({ z: palmZ, svg: palmSvg });

	for (const f of projFingers) {
		const z = f.proj.reduce((s, p) => s + p[2], 0) / f.proj.length;
		const pts2 = f.proj.map((p) => [toX(p[0]), toY(p[1])] as [number, number]);
		const radii = [f.r[0], f.r[1], f.r[2], f.r[2] * 0.82].map((r) => Math.max(1.8, r * scale));
		let inner = `<path d="${fingerSilhouette(pts2, radii)}" fill="${skinFill}" stroke="#000" stroke-width="${fingerW}" stroke-linejoin="round" stroke-linecap="round"/>`;
		for (const j of [1, 2]) {
			const a = pts2[j - 1], b = pts2[j + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
			const nx = (-dy / len) * radii[j] * 0.52, ny = (dx / len) * radii[j] * 0.52;
			inner += realistic
				? `\n  <line x1="${round2(pts2[j][0] - nx)}" y1="${round2(pts2[j][1] - ny)}" x2="${round2(pts2[j][0] + nx)}" y2="${round2(pts2[j][1] + ny)}" stroke="#000" stroke-width="0.65" stroke-dasharray="1.8 1.3" stroke-linecap="round" opacity="0.75"/>`
				: `\n  <line x1="${round2(pts2[j][0] - nx)}" y1="${round2(pts2[j][1] - ny)}" x2="${round2(pts2[j][0] + nx)}" y2="${round2(pts2[j][1] + ny)}" stroke="#000" stroke-width="1.3" stroke-linecap="round"/>`;
		}
		if (realistic) {
			const tip = pts2[3], prev = pts2[2], dx = tip[0] - prev[0], dy = tip[1] - prev[1], len = Math.hypot(dx, dy) || 1;
			const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
			const nr = radii[3] * 0.62, nl = Math.min(len * 0.45, radii[3] * 1.15);
			const bx = tip[0] - ux * nl, by = tip[1] - uy * nl;
			const n1x = round2(bx + nx * nr), n1y = round2(by + ny * nr);
			const n2x = round2(tip[0] + nx * nr * 0.72), n2y = round2(tip[1] + ny * nr * 0.72);
			const n3x = round2(tip[0] - nx * nr * 0.72), n3y = round2(tip[1] - ny * nr * 0.72);
			const n4x = round2(bx - nx * nr), n4y = round2(by - ny * nr);
			inner += `\n  <path d="M${n1x} ${n1y} L${n2x} ${n2y} A${round2(nr * 0.8)} ${round2(nr * 0.8)} 0 0 0 ${n3x} ${n3y} L${n4x} ${n4y} Q${round2(bx)} ${round2(by)} ${n1x} ${n1y} Z" fill="#fff" stroke="#000" stroke-width="0.75" stroke-linejoin="round"/>`;
		}
		items.push({ z, svg: inner });
	}
	items.sort((a, b) => a.z - b.z);
	const bottomY = round2(Math.min(96, 50 + (cy - minY) * scale));
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-anchor-x="50" data-anchor-y="${bottomY}">\n${items.map((i) => `  ${i.svg}`).join('\n')}\n</svg>\n`;
}

export function renderPoseSvg(pose: PoseData, viewOverride?: PoseView): string {
	return pose.hand ? renderHandSvg(pose, viewOverride) : projectPose2D(pose, viewOverride).svg;
}

/** Drop identity joints so .pose.json stores only what differs from neutral. */
export function compactPose(pose: PoseData): PoseData {
	const joints: Record<string, Quat> = {};
	for (const [bone, q] of Object.entries(pose.joints ?? {})) {
		const n = quatNormalize(q);
		if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) > 1e-3) {
			joints[bone] = [round4(n[0]), round4(n[1]), round4(n[2]), round4(n[3])];
		}
	}
	return {
		version: pose.version || POSE_VERSION,
		...(pose.hand ? { hand: pose.hand } : {}),
		...(pose.style === 'realistic' ? { style: 'realistic' } : {}),
		...(pose.view ? { view: pose.view } : {}),
		...(pose.root ? { root: pose.root.map((v) => round4(v)) as Vec3 } : {}),
		joints,
		...(pose.props?.length ? { props: pose.props } : {}),
	};
}
