// An outfit as a project a host keeps (VRMX Studio on the Mac: `Library/Clothing/<Name>/`), as the hair designer's
// projects are (modules/hair/src/core/project.js). A project is a folder of files, moved as { path: base64 }:
//
//     outfit.json                       the project: format, version, id, name, created, modified, which file is which
//     Design/outfit.vrmxoutfit.json     the outfit file, byte for byte what Save Outfit File writes on the web
//
// A project is known by the id in its outfit.json, never by its folder's name. The outfit file is the designer's own
// working file either way, so a project's Design file opens on the web, and a web file opens as a new project.
import { OUTFIT_FORMAT } from './doc.js';

export const PROJECT_FORMAT = 'vrmx-studio-outfit-design';
export const PROJECT_VERSION = 1;
export const PROJECT_FILE = 'outfit.json';
export const DESIGN_FILE = 'Design/outfit.vrmxoutfit.json';

/** A new project's id. */
export function newProjectId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

/** The outfit file's text, as the web's Save Outfit File writes it. */
export const outfitText = (file) => `${JSON.stringify(file, null, 1)}\n`;

export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const utf8 = (text) => new TextEncoder().encode(text);
const unutf8 = (bytes) => new TextDecoder().decode(bytes);

/**
 * The project's files. project: { id, name, created }; file: the outfit file's object (its name is the project's).
 * → { files: { path: base64 }, record } (record: outfit.json's object)
 */
export function projectFiles({ project, file, now = new Date() }) {
  const stamp = now.toISOString();
  const record = {
    format: PROJECT_FORMAT, version: PROJECT_VERSION, id: project.id, name: file.name,
    created: project.created || stamp, modified: stamp,
    files: { outfit: DESIGN_FILE },
  };
  return {
    record,
    files: { [PROJECT_FILE]: toBase64(utf8(`${JSON.stringify(record, null, 1)}\n`)), [DESIGN_FILE]: toBase64(utf8(outfitText(file))) },
  };
}

/** Reads a project's files ({ path: base64 }). → { record, file }, or throws saying what is wrong */
export function readProjectFiles(files) {
  const read = (path) => {
    if (typeof files?.[path] !== 'string') throw new Error(`the project has no ${path}`);
    return JSON.parse(unutf8(fromBase64(files[path])));
  };
  const record = read(PROJECT_FILE);
  if (record?.format !== PROJECT_FORMAT) throw new Error(`${PROJECT_FILE} is not an outfit project`);
  if (record.version > PROJECT_VERSION) throw new Error(`this outfit project is version ${record.version}, newer than this designer reads (${PROJECT_VERSION})`);
  if (typeof record.id !== 'string' || !record.id) throw new Error(`${PROJECT_FILE} names no id`);
  const path = record.files?.outfit || DESIGN_FILE;
  if (!/^[^/.][^]*$/.test(path) || path.split('/').some((p) => !p || p.startsWith('.'))) throw new Error(`${PROJECT_FILE} names a file outside the project`);
  const file = read(path);
  if (file?.format !== OUTFIT_FORMAT) throw new Error(`${path} is not an outfit file`);
  return { record, file };
}
