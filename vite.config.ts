import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

/** Writes sw.js with the exact list of built files, so the installed game works with no connection.
 *  Saves live in IndexedDB and are never touched by a cache update. */
function offline(): Plugin {
  return {
    name: 'mandate-offline', apply: 'build',
    generateBundle(_o, bundle) {
      const own = (readdirSync('static', { recursive: true, withFileTypes: true })).filter((d) => d.isFile()).map((d) => `${d.parentPath}/${d.name}`.replace(/^static\//, ''));
      const files = ['./', ...own, ...Object.keys(bundle).filter((f) => f !== 'index.html')].sort();
      const h = createHash('sha256'); for (const f of files) { h.update(f); const b = bundle[f]; if (own.includes(f)) h.update(readFileSync(`static/${f}`)); else if (b) h.update(b.type === 'chunk' ? b.code : b.source); }
      const src = readFileSync('src/app/sw-template.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: src });
    },
  };
}
export default defineConfig({
  base: './', publicDir: 'static', plugins: [react(), offline()],
  build: { outDir: 'dist', target: 'es2022', rolldownOptions: { output: { manualChunks: (id: string) => (id.includes('olathe-geo') ? 'geo' : id.includes('node_modules/react') ? 'react' : undefined) } } },
  test: { include: ['tests/**/*.test.{ts,tsx}'], testTimeout: 60_000 },
} as Parameters<typeof defineConfig>[0]);
