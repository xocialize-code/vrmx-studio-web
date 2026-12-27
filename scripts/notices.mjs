// THIRD-PARTY-LICENCES.txt beside the built page: the licence text of every package in it, and the notices our own
// files carry for code they were made from. The VRMX Engine's `bundleNotices` writes it (@vrmxg/bundle/notices), as it
// does for the engine's own apps; what is added here is what that call can't see by itself in this build:
//   - the background workers, which Vite builds one by one before the page (`worker`, for `worker.plugins`);
//   - packages the page only loads as files, such as sql.js's WebAssembly (an asset's original file says where from).
// A package without a licence text stops the build. The Mac app joins this file with its other parts
// (vrmx-studio, scripts/notices.mjs), so its shape matters: a title between two lines of 78 `=`, then the text.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** @param {{ engine: string, title?: string, root?: string }} o engine: the VRMX Engine's folder; root: what an asset's original file is relative to */
export async function notices({ engine, title = 'VRMX Studio', root = process.cwd() }) {
  const { bundleNotices, NOTICES_FILE } = await import(pathToFileURL(path.join(engine, 'engine/packages/bundle/src/notices.js')).href);
  /** @type {Record<string, any>} */
  const workers = {};
  return {
    worker: { name: 'vrmx-studio-web:notices-worker', apply: 'build', generateBundle(_options, bundle) { for (const [name, part] of Object.entries(bundle)) workers[`worker/${name}`] = part; } },
    page: {
      name: 'vrmx-studio-web:notices',
      apply: 'build',
      generateBundle(_options, bundle) {
        const all = { ...workers, ...bundle }, { text } = bundleNotices(all, { title, packages: filesOfPackages(all, root) });
        this.emitFile({ type: 'asset', fileName: NOTICES_FILE, source: text });
      },
    },
  };
}

/** The files of packages that a build carries as they are, without a module that imports their code. */
export function filesOfPackages(bundle, root) {
  const out = new Set();
  for (const part of Object.values(bundle)) for (const name of part.originalFileNames ?? []) {
    const file = path.resolve(root, name);
    if (file.split(path.sep).includes('node_modules') && fs.existsSync(file)) out.add(file);
  }
  return [...out].sort();
}
