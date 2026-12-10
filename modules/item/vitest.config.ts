// The Item Designer's tests: the outfit document, the tailor table, the preview's plain parts and Export, in Node.
// vrmx-core (beside the repository, read by path) is loaded by Node as it is, not transformed, as the other modules'
// tests load it.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@vrmxa-core': here('../../../vrmx-core/src'),
      '@avatar': here('../avatar/src'),
      '@': here('../../src/studio'),
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'], testTimeout: 120000, server: { deps: { external: [/\/vrmx-core\//] } } },
});
