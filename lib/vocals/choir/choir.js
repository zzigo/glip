// Glip lib · vocals/choir — sample resolver (no dependencies).
// const choir = await loadChoir('/lib/vocals/choir/');
// const n = choir.resolve({ voice: 'male', vowel: 'ah', midi: 61.5, vel: 0.7 });
// → { url, rate, gain, loop: [start, end] | null, release: url | null, lowpass: Hz | null }

export async function loadChoir(base) {
  const root = base.endsWith('/') ? base : `${base}/`;
  const m = await (await fetch(`${root}manifest.json`)).json();
  const index = new Map();                                   // "voice|kind|vowel|dyn" → samples sorted by midi
  for (const s of m.samples) {
    if (s.midi === undefined) continue;
    const key = `${s.voice}|${s.kind}|${s.vowel}|${s.dyn}`;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(s);
  }
  index.forEach((list) => list.sort((a, b) => a.midi - b.midi));

  const nearest = (list, midi) => list.reduce((best, s) => (Math.abs(s.midi - midi) < Math.abs(best.midi - midi) ? s : best));
  const vel2gain = (v) => Math.max(10 ** (m.velocity.minGainDb / 20), Math.min(1, v) ** 1.6);

  function resolve({ voice = 'male', vowel = 'ah', midi = 60, vel = 0.7, kind = 'sustain' }) {
    const layers = m.voices[voice].layers;
    const dyn = layers.length > 1 ? (vel >= m.velocity.layerSplit ? 'f' : 'p') : layers[0];
    let list = index.get(`${voice}|${kind}|${vowel}|${dyn}`);
    if (!list) list = index.get(`${voice}|${kind}|${m.voices[voice].vowels[0]}|${dyn}`);
    const s = nearest(list, midi);
    const rel = index.get(`${voice}|release|${vowel}|${dyn}`);
    return {
      url: root + s.path,
      rate: 2 ** ((midi - s.midi) / 12),
      gain: vel2gain(vel),
      loop: s.loop || null,
      release: rel ? root + nearest(rel, midi).path : null,
      lowpass: layers.length > 1 ? null : 900 * 2 ** (5 * vel),
    };
  }

  const pick = (kind, key, value) => m.samples.filter((s) => s.kind === kind && (key ? s[key] === value : true)).map((s) => root + s.path);
  return { manifest: m, resolve, consonants: (p) => pick('consonant', 'phoneme', p), syllables: (p) => pick('syllable', 'syllable', p), clusters: () => pick('cluster') };
}
