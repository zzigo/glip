# speech/mespeak

meSpeak 2.0.2 (Norbert Landsteiner; eSpeak by Jonathan Duddington) — GPL. Bundled for Glip as an IIFE (`mespeak.bundle.js`, global `meSpeak`) plus a worker (`mespeak-worker.js`) that returns PCM and syllable segments.

Worker protocol: post `{ id, word, n, variant, base }` (n = syllable count, base = URL of this folder) → `{ id, ok, sr, pcm: Float32Array, segs: [{ a, b, c }] }` (seconds: syllable start, end, energy peak).

Files: mespeak.bundle.js · mespeak-worker.js · mespeak_config.json · en-us.json.
