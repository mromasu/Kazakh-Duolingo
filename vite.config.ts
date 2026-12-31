import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
// The page source is app/index.html. The index.html in the repository root is the finished app
// that GitHub Pages serves: never edit it by hand, run `npm run site` instead.
export default defineConfig(({ mode }) => ({
  root: process.env.VITEST ? '.' : 'app',
  publicDir: process.env.VITEST ? 'public' : '../public',
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? '../dist-single' : '../dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
}))
