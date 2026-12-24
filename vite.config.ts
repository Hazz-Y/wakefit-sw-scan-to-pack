import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const at = (p: string) => `${import.meta.dirname.replaceAll('\\', '/')}/online/${p}`;
/** Online there is no server: it runs in the browser, on these stand-ins for Node. */
const online = [
  { find: /^\.\/link$/, replacement: at('link.ts') }, { find: 'node:sqlite', replacement: at('node/sqlite.ts') }, { find: 'node:crypto', replacement: at('node/crypto.ts') },
  { find: /^node:(fs|path|zlib)$/, replacement: at('node/files.ts') }, { find: /^express$/, replacement: at('node/express.ts') }, { find: /^buffer$/, replacement: 'buffer/' },
];
export default defineConfig(({ mode }) => ({
  root: 'web',
  plugins: [react(), tailwind()],
  resolve: { alias: mode === 'online' ? online : [] },
  worker: { format: 'es' as const },
  build: { outDir: mode === 'online' ? '../build-online' : '../build', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { port: 5173, proxy: { '/api': `http://127.0.0.1:${process.env.PORT ?? 4200}` } },
}));