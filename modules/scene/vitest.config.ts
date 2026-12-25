// The Scenes module's tests, in Node: a scene opened, its things used, its words, and where the camera stands. The engine is the
// pinned one (or $VRMXG_ENGINE), read as source; vrmx-core (beside the repository) is loaded by Node as it is.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
// @ts-ignore: plain JavaScript build scripts
import { fromEngine } from '../hair/scripts/vite-engine.mjs';
// @ts-ignore
import { enginePath } from '../hair/scripts/engine.mjs';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [fromEngine({ engine: enginePath() })],
  resolve: { alias: { '@vrmxa-core': here('../../../vrmx-core/src'), '@': here('../../src/studio') } },
  test: { environment: 'node', include: ['tests/**/*.test.js'], testTimeout: 60000, server: { deps: { external: [/\/vrmx-core\//] } } },
});
