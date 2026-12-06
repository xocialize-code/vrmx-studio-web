// sql.js in the browser, for a bundle's character.sqlite (VRMX-A §12): vrmx-core's own copy (1.15.2, pinned there), its
// browser build and WebAssembly, loaded only when a bundle has a database. The script is the same module vrmx-core's
// own `import('sql.js')` resolves to in a browser build, so the page carries one copy. Installed by the module's entry
// (module.ts), never by the store, so the store's tests in Node use vrmx-core's default loader.
import { setSqlJsLoader } from '@vrmxa-core/database.js';
import sqlWasmUrl from '../../../../../vrmx-core/node_modules/sql.js/dist/sql-wasm-browser.wasm?url';

let installed = false;
export function useBrowserSqlJs() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  setSqlJsLoader(async () => {
    const mod = await import('../../../../../vrmx-core/node_modules/sql.js/dist/sql-wasm-browser.js');
    const init = mod.default || mod;
    return init({ locateFile: () => sqlWasmUrl });
  });
}
