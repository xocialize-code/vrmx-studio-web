// VRMX Studio for the web: the shell (src/) and its modules (modules/*), built as one app into dist/ (phase 1 step 2,
// vrmx-studio Docs/plans/AVATAR-EDITOR-PHASE-1-PLAN.md §2). One origin, so the modules share the browser's storage.
// - The engine, the one-copy check and Spec are the hair module's (modules/hair/vite.config.ts says how each works);
//   the engine's pin is still modules/hair/vrmxg.json.
// - Aliases: @shell is the shell; @avatar the Avatar Editor (modules/avatar); @hair the hair module, with the aliases its own code uses (@editor, @hair-locks,
//   @vrmxa-core (vrmx-core, read by path from VRMX/vrmx-core, or from $VRMX_CORE: the Mac app's build, where this
//   repository is a submodule, sets it)); @ is the studio kit every module shares (src/studio: its
//   components, icons, styles and stage helpers).
// - dedupe: one copy of each package the modules and vrmx-core (read by path) all import.
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
// @ts-ignore: plain JavaScript build scripts
import { fromEngine, oneCopy } from './modules/hair/scripts/vite-engine.mjs';
// @ts-ignore
import { enginePath } from './modules/hair/scripts/engine.mjs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const engine = enginePath();
const core = process.env.VRMX_CORE ? fileURLToPath(new URL(`file://${process.env.VRMX_CORE.replace(/\/$/, '')}/`)) : here('../vrmx-core/');
const hair = (p: string) => here(`./modules/hair/${p}`);

function specModel(): Plugin {
  const home = (p?: string) => (p && p.startsWith('~/') ? `${process.env.HOME || ''}${p.slice(1)}` : p);
  const places = [home(process.env.VRMXA_SPEC_VRM), here('../vrmx-specification/assets/spec/spec.vrm')];
  const clipPlaces = (name: string, from: string) => [
    fileURLToPath(new URL(`clips/${name}.vrma`, `file://${from.replace(/[^/]+$/, '')}`)),
    `${engine}/content/sample/animations/clips/${name}.vrma`,
  ];
  return {
    name: 'vrmx-studio-web:spec',
    apply: 'build',
    generateBundle() {
      if (fs.existsSync(hair('public/models/spec.vrm'))) return;
      const from = places.find((p) => p && fs.existsSync(p));
      if (!from) { this.warn('Spec (spec.vrm) not found: the hair designer will start on its clay head (set VRMXA_SPEC_VRM)'); return; }
      this.emitFile({ type: 'asset', fileName: 'models/spec.vrm', source: fs.readFileSync(from) });
      for (const name of ['idle', 'dance']) {
        const clip = clipPlaces(name, from).find((p) => fs.existsSync(p));
        if (clip) this.emitFile({ type: 'asset', fileName: `models/clips/${name}.vrma`, source: fs.readFileSync(clip) });
      }
    },
  };
}

export default defineConfig({
  base: '/',
  publicDir: hair('public'),
  plugins: [fromEngine({ engine, without: ['@vrmxg/post'] }), vue(), specModel(), oneCopy({ engine })],
  resolve: {
    alias: {
      '@shell': here('./src'),
      '@hair': hair('src'),
      '@editor': hair('src'),
      '@hair-locks': hair('src/hair-locks/index.js'),
      '@avatar': here('./modules/avatar/src'),
      '@vrmxa-core': `${core}src`,
      '@': here('./src/studio'),
    },
    dedupe: ['vue', 'fflate', 'lucide-vue-next'],
  },
  server: { fs: { allow: [here('.'), core] } },
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2500 },
});
