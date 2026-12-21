#!/usr/bin/env python3
"""Convert the choir WAV set to Ogg Vorbis + manifest.json for /opt/glip/lib/vocals/choir/."""
import json, os, re, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

SRC, DST = sys.argv[1], sys.argv[2]
QUALITY = os.environ.get('Q', '3')
SR = 44100

PATTERNS = [  # (regex, voice, kind, dyn-group, vowel-group, midi-group, index-group)
    (r'^MC([a-z]{2})([FP])(\d+)$', 'male', 'sustain'),
    (r'^MR([a-z]{2})([FP])(\d+)$', 'male', 'release'),
    (r'^MCsa(\d+)$', 'male', 'staccato'),
    (r'^MCh(ah|ee|o|oo|um)(\d)$', 'male', 'syllable'),
    (r'^MCclstr(\d*)$', 'male', 'cluster'),
    (r'^MC(b|ch|d|f|g|h|j|k|l|m|n|p|qu|r|s|sh|t|v|w|x|y|z)(\d)$', 'male', 'consonant'),
    (r'^AN([a-z]{2})(\d+)$', 'female', 'sustain'),
    (r'^AR([a-z]{2})(\d+)$', 'female', 'release'),
    (r'^AN([a-z]{2})X(\d+)$', 'female', 'swell'),
    (r'^ANXXR([a-z]{2})X(\d+)$', 'female', 'swell-release'),
]


def classify(stem):
    for rx, voice, kind in PATTERNS:
        m = re.match(rx, stem)
        if not m:
            continue
        g = m.groups()
        e = {'voice': voice, 'kind': kind, 'src': stem}
        if kind in ('sustain', 'release') and voice == 'male':
            e.update(vowel=g[0], dyn=g[1].lower(), midi=int(g[2]))
        elif kind == 'staccato':
            e.update(vowel='ah', dyn='f', midi=int(g[0]))
        elif kind == 'syllable':
            e.update(syllable='h' + g[0], index=int(g[1]))
        elif kind == 'cluster':
            e.update(index=int(g[0] or 1))
        elif kind == 'consonant':
            e.update(phoneme=g[0], index=int(g[1]))
        else:
            e.update(vowel=g[0], dyn='n', midi=int(g[1]))
        return e
    return None


def out_name(e):
    if 'midi' in e:
        dyn = '' if e['dyn'] == 'n' else f"-{e['dyn']}"
        return f"{e['voice']}/{e['kind']}/{e['vowel']}{dyn}-{e['midi']}.ogg"
    if e['kind'] == 'syllable':
        return f"male/syllable/{e['syllable']}-{e['index']}.ogg"
    if e['kind'] == 'consonant':
        return f"male/consonant/{e['phoneme']}-{e['index']}.ogg"
    return f"male/cluster/cluster-{e['index']}.ogg"


def wav_info(path):
    b = open(path, 'rb').read()
    i, frames, loop, ch = 12, 0, None, 2
    while i + 8 <= len(b):
        cid, sz = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
        d = b[i + 8:i + 8 + sz]
        if cid == b'fmt ':
            ch = struct.unpack('<H', d[2:4])[0]
        elif cid == b'data':
            frames = sz // (2 * ch)
        elif cid == b'smpl' and len(d) >= 60 and struct.unpack('<I', d[28:32])[0] > 0:
            st, en = struct.unpack('<II', d[44:52])
            loop = [round(st / SR, 5), round((en + 1) / SR, 5)]
        i += 8 + sz + (sz & 1)
    return frames / SR, loop, ch


def job(fn):
    stem = fn[:-4]
    e = classify(stem)
    if e is None:
        return ('skip', fn)
    sub = 'MALE' if stem.startswith('M') else 'FEMALE'
    src = os.path.join(SRC, sub, fn)
    dur, loop, ch = wav_info(src)
    rel = out_name(e)
    dst = os.path.join(DST, rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst):
        tmp = dst + '.part'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-map_metadata', '-1',
                        '-c:a', 'libvorbis', '-q:a', QUALITY, '-f', 'ogg', tmp], check=True)
        os.replace(tmp, dst)
    e.update(path=rel, dur=round(dur, 3), channels=ch)
    if loop and e['kind'] == 'sustain':
        e['loop'] = loop
    return ('ok', e)


files = [f for d in ('MALE', 'FEMALE') for f in sorted(os.listdir(os.path.join(SRC, d))) if f.endswith('.wav')]
with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as ex:
    res = list(ex.map(job, files))
samples = sorted((r[1] for r in res if r[0] == 'ok'), key=lambda e: e['path'])
skipped = [r[1] for r in res if r[0] == 'skip']
manifest = {
    'name': 'vocals/choir', 'version': 1, 'format': 'ogg/vorbis', 'quality': f'q{QUALITY}',
    'sampleRate': SR, 'baseUrl': './',
    'voices': {
        'male': {'range': [38, 71], 'vowels': ['ah', 'eh', 'ee', 'ih', 'oh', 'oo', 'uh', 'mm'], 'layers': ['p', 'f']},
        'female': {'range': [57, 82], 'vowels': ['ah', 'oh', 'oo'], 'layers': ['n']},
    },
    'velocity': {
        'note': 'Sources are level-normalised; F/P (male) are timbre layers. Loudness is emulated with gain.',
        'layerSplit': 0.55, 'gainCurve': 'gain = vel ** 1.6', 'minGainDb': -30,
        'brightness': 'optional lowpass: fc = 900 * 2 ** (5 * vel) Hz for single-layer voices',
    },
    'samples': samples, 'skipped': skipped,
}
json.dump(manifest, open(os.path.join(DST, 'manifest.json'), 'w'), indent=1)
print('ok', len(samples), 'skipped', skipped)
