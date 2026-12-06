// Builds mockup.html from mockup.template.html: inlines the studio's tokens and the lucide icons the page uses,
// so the mockup opens straight from the disk (file://) with no server and no script from elsewhere.
//   node docs/avatar/design/make-mockup.mjs        (from the repository root, after `npm install` there)
// Icons: lucide (ISC licence), read from the hair module's lucide-vue-next. Tokens: modules/hair/src/studio/styles/tokens.css;
// the path moves to the shell's src/ when the shell lands (phase 1 step 2).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const hair = join(root, 'modules/hair');
// lucide: in the workspace's node_modules at the root (since 2026-12-06), else the hair module's own
const iconsDir = [join(root, 'node_modules'), join(hair, 'node_modules')].map((d) => join(d, 'lucide-vue-next/dist/esm/icons')).find((d) => existsSync(d));
if (!iconsDir) throw new Error('lucide-vue-next not installed: run npm install at the repository root');

const template = readFileSync(join(here, 'mockup.template.html'), 'utf8');
const tokens = readFileSync(join(hair, 'src/studio/styles/tokens.css'), 'utf8');

const names = [...new Set([...template.matchAll(/#i-([a-z0-9-]+)/g)].map((m) => m[1]))].sort();
const symbols = names.map((name) => {
  const file = join(iconsDir, `${name}.js`);
  if (!existsSync(file)) throw new Error(`no lucide icon "${name}"`);
  const src = readFileSync(file, 'utf8');
  const parts = [...src.matchAll(/\[\s*"(\w+)",\s*\{([^}]*)\}\s*\]/g)].map(([, tag, body]) => {
    const attrs = [...body.matchAll(/(\w+): "([^"]*)"/g)].filter(([, k]) => k !== 'key').map(([, k, v]) => `${k}="${v}"`);
    return `<${tag} ${attrs.join(' ')}/>`;
  });
  if (!parts.length) throw new Error(`could not read lucide icon "${name}"`);
  return `<symbol id="i-${name}" viewBox="0 0 24 24">${parts.join('')}</symbol>`;
});

const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols.join('')}</svg>`;
const out = template.replace('/*TOKENS*/', tokens).replace('<!--SPRITE-->', sprite);
writeFileSync(join(here, 'mockup.html'), out);
console.log(`mockup.html: ${names.length} icons, ${out.length} bytes`);
