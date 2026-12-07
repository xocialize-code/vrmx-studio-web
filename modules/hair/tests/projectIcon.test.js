// The working project's icon (the operator's notes, 2026-12-06: each designer gives its working projects an icon that
// the Avatar Editor shows as a preview): kept beside hair.json as icon.png, with the fingerprint of the hairstyle it was
// drawn from, read back the same; optional, so a project without one (or with a missing file) still opens.
import { describe, it, expect } from 'vitest';
import { projectFiles, projectFromFiles, writeProject, readProject, iconOf, ICON } from '../src/core/project.js';
import { newDocument, serializeDocument } from '../src/core/document.js';

const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);

describe('the project icon', () => {
  it('is icon.png beside hair.json, with the fingerprint of the hairstyle it shows, and reads back the same', () => {
    const text = serializeDocument(newDocument());
    const { manifest, files } = projectFiles({ name: 'Bob', document: text, icon: { png: PNG, of: iconOf(text) } });
    expect(ICON).toBe('icon.png');
    expect(manifest.icon).toEqual({ file: 'icon.png', of: iconOf(text) });
    expect(files.get('icon.png')).toEqual(PNG);
    const back = readProject(writeProject({ name: 'Bob', document: text, icon: { png: PNG, of: iconOf(text) } }));
    expect(back.ok).toBe(true);
    expect(back.project.icon.of).toBe(iconOf(text));
    expect([...back.project.icon.png]).toEqual([...PNG]);
  });

  it('tells a stale icon: the fingerprint follows the document\'s text, eight hex digits', () => {
    const a = serializeDocument(newDocument());
    expect(iconOf(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(iconOf(a)).toBe(iconOf(a));
    expect(iconOf(a + ' ')).not.toBe(iconOf(a));
    expect(iconOf(null)).toBe(iconOf(''));
  });

  it('is optional: none written without one, and a missing file is no icon rather than a broken project', () => {
    const { manifest, files } = projectFiles({ name: 'Plain', document: null });
    expect(manifest.icon).toBeUndefined();
    expect(files.has('icon.png')).toBe(false);
    const withIcon = projectFiles({ name: 'Gone', document: null, icon: { png: PNG, of: 'x' } }).files;
    withIcon.delete('icon.png');
    const r = projectFromFiles(withIcon);
    expect(r.ok).toBe(true);
    expect(r.project.icon).toBeNull();
  });
});
