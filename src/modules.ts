// The modules of VRMX Studio for the web, in the order they were built. The selector's entries are made from this list
// (./places.js): a module each, but one for all that make clothes. A module is listed on the day it is built, never before: no placeholders (phase 1 plan, decision 14).
import type { Component } from 'vue';
import more from 'virtual:vrmx-studio/more-modules';

export interface StudioModule {
  /** Its id, used in the address (?module=hair) and by the shell. */
  id: string;
  /** Its short name, as the selector has it. */
  name: string;
  /** Its full name, for the tooltip and the window's title. */
  title: string;
  /** A lucide icon by its kebab-case name (src/studio/icons.js). */
  icon: string;
  /** The selector's entry it stands behind, if not one of its own: 'clothes' (src/places.js). */
  place?: string;
  /** For a module that makes garments: what the Clothes panel needs to send one back to it, and to start a new one. */
  edits?: {
    /** The extension by which an item of its making is known (it holds what the module needs to open it again). */
    holds: string;
    /** What editing means there, as on a button: "Edit Shape". */
    verb: string;
    /** How a new garment is made there: "With Sliders", and one line on what for. */
    make: string;
    about: string;
  };
  /** Loads it: its default export is the module's root component. */
  load: () => Promise<{ default: Component }>;
}

export const MODULES: StudioModule[] = [
  { id: 'hair', name: 'Hair', title: 'Hair Designer', icon: 'spline', load: () => import('@hair/module') },
  { id: 'avatar', name: 'Avatar', title: 'Avatar Editor', icon: 'user-round', load: () => import('@avatar/module') },
  { id: 'item', name: 'Item', title: 'Item Designer', icon: 'shirt', place: 'clothes',
    edits: { holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape', make: 'With Sliders', about: 'Tops, skirts, socks, gloves, shoes, hats and more, shaped by their lengths and widths.' },
    load: () => import('@item/module') },
  ...more, // a host's own, from outside this repository (docs/MORE-MODULES.md); none on the web
];
