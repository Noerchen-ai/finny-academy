import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const demo = process.env.VITE_DEMO === '1';

// base './' macht das Build auf jeder Pfadtiefe lauffähig (GitHub Pages unter /finny-academy/).
export default defineConfig({
  base: './',
  plugins: demo ? [viteSingleFile()] : [],
  build: { target: 'es2020', assetsInlineLimit: demo ? 100000000 : 4096 },
});
