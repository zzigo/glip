// Builds syNo's live physical models for glip's /status page.
//   cd <syno repo> && npx tsx <glip>/scripts/syno-models.mts <glip>/apps/frontend/static/media/syno-models
// The models live in syNo; this folder is only a copy, stamped with the commit it came from.
import {execSync} from 'node:child_process';
import {copyFileSync, mkdirSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';

const repo = process.cwd(), out = resolve(process.argv[2] ?? 'syno-models'), audio = join(repo, 'src/audio');
const {build} = createRequire(join(repo, 'package.json'))('esbuild');
const NOTICE = '/*! syNo physical models. The piano is ported from coopiano, Copyright (c) 2026 Peter Cooper, MIT licence: see coopiano-MIT.txt. The clarinet uses the Buffet measurements of Debut, Kergomard and Laloë, 2005. */';
mkdirSync(out, {recursive: true});
const common = {bundle: true, minify: true, target: 'es2022', banner: {js: NOTICE}, legalComments: 'none' as const};
await build({...common, format: 'esm', outfile: join(out, 'live-model.js'), stdin: {contents: `export * from './live-model'; export {ordinary} from './model-params'; export * from './live-timpani-takes'; export {TIMPANI_BEATERS, TIMPANI_THINGS, BRONZE_FAMILIES, BRONZE_TECHS_LIVE} from './live-voices';`, resolveDir: audio, loader: 'ts'}});
await build({...common, format: 'iife', outfile: join(out, 'worklet.js'), entryPoints: [join(audio, 'live-model.worklet.ts')]});
await build({...common, format: 'iife', outfile: join(out, 'worker.js'), entryPoints: [join(audio, 'live-model-worker.ts')]});
copyFileSync(join(repo, 'public/licenses/coopiano-MIT.txt'), join(out, 'coopiano-MIT.txt'));
const git = (cmd: string) => execSync(`git ${cmd}`, {cwd: repo}).toString().trim();
const commit = git('rev-parse --short HEAD') + (git('status --porcelain -- src/audio') ? '+' : '');
writeFileSync(join(out, 'index.json'), JSON.stringify({commit, date: new Date().toISOString().slice(0, 10)}) + '\n');
console.log(`syNo models ${commit} → ${out}`);
