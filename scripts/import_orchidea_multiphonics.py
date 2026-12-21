#!/usr/bin/env python3
"""Import the Orchidea (CC) multiphonic corpora into the glip sample library.

  python3 scripts/import_orchidea_multiphonics.py ~/Desktop/Orchidea_multiphonics_0.6 lib

For each corpus it writes lib/<NN-inst>/multiphonics/<author>/ with one Ogg Opus file per
take and a multiphonics.json that joins the take with its entry in Yan Maresz's
13b-Multiphonics-DataBase.lisp: partials in midicents with their amplitudes (0-127),
difficulty, fastest articulation, dynamic range, and the fingering it uses.
The CC originals stay where they are published; only the derived Ogg is kept.
"""
import json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ENTRY = re.compile(r"'\(\"([^\"]+)\" \"([^\"]+)\" \(([\d ]*)\) \(([\d ]*)\) (\S+) (\S+) (\S+) (\S+) \"([^\"]+)\" \"([^\"]+)\"\)")


def lisp_entries(path):
    out = {}
    for m in ENTRY.finditer(path.read_text(errors='replace')):
        inst, author, cents, amps, diff, artic, dmin, dmax, sound, fing = m.groups()
        val = lambda s: None if s == 'nil' else s.strip('"')
        out[Path(sound).stem] = dict(
            instrument=inst, author=author,
            partials=[int(c) for c in cents.split()], amplitudes=[int(a) for a in amps.split()],
            difficulty=val(diff), articulation=val(artic), dyn=[val(dmin), val(dmax)], fingering_ref=fing)
    return out


# Each corpus: (source folder, wav name -> lisp stem, wav name -> catalogue id, destination, metadata)
def veale(name):  # MulOb-mulpvob-N-N-075_322a.wav -> page 75, multiphonic 322a
    m = re.search(r'(\d{3})_(\d{3}[a-z]?)\.wav$', name)
    assert m, name
    page, num = m.groups()
    return f'{page}-{num}', f'ob.M{num.lstrip("0")}', dict(page=int(page), number=num.lstrip('0'), fingering=f'{int(num[:3]):04d}')


def gallois(name):  # MulBn-mulpgbn-N-N-BP01_E4.wav or ST16_df0Eb2+kDb3.wav -> series BP/ST, number, rest
    m = re.search(r'(BP|ST)(\d+)(?:_(.+))?\.wav$', name)
    assert m, name
    series, nn, rest = m.groups()
    stem = f'Bn-mul-PG-{series}{nn}' + (f'-{rest}' if rest else '')
    return stem, f'bn.{series}{int(nn)}', dict(number=f'{series}{nn}', **({'label': rest} if rest else {}), fingering=f'{series}{nn}')


CORPORA = [
    dict(src='CSOL_multiphonics/Winds/Multiphonics-Ob-pv', dest='02-ob/multiphonics/veale', key=veale,
         instrument='oboe', author='Peter Veale', source='Veale & Mahnkopf, The Techniques of Oboe Playing; Orchidea CSOL multiphonics (CC)'),
    dict(src='CSOL_multiphonics/Winds/Multiphonics-Bn-pg', dest='05-bn/multiphonics/gallois', key=gallois,
         instrument='bassoon', author='Pascal Gallois', source='Gallois, The Techniques of Bassoon Playing; Orchidea CSOL multiphonics (CC)'),
]


def encode(src, dst):
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        return
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(src), '-c:a', 'libopus', '-b:a', '96k', '-vbr', 'on', str(dst)], check=True)


def duration(path):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)], capture_output=True, text=True)
    return round(float(r.stdout.strip() or 0), 3)


def main(root, lib):
    root, lib = Path(root).expanduser(), Path(lib)
    data = lisp_entries(root / 'Multiphonics_fingerings_Yan/13b-Multiphonics-DataBase.lisp')
    for c in CORPORA:
        dest = lib / c['dest']
        dest.mkdir(parents=True, exist_ok=True)
        jobs, items, missing = [], [], []
        for wav in sorted((root / c['src']).glob('*.wav')):
            stem, cid, extra = c['key'](wav.name)
            ogg = dest / (cid.replace('.', '-') + '.ogg')
            jobs.append((wav, ogg))
            entry = data.get(stem)
            if entry is None:
                missing.append(wav.name)
            items.append(dict(id=cid, file=ogg.name, source_file=wav.name, **extra, **({k: v for k, v in entry.items() if k not in ('instrument', 'author')} if entry else {})))
        with ThreadPoolExecutor(8) as pool:
            list(pool.map(lambda j: encode(*j), jobs))
        for it in items:
            it['duration'] = duration(dest / it['file'])
        manifest = dict(version=1, instrument=c['instrument'], author=c['author'], technique='multiphonic',
                        source=c['source'], license='CC (Orchidea)', unit='midicents', count=len(items), items=items)
        (dest / 'multiphonics.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        print(f"{c['dest']}: {len(items)} takes, {len(missing)} without lisp data", *missing[:5])


if __name__ == '__main__':
    main(*sys.argv[1:3])
