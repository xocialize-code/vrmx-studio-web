// What the Item Designer hangs in the wardrobe of the Clothes panel (docs/MORE-MODULES.md): the garments of the outfits
// somebody saved, and the changing of one while it is worn. Its ready-made ones are the wardrobe's own cards already. Light: the building is loaded when it is asked for.
export default {
  cuts: [],
  change: {
    choices: async (bytes) => (await import('./change.js')).choices(bytes),
    make: async (id, set, o) => (await import('./change.js')).change(id, set, o),
  },
  yours: {
    format: 'vrmx-studio-outfit-design', word: 'Sliders',
    read: async (files) => (await import('./yours.js')).read(files),
    madeOf: async (bytes) => (await import('./yours.js')).madeOf(bytes),
    make: async (files, o) => (await import('./yours.js')).make(files, o),
  },
};
