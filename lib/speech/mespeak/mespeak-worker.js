/* meSpeak (eSpeak, GPL) in a worker: word → PCM + syllable segments (energy valleys) */
importScripts('mespeak.bundle.js');
let ready = null;
function init(base) {
  if (!ready) ready = Promise.all([fetch(base + 'mespeak_config.json').then((r) => r.json()), fetch(base + 'en-us.json').then((r) => r.json())])
    .then(([cfg, voice]) => { self.meSpeak.loadConfig(cfg); self.meSpeak.loadVoice(voice); });
  return ready;
}
function pcmOf(arr) {
  const u8 = new Uint8Array(arr), dv = new DataView(u8.buffer);
  const sr = dv.getUint32(24, true);
  let p = 12; while (p < u8.length - 8) { const id = String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]); const sz = dv.getUint32(p + 4, true); if (id === 'data') { p += 8; break; } p += 8 + sz; }
  const n = Math.floor((u8.length - p) / 2), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = dv.getInt16(p + 2 * i, true) / 32768;
  return { sr, pcm: out };
}
// split a word into n syllables at the deepest energy valleys near proportional positions
function segment(pcm, sr, n) {
  const hop = Math.round(sr * 0.005), env = [];
  for (let i = 0; i + hop <= pcm.length; i += hop) { let s = 0; for (let k = 0; k < hop; k++) s += pcm[i + k] * pcm[i + k]; env.push(Math.sqrt(s / hop)); }
  const sm = env.map((_, i) => { let s = 0, c = 0; for (let k = -3; k <= 3; k++) if (env[i + k] != null) { s += env[i + k]; c++; } return s / c; });
  const peak = Math.max(...sm, 1e-6);
  let a = sm.findIndex((x) => x > peak * 0.04), b = sm.length - 1 - [...sm].reverse().findIndex((x) => x > peak * 0.04);
  if (a < 0) { a = 0; b = sm.length - 1; }
  const cuts = [a];
  for (let k = 1; k < n; k++) {
    const target = a + ((b - a) * k) / n, w = (b - a) / (2 * n);
    let best = Math.round(target), bv = Infinity;
    for (let i = Math.max(cuts[cuts.length - 1] + 4, Math.round(target - w)); i <= Math.min(b - 4, Math.round(target + w)); i++) if (sm[i] < bv) { bv = sm[i]; best = i; }
    cuts.push(best);
  }
  cuts.push(b);
  const segs = [];
  for (let k = 0; k < n; k++) {
    const s0 = cuts[k], s1 = Math.max(cuts[k + 1], s0 + 4);
    let c = s0, cv = -1;
    for (let i = s0; i <= s1; i++) if (sm[i] > cv) { cv = sm[i]; c = i; }
    segs.push({ a: (s0 * hop) / sr, b: (s1 * hop) / sr, c: (c * hop) / sr });
  }
  return { segs, end: ((b + 4) * hop) / sr };
}
self.onmessage = async (ev) => {
  const { id, word, n, variant, base } = ev.data;
  try {
    await init(base);
    const raw = self.meSpeak.speak(word, { rawdata: 'array', speed: 150, pitch: 50, variant: variant || undefined });
    const { sr, pcm } = pcmOf(raw);
    const { segs, end } = segment(pcm, sr, Math.max(1, n));
    const trimmed = pcm.slice(0, Math.min(pcm.length, Math.ceil(end * sr)));
    self.postMessage({ id, ok: true, sr, pcm: trimmed, segs }, [trimmed.buffer]);
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
