import { build as bundle } from 'esbuild'
import { build } from 'vite'
import { resolve } from 'node:path'

// Only the browser build receives public assets. Reuse both existing pages.
await build({
  configFile: false,
  envDir: false,
  publicDir: '../public',
  css: { postcss: { plugins: [] } },
  resolve: { dedupe: ['react', 'react-dom', 'lucide-react', 'qrcode.react'] },
  build: {
    outDir: 'dist/client',
    rolldownOptions: {
      onwarn(warning, warn) {
        // This bundle is entirely client-side. React's RSC boundaries are redundant here.
        if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning)
      },
    },
  },
})

// The same route handlers use a Postgres binding in the Render process.
await bundle({
  platform: 'node',
  format: 'esm',
  target: 'node24',
  entryPoints: ['server.mjs'],
  bundle: true,
  external: ['pg', 'express'],
  alias: { 'cloudflare:workers': resolve('postgres.mjs') },
  outfile: 'dist/server.mjs',
})
