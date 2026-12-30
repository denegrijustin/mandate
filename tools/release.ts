// Packs the playable build and the source. Usage: npm run build && npm run release
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zipSync } from 'fflate';
import { GAME_VERSION } from '../src/engine/world.ts';
const rev = execSync('git rev-parse --short=8 HEAD', { encoding: 'utf8' }).trim(); if (execSync('git status --porcelain', { encoding: 'utf8' }).trim()) console.warn('Warning: there are uncommitted changes. The source archive holds the last commit only.');
const files: Record<string, Uint8Array> = {}, add = (to: string, from: string) => { files[`mandate-${GAME_VERSION}/${to}`] = new Uint8Array(readFileSync(from)); };
for (const d of readdirSync('dist', { recursive: true, withFileTypes: true })) if (d.isFile()) { const f = join(d.parentPath, d.name); add(join('dist', relative('dist', f)), f); }
add('serve.mjs', 'tools/serve.mjs'); for (const f of ['INSTALL_IPHONE', 'SAVES', 'DATA_SOURCES', 'TEST_REPORT', 'CHANGELOG']) add(`docs/${f}.md`, `docs/${f}.md`);
files[`mandate-${GAME_VERSION}/README.txt`] = new TextEncoder().encode(`MANDATE ${GAME_VERSION}, build ${rev}\n\nNeeds Node 22 or newer, and nothing else.\n\n  node serve.mjs\n\nThen open http://localhost:4173. To put it on an iPhone, read docs/INSTALL_IPHONE.md.\nMap data (c) OpenStreetMap contributors, Overture Maps Foundation, ODbL 1.0.\n`);
mkdirSync('releases', { recursive: true }); const out = `releases/mandate-${GAME_VERSION}-playable.zip`; writeFileSync(out, zipSync(files, { level: 6 }));
execSync(`git archive --format=zip --prefix=mandate-${GAME_VERSION}-source/ -o releases/mandate-${GAME_VERSION}-source.zip HEAD`); console.log(`${out}: ${Object.keys(files).length} files\nreleases/mandate-${GAME_VERSION}-source.zip: commit ${rev}`);
