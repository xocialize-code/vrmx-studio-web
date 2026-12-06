// Lets Node scripts import the editor's modules that use Vite's aliases (vite.config.ts): node --import ./scripts/alias.mjs …
import { registerHooks } from 'node:module';
const src = new URL('../src/', import.meta.url);
const ALIASES = [
  ['@hair-locks', new URL('hair-locks/index.js', src)],
  ['@vrmxa-core/', new URL('../../../../vrmx-core/src/', src)], // vrmx-core beside the repository (VRMX/vrmx-core), read by path
  ['@/', new URL('../../../src/studio/', src)], // the shell's studio kit (VRMX Studio for the web's src/studio)
];
registerHooks({
  resolve(spec, ctx, next) {
    for (const [a, url] of ALIASES) {
      if (spec === a) return next(url.href, ctx);
      if (a.endsWith('/') && spec.startsWith(a)) return next(new URL(spec.slice(a.length), url).href, ctx);
    }
    return next(spec, ctx);
  },
});
