// Pure-TS Linear Blend Skinning (LBS) + silhouette/crease SVG projector for 00-body/hands-rig.glb (80 KB, 51 VRM 1.0 joints).
// Zero external dependencies: runs in <2 ms in browser or Node and outputs dispomat-compliant flat B/W SVG.
import type { PoseData, PoseView } from './types';
import { VIEW_PRESETS, quatMul, quatNormalize, type Quat, type Vec3 } from './pose';

interface GltfNode { name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }
interface GltfAccessor { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }
interface GltfBufferView { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }

export interface ParsedHandGlb {
	nodes: GltfNode[];
	parents: number[];
	jointNodes: number[];
	jointNames: string[];
	ibm: Float32Array;
	positions: Float32Array;
	joints0: Uint16Array;
	weights0: Float32Array;
	indices: Uint32Array;
	rightTris: number[];
	leftTris: number[];
}

const COMP_SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readAccessor(gltf: { accessors: GltfAccessor[]; bufferViews: GltfBufferView[] }, bin: DataView, idx: number): Float32Array | Uint16Array | Uint32Array {
	const acc = gltf.accessors[idx], bv = gltf.bufferViews[acc.bufferView];
	const comps = COMP_SIZE[acc.type] ?? 1;
	const off = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
	const total = acc.count * comps;
	if (acc.componentType === 5126) {
		const out = new Float32Array(total);
		for (let i = 0; i < total; i++) out[i] = bin.getFloat32(off + i * 4, true);
		return out;
	}
	if (acc.componentType === 5123) {
		const out = new Uint16Array(total);
		for (let i = 0; i < total; i++) out[i] = bin.getUint16(off + i * 2, true);
		return out;
	}
	if (acc.componentType === 5121) {
		const out = new Uint16Array(total);
		for (let i = 0; i < total; i++) out[i] = bin.getUint8(off + i);
		return out;
	}
	const out = new Uint32Array(total);
	for (let i = 0; i < total; i++) out[i] = bin.getUint32(off + i * 4, true);
	return out;
}

/** Parse hands-rig.glb once into typed arrays for fast real-time CPU skinning. */
export function parseHandGlb(buffer: ArrayBuffer): ParsedHandGlb {
	const dv = new DataView(buffer);
	const jsonLen = dv.getUint32(12, true);
	const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
	const binOff = 20 + jsonLen + 8;
	const binLen = dv.getUint32(20 + jsonLen, true);
	const bin = new DataView(buffer, binOff, binLen);

	const prim = gltf.meshes[0].primitives[0];
	const positions = readAccessor(gltf, bin, prim.attributes.POSITION) as Float32Array;
	const joints0 = readAccessor(gltf, bin, prim.attributes.JOINTS_0) as Uint16Array;
	const weights0 = readAccessor(gltf, bin, prim.attributes.WEIGHTS_0) as Float32Array;
	const rawIdx = readAccessor(gltf, bin, prim.indices);
	const indices = new Uint32Array(rawIdx.length);
	for (let i = 0; i < rawIdx.length; i++) indices[i] = rawIdx[i];

	const skin = gltf.skins[0];
	const jointNodes: number[] = skin.joints;
	const nodes: GltfNode[] = gltf.nodes;
	const jointNames = jointNodes.map((n) => nodes[n]?.name ?? '');
	const ibm = readAccessor(gltf, bin, skin.inverseBindMatrices) as Float32Array;

	const parents = new Array<number>(nodes.length).fill(-1);
	nodes.forEach((n, i) => { for (const c of n.children ?? []) parents[c] = i; });

	// Pre-filter triangles belonging to each hand (hand + fingers + distal wrist)
	const isHandJoint = (name: string, side: 'right' | 'left') =>
		name.startsWith(side) && !name.includes('Shoulder') && !name.includes('UpperArm') && !name.includes('LowerArm');
	const isThumbOrFinger = (name: string, side: 'right' | 'left') =>
		isHandJoint(name, side) || name.startsWith(side === 'right' ? 'RightHand' : 'LeftHand');

	const rightTris: number[] = [], leftTris: number[] = [];
	const vHandWeight = (vi: number, side: 'right' | 'left') => {
		let w = 0;
		for (let k = 0; k < 4; k++) {
			const ji = joints0[vi * 4 + k], wt = weights0[vi * 4 + k];
			if (wt > 0 && isThumbOrFinger(jointNames[ji] ?? '', side)) w += wt;
		}
		return w;
	};
	for (let t = 0; t < indices.length; t += 3) {
		const a = indices[t], b = indices[t + 1], c = indices[t + 2];
		if (vHandWeight(a, 'right') > 0.35 && vHandWeight(b, 'right') > 0.35 && vHandWeight(c, 'right') > 0.35) rightTris.push(t);
		if (vHandWeight(a, 'left') > 0.35 && vHandWeight(b, 'left') > 0.35 && vHandWeight(c, 'left') > 0.35) leftTris.push(t);
	}
	return { nodes, parents, jointNodes, jointNames, ibm, positions, joints0, weights0, indices, rightTris, leftTris };
}

function mat4FromTRS(t: number[], q: number[], s: number[], out: Float32Array, o = 0) {
	const [x, y, z, w] = q, [sx, sy, sz] = s;
	const x2 = x + x, y2 = y + y, z2 = z + z;
	const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
	out[o + 0] = (1 - (yy + zz)) * sx; out[o + 1] = (xy + wz) * sx; out[o + 2] = (xz - wy) * sx; out[o + 3] = 0;
	out[o + 4] = (xy - wz) * sy; out[o + 5] = (1 - (xx + zz)) * sy; out[o + 6] = (yz + wx) * sy; out[o + 7] = 0;
	out[o + 8] = (xz + wy) * sz; out[o + 9] = (yz - wx) * sz; out[o + 10] = (1 - (xx + yy)) * sz; out[o + 11] = 0;
	out[o + 12] = t[0]; out[o + 13] = t[1]; out[o + 14] = t[2]; out[o + 15] = 1;
}

function mat4Mul(a: Float32Array, ao: number, b: Float32Array, bo: number, out: Float32Array, oo: number) {
	for (let c = 0; c < 4; c++) {
		const b0 = b[bo + c * 4], b1 = b[bo + c * 4 + 1], b2 = b[bo + c * 4 + 2], b3 = b[bo + c * 4 + 3];
		out[oo + c * 4 + 0] = a[ao + 0] * b0 + a[ao + 4] * b1 + a[ao + 8] * b2 + a[ao + 12] * b3;
		out[oo + c * 4 + 1] = a[ao + 1] * b0 + a[ao + 5] * b1 + a[ao + 9] * b2 + a[ao + 13] * b3;
		out[oo + c * 4 + 2] = a[ao + 2] * b0 + a[ao + 6] * b1 + a[ao + 10] * b2 + a[ao + 14] * b3;
		out[oo + c * 4 + 3] = a[ao + 3] * b0 + a[ao + 7] * b1 + a[ao + 11] * b2 + a[ao + 15] * b3;
	}
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export type FingerId = 'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Little';

/** Skin hands-rig.glb with a PoseData and project real silhouette + crease edges + finger tip handles to flat B/W SVG. */
export function projectGlbHand2D(glb: ParsedHandGlb, pose: PoseData, viewOverride?: PoseView): { svg: string; handles: Record<FingerId, { x: number; y: number }> } {
	const side: 'right' | 'left' = pose.hand ?? 'right';
	const tris = side === 'right' ? glb.rightTris : glb.leftTris;
	const nCount = glb.nodes.length;
	const local = new Float32Array(nCount * 16);
	const world = new Float32Array(nCount * 16);
	const done = new Uint8Array(nCount);

	const poseJoints = pose.joints ?? {};
	for (let i = 0; i < nCount; i++) {
		const nd = glb.nodes[i];
		const t = nd.translation ?? [0, 0, 0];
		const s = nd.scale ?? [1, 1, 1];
		let q: Quat = (nd.rotation as Quat | undefined) ?? [0, 0, 0, 1];
		// Apply finger & wrist deltas from PoseData (skip wrist here if we apply wrist as camera/root orientation below)
		const delta = nd.name ? poseJoints[nd.name] : undefined;
		if (delta) q = quatNormalize(quatMul(q, delta));
		mat4FromTRS(t, q, s, local, i * 16);
	}

	const computeWorld = (i: number) => {
		if (done[i]) return;
		const p = glb.parents[i];
		if (p >= 0) { computeWorld(p); mat4Mul(world, p * 16, local, i * 16, world, i * 16); }
		else world.set(local.subarray(i * 16, i * 16 + 16), i * 16);
		done[i] = 1;
	};
	for (let i = 0; i < nCount; i++) computeWorld(i);

	const jCount = glb.jointNodes.length;
	const skinMats = new Float32Array(jCount * 16);
	for (let j = 0; j < jCount; j++) mat4Mul(world, glb.jointNodes[j] * 16, glb.ibm, j * 16, skinMats, j * 16);

	// Skin only vertices referenced by the selected hand
	const vCount = glb.positions.length / 3;
	const skinned = new Float32Array(vCount * 3);
	const used = new Uint8Array(vCount);
	for (const t of tris) { used[glb.indices[t]] = 1; used[glb.indices[t + 1]] = 1; used[glb.indices[t + 2]] = 1; }

	for (let v = 0; v < vCount; v++) {
		if (!used[v]) continue;
		const px = glb.positions[v * 3], py = glb.positions[v * 3 + 1], pz = glb.positions[v * 3 + 2];
		let sx = 0, sy = 0, sz = 0;
		for (let k = 0; k < 4; k++) {
			const w = glb.weights0[v * 4 + k];
			if (w <= 0) continue;
			const mo = glb.joints0[v * 4 + k] * 16;
			sx += w * (skinMats[mo + 0] * px + skinMats[mo + 4] * py + skinMats[mo + 8] * pz + skinMats[mo + 12]);
			sy += w * (skinMats[mo + 1] * px + skinMats[mo + 5] * py + skinMats[mo + 9] * pz + skinMats[mo + 13]);
			sz += w * (skinMats[mo + 2] * px + skinMats[mo + 6] * py + skinMats[mo + 10] * pz + skinMats[mo + 14]);
		}
		skinned[v * 3] = sx; skinned[v * 3 + 1] = sy; skinned[v * 3 + 2] = sz;
	}

	// Project with camera preset (azimuth / elevation)
	const presetName = viewOverride?.preset ?? pose.view?.preset ?? 'front';
	const preset = VIEW_PRESETS[presetName] ?? VIEW_PRESETS.front;
	const az = ((viewOverride?.azimuth ?? pose.view?.azimuth ?? preset.azimuth) * Math.PI) / 180;
	const el = ((viewOverride?.elevation ?? pose.view?.elevation ?? preset.elevation) * Math.PI) / 180;
	const ca = Math.cos(-az), sa = Math.sin(-az), ce = Math.cos(el), se = Math.sin(el);

	const proj = new Float32Array(vCount * 3);
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
	for (let v = 0; v < vCount; v++) {
		if (!used[v]) continue;
		const x = skinned[v * 3], y = skinned[v * 3 + 1], z = skinned[v * 3 + 2];
		const x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
		const y2 = y * ce - z1 * se, z2 = y * se + z1 * ce;
		proj[v * 3] = x1; proj[v * 3 + 1] = y2; proj[v * 3 + 2] = z2;
		if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
		if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2;
	}

	const pad = 8, span = Math.max(1e-4, Math.max(maxX - minX, maxY - minY));
	const sc = (100 - 2 * pad) / span, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
	const toX = (x: number) => r1(50 + (x - cx) * sc);
	const toY = (y: number) => r1(50 - (y - cy) * sc);

	// Compute face normals & front/back classification for silhouette and crease detection
	type EdgeInfo = { a: number; b: number; front: number; back: number; n1?: Vec3; n2?: Vec3; sil?: boolean; crease?: boolean };
	const edges = new Map<string, EdgeInfo>();
	const edgeKey = (u: number, v: number) => (u < v ? `${u}:${v}` : `${v}:${u}`);
	const frontTris: { z: number; d: string; eKeys: [string, string, string] }[] = [];

	const addEdge = (u: number, v: number, isFront: boolean, n: Vec3) => {
		const a = u < v ? u : v, b = u < v ? v : u, k = `${a}:${b}`;
		let e = edges.get(k);
		if (!e) { e = { a, b, front: 0, back: 0 }; edges.set(k, e); }
		if (isFront) { e.front++; if (!e.n1) e.n1 = n; else e.n2 = n; } else e.back++;
		return k;
	};

	for (const t of tris) {
		const i0 = glb.indices[t], i1 = glb.indices[t + 1], i2 = glb.indices[t + 2];
		const ax = proj[i0 * 3], ay = proj[i0 * 3 + 1], az0 = proj[i0 * 3 + 2];
		const bx = proj[i1 * 3], by = proj[i1 * 3 + 1], bz0 = proj[i1 * 3 + 2];
		const cx0 = proj[i2 * 3], cy0 = proj[i2 * 3 + 1], cz0 = proj[i2 * 3 + 2];
		const ux = bx - ax, uy = by - ay, uz = bz0 - az0;
		const vx = cx0 - ax, vy = cy0 - ay, vz = cz0 - az0;
		const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
		const nLen = Math.hypot(nx, ny, nz) || 1;
		const n: Vec3 = [nx / nLen, ny / nLen, nz / nLen];
		const isFront = nz > 0;
		const k0 = addEdge(i0, i1, isFront, n), k1 = addEdge(i1, i2, isFront, n), k2 = addEdge(i2, i0, isFront, n);
		if (isFront) {
			frontTris.push({
				z: (az0 + bz0 + cz0) / 3,
				d: `M${toX(ax)} ${toY(ay)}L${toX(bx)} ${toY(by)}L${toX(cx0)} ${toY(cy0)}Z`,
				eKeys: [k0, k1, k2],
			});
		}
	}

	for (const e of edges.values()) {
		e.sil = (e.front > 0 && e.back > 0) || (e.front === 1 && e.back === 0);
		e.crease = !e.sil && e.front === 2 && Boolean(e.n1 && e.n2 && (e.n1[0] * e.n2[0] + e.n1[1] * e.n2[1] + e.n1[2] * e.n2[2]) < 0.78);
	}

	// Painter's algorithm back-to-front: solid triangles occlude background fingers & silhouettes cleanly
	frontTris.sort((a, b) => a.z - b.z);
	const fillColor = pose.style === 'realistic' ? '#f4f2ee' : '#fff';
	const outerW = pose.style === 'realistic' ? '1.35' : '2.0';
	const bodyLines: string[] = [];
	let batchFill = '';
	const flushFill = () => {
		if (!batchFill) return;
		bodyLines.push(`  <path d="${batchFill}" fill="${fillColor}" stroke="${fillColor}" stroke-width="0.45" stroke-linejoin="round"/>`);
		batchFill = '';
	};

	const drawnCreases = new Set<string>();
	for (const tri of frontTris) {
		batchFill += tri.d;
		let silD = '', creaseD = '';
		for (const k of tri.eKeys) {
			const e = edges.get(k);
			if (!e || (!e.sil && !e.crease)) continue;
			if (e.crease && drawnCreases.has(k)) continue;
			const seg = `M${toX(proj[e.a * 3])} ${toY(proj[e.a * 3 + 1])}L${toX(proj[e.b * 3])} ${toY(proj[e.b * 3 + 1])}`;
			if (e.sil) silD += seg;
			else { creaseD += seg; drawnCreases.add(k); }
		}
		if (silD || creaseD) {
			flushFill();
			if (creaseD) bodyLines.push(`  <path d="${creaseD}" fill="none" stroke="#000" stroke-width="0.6" opacity="0.55" stroke-linecap="round"/>`);
			if (silD) bodyLines.push(`  <path d="${silD}" fill="none" stroke="#000" stroke-width="${outerW}" stroke-linecap="round" stroke-linejoin="round"/>`);
		}
	}
	flushFill();

	const svg = [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-anchor-x="50" data-anchor-y="90">`,
		...bodyLines,
		`</svg>\n`,
	].join('\n');

	// Project the 5 fingertip joint positions into SVG viewBox (0..100) for draggable handles
	const pfx = side === 'right' ? 'RightHand' : 'LeftHand';
	const tipNames: Record<FingerId, string> = {
		Thumb: `${pfx}Thumb4`, Index: `${pfx}Index4`, Middle: `${pfx}Middle4`, Ring: `${pfx}Ring4`, Little: `${pfx}Pinky4`,
	};
	const handles = {} as Record<FingerId, { x: number; y: number }>;
	for (const [fid, nodeName] of Object.entries(tipNames) as [FingerId, string][]) {
		const ni = glb.nodes.findIndex((n) => n.name === nodeName);
		if (ni >= 0) {
			const x = world[ni * 16 + 12], y = world[ni * 16 + 13], z = world[ni * 16 + 14];
			const x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
			const y2 = y * ce - z1 * se;
			handles[fid] = { x: toX(x1), y: toY(y2) };
		} else {
			handles[fid] = { x: 50, y: 50 };
		}
	}
	return { svg, handles };
}

export function renderGlbHandSvg(glb: ParsedHandGlb, pose: PoseData, viewOverride?: PoseView): string {
	return projectGlbHand2D(glb, pose, viewOverride).svg;
}
