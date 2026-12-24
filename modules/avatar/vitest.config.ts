// The Avatar Editor's tests: the store and the stage's plain parts in Node. vrmx-core (beside the repository, read by
// path) is loaded by Node as it is, not transformed, as the hair module's tests load it.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@vrmxa-core': here('../../../vrmx-core/src'),
      '@hair-locks': here('../hair/src/hair-locks/index.js'), // the hair designer's code, for tests that make its items
      '@avatar': here('src'),   // the Item Designer's maker of worn garments names it so
      '@shell': here('../../src'),
      '@': here('../../src/studio'),
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'], testTimeout: 60000, server: { deps: { external: [/\/vrmx-core\//] } } },
});
