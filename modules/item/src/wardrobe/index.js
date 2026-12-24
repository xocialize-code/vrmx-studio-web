// What the Item Designer hangs in the wardrobe of the Clothes panel (docs/MORE-MODULES.md): the garments of the outfits
// somebody saved. Its ready-made ones are the wardrobe's own cards already. Light: the building is loaded when it is asked for.
export default {
  cuts: [],
  yours: {
    format: 'vrmx-studio-outfit-design', word: 'Sliders',
    read: async (files) => (await import('./yours.js')).read(files),
    madeOf: async (bytes) => (await import('./yours.js')).madeOf(bytes),
    make: async (files, o) => (await import('./yours.js')).make(files, o),
  },
};
