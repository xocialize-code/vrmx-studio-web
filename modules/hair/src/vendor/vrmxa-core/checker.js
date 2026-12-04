// Stand-in for vrmxa-core's checker in the web port.
//
// vrmxa-core's full checker (checker.js) brings in the character database (sql.js), the JSON schemas and the terms
// checks, which this editor doesn't otherwise need. The port only reads back items it wrote itself (Open › .vrmxw), so
// here the check is the light one: the bytes are a ZIP with a vrmxw.json manifest. Everything else readItem does
// (unpacking, the manifest, the model) is the library's own code. Bring the real checker back when the editor is
// built inside VRMX Studio again.
import { isZip, scanZip } from './zip.js';

export async function checkItem(bytes) {
  if (!isZip(bytes)) return [{ severity: 'error', message: 'this is not a .vrmxw item (not a ZIP file)' }];
  const { entries } = scanZip(bytes);
  if (!entries.some((e) => e.name === 'vrmxw.json')) return [{ severity: 'error', message: 'this .vrmxw has no vrmxw.json manifest' }];
  return [];
}
