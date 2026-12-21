// Snapshot of what syNo can do, for glip's /status page.
//   cd <syno repo> && npx tsx <glip>/scripts/syno-status.mts <glip>/data/status/syno.json
// Reads syNo's own modules and folders, so the page shows what the code registers, not a hand-kept list.
import {execSync} from 'node:child_process';
import {mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join, relative, resolve} from 'node:path';

const repo = process.cwd(), out = resolve(process.argv[2] ?? 'syno.json');
const {helpChapters} = await import(join(repo, 'src/core/help-content.ts'));
const {INSTRUMENTS} = await import(join(repo, 'src/packages/sco/instruments.ts'));

const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const samples = walk(join(repo, 'library/orchestral')).filter(f => f.endsWith('instrument.json')).map(f => {
  const j = JSON.parse(readFileSync(f, 'utf8')), s = j._syno ?? {};
  const banks = Object.keys(j).filter(k => !k.startsWith('_'));
  return {name: s.name, aliases: s.aliases ?? [], catalogue: s.catalogue, folder: relative(repo, dirname(f)), base: j._base, banks: banks.length};
});

const sco = Object.entries(INSTRUMENTS as Record<string, {name: string; short: string; section?: string; lanes: unknown[]}>)
  .map(([lib, d]) => ({lib, name: d.name, short: d.short, section: d.section ?? null, lanes: d.lanes.length}));

const chapters = (helpChapters as {num: number; title: string; sections: {title: string}[]}[])
  .map(c => ({num: c.num, title: c.title, sections: c.sections.map(s => s.title)}));

const git = (cmd: string) => execSync(`git ${cmd}`, {cwd: repo}).toString().trim();
const snapshot = {
  generated: new Date().toISOString(),
  commit: git('rev-parse --short HEAD'), date: git('log -1 --format=%cs'),
  chapters, samples, sco,
};
mkdirSync(dirname(out), {recursive: true});
writeFileSync(out, JSON.stringify(snapshot, null, 1));
console.log(`syno ${snapshot.commit}: ${chapters.length} chapters, ${chapters.reduce((a, c) => a + c.sections.length, 0)} sections, ${samples.length} sample instruments, ${sco.length} sco instruments → ${out}`);
