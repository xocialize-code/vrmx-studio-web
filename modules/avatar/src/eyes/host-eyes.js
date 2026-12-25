// Eye designs of the host's (VRMX Studio's Eye Designer; docs/avatar/HOST.md, `eyes` and `eyeFiles`), for the Eyes panel beside the bundled presets, and what its Use on Avatar hands over.
// A design is read each time it is chosen: it may have been painted on since.

/** What the character keeps of where its eyes come from (a layer's `source`): the design's own id, never confused with a bundled preset's. */
export const designId = (id) => `design:${id}`;

/**
 * What the host says there is: { designs: [{ id, name, icon (PNG in base64, or null) }] }.
 * → [{ id, name, icon (an address) }], the ones that can't be read left out
 */
export function hostDesigns(answer) {
  return (Array.isArray(answer?.designs) ? answer.designs : []).filter((d) => typeof d?.id === 'string' && d.id && typeof d.name === 'string').map((d) => ({ id: designId(d.id), name: d.name, icon: typeof d.icon === 'string' && d.icon ? `data:image/png;base64,${d.icon}` : '' }));
}

/**
 * One design, for the presets' `add`: { template (template.json as an object), files: { name: base64 } }, or { failed: why }.
 *   fromBase64: (text) => Uint8Array
 */
export function hostDesign({ id, name }, answer, fromBase64) {
  if (answer?.failed) throw new Error(answer.failed);
  if (!answer?.template || typeof answer.files !== 'object') throw new Error(`${name} couldn't be read`);
  return { id, name, template: answer.template, files: Object.fromEntries(Object.entries(answer.files).map(([file, b64]) => [file, fromBase64(b64)])) };
}
