// The hair designer's host: whoever holds the page and does what a page can't do on its own (hand a file to the
// person, open one, ask a question), and hears what the designer is doing. In a browser the host is the browser: a
// download, a file input, confirm(). VRMX Studio on the Mac replaces parts of it through the handle
// (`window.__hairEditor.setHost({ … })`), so its saves and opens can reach the Library and the system's panels
// (vrmx-studio Docs/plans/HAIR-DESIGNER-MAC-PLAN.md §5.5).
//
// Every function a host offers may be async, and the designer awaits each: a question asked over a bridge can't be
// answered at once, as window.confirm() is.
//
//   download(bytes, name, type)  hand a file to the person (Save Project, Export Hair Item, a hairstyle, a fitted hair)
//   confirm(text) → boolean      ask before a step that throws work away
//   openFile(kind, { accept, input, take })
//                                open a file of a kind ('doc', 'guide', 'head', 'reference'); `accept` is the input's
//                                accept list. The browser clicks `input`, and the input's own change handler passes
//                                the file on; a host that opens files itself calls `take(file)` with a File (or with
//                                null when the person cancels)

/** The browser as host. */
export function browserHost() {
  return {
    name: 'browser',
    download(bytes, name, type) {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes], { type })), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    confirm: async (text) => window.confirm(text),
    openFile(_kind, { input }) { input?.click(); },
  };
}

const PARTS = ['download', 'confirm', 'openFile'];

/**
 * The host in use: the browser's, with any part a host has replaced. `set(parts)` replaces some (a part set to null
 * goes back to the browser's) and returns a function that puts back what was there before.
 */
export function createHost(base = browserHost()) {
  const own = {};
  const host = {
    get name() { return Object.keys(own).length ? 'host' : base.name; },
    replaced: () => Object.keys(own),
    download: (...a) => (own.download || base.download)(...a),
    confirm: async (...a) => !!(await (own.confirm || base.confirm)(...a)),
    openFile: (...a) => (own.openFile || base.openFile)(...a),
    set(parts = {}) {
      const before = { ...own };
      for (const k of Object.keys(parts)) {
        if (!PARTS.includes(k)) throw new Error(`a host offers ${PARTS.join(', ')}, not ${k}`);
        if (parts[k] == null) delete own[k];
        else if (typeof parts[k] !== 'function') throw new Error(`the host's ${k} must be a function`);
        else own[k] = parts[k];
      }
      return () => { for (const k of PARTS) delete own[k]; Object.assign(own, before); };
    },
  };
  return host;
}
