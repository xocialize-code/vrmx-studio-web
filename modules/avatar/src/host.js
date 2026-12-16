// What a host says became of a file it was given (docs/avatar/HOST.md): kept, cancelled or failed, never anything else,
// so an answer that can't be read is not taken for a save.
/**
 * @param {(file: { name: string, base64: string, type: string }) => any} saveFile
 * @param {{ name: string, base64: string, type: string }} file
 * @returns {Promise<{ saved: true, name?: string } | { cancelled: true } | { failed: string }>}
 */
export async function askToKeep(saveFile, file) {
  let a;
  try { a = await saveFile(file); } catch (e) { return { failed: e?.message || String(e) }; }
  if (a?.saved === true) return typeof a.name === 'string' && a.name ? { saved: true, name: a.name } : { saved: true };
  if (a?.cancelled) return { cancelled: true };
  return { failed: typeof a?.failed === 'string' && a.failed ? a.failed : 'the app gave no answer' };
}
