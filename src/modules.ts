// The modules of VRMX Studio for the web, in the order they were built. The selector's entries are made from this list
// (./places.js): a module each, but one for all that make clothes. A module is listed on the day it is built, never before: no placeholders (phase 1 plan, decision 14).
import { takes as sceneTakes } from '../modules/scene/agent/module.json';
import type { Component } from 'vue';
import more from 'virtual:vrmx-studio/more-modules';

/** A module's ready-made garments, as cuts of the wardrobe's cards (modules/avatar/src/wardrobe/catalog.js). */
export interface ModuleWardrobe {
  /** Cards the wardrobe doesn't have yet. after: the card it stands behind; words: what else a search finds it by. */
  cards?: { id: string; name: string; place: string; after?: string; words?: string }[];
  /** card: the card it is a cut of; first: it is what a click on the card puts on; picture: an address; flat: a picture in one plain color;
   * instead: other cuts of this module that come off when it is put on, though both could be worn. */
  cuts: { id: string; card: string; name: string; first?: boolean; picture?: string | null; flat?: boolean; instead?: string[] }[];
  /**
   * Makes one for a figure (body: the character's body sliders that aren't 0). worn: the garments of its own making she wears.
   * → items: the garment's .vrmxw first, then the next revision of each worn one that lies otherwise with it on
   */
  make?(id: string, o: { name: string; body: Record<string, number>; worn: WornItem[] }): Promise<{ items: Uint8Array[] }>;
  /** Several at once, for an outfit, where they are made better together. → items in this order */
  makeAll?(some: { id: string; name: string }[], o: { body: Record<string, number> }): Promise<{ items: Uint8Array[] }>;
  /** Items of its making that are about to be worn together. → the next revision of those that lie otherwise then; none when they are as they should be */
  again?(worn: WornItem[], o: { body: Record<string, number> }): Promise<{ items: Uint8Array[] }>;
  /** What the Clothes panel changes about a garment of its making while she wears it, without opening the module. */
  change?: {
    /** What there is to change, and how it is now. */
    choices(bytes: Uint8Array): Promise<GarmentChoices>;
    /** set: what is changed, and nothing else; worn: the garments of its making she wears, this one among them. → its next revision first, then that of each other one that lies otherwise now; none when nothing is different */
    make(id: string, set: GarmentChange, o: { body: Record<string, number>; worn: WornItem[]; spec: () => Promise<Uint8Array> }): Promise<{ items: Uint8Array[] }>;
  };
  /** Ready-made outfits. wear: the keys of the cuts, of the wardrobe's own ("socks/knee") and of this module's ("notes:long"). */
  outfits?: { id: string; name: string; wear: string[]; picture?: string | null; words?: string }[];
  /** For a module whose projects a host keeps in its Library: the garments in them, as the Clothes panel lists them under Yours. */
  yours?: {
    /** The `format` its project files say. */
    format: string;
    /** What a garment of its making is called for short: "Sliders". */
    word: string;
    /** files: a project's, { path: base64 }. id: what make() knows a garment by; type: VRMX-W's; sub: one more word; item: the id it was last worn as; made: a print of what it is. */
    read(files: Record<string, string>): Promise<{ name: string; garments: { id: string | number; name: string; type: string; sub?: string | null; item?: string | null; made: string }[] }>;
    /** The print of an item it made, equal to `made` while neither was changed; null when it can't tell. */
    madeOf(bytes: Uint8Array): Promise<string | null>;
    /** Makes new items from a project, which stays as it is. only: some of its garments; spec: gives Spec's model. → the garments' items first, in the project's order, then as make() */
    make(files: Record<string, string>, o: { only?: (string | number)[] | null; body: Record<string, number>; worn: WornItem[]; author?: string | null; spec: () => Promise<Uint8Array> }): Promise<{ items: Uint8Array[] }>;
  };
}
/** A garment as the Clothes panel changes it. */
export interface GarmentChoices {
  /** The cloths it is made of, the main one first: a skirt has one, a jacket with its shirt front two or three. cloth and print: the ids of what it has now, of the lists below (cloth null: there is none to choose). */
  parts: { id: string; name: string; cloth: string | null; print: string; colors: { id: string; name: string; hex: string }[] }[];
  cloths: { id: string; name: string }[];
  prints: { id: string; name: string }[];
  /** Null where it has none to change. hems: the places on her its hem can be asked to end at, from above, where there are any (at: as one says it in a sentence, "the knee"); hem: the one it is kept at, if it was asked. */
  length: (GarmentSlider & { hem?: string | null; hems?: { id: string; name: string; at?: string }[] }) | null;
  size: GarmentSlider | null;
  /** The sleeves it can have, where it can have others: a top whose armholes take any of them. value: the ones it has; start: the ones it is made with. */
  sleeves?: { value: string; start: string; list: { id: string; name: string; about?: string }[] } | null;
}
/** unit '%': 0 to 1; 'cm': centimetres more or less than it is made with. start: where it began, which Reset goes back to; name: what it is called here, if not Length or Size. */
export interface GarmentSlider { min: number; max: number; step: number; value: number; start: number; unit: '%' | 'cm'; name?: string }
/** part: which of its cloths (the first when left out), for cloth, print and color. hem: one of length's `hems`, in place of length: a garment asks for one or the other. */
export interface GarmentChange { part?: string; cloth?: string; print?: string; color?: { id: string; hex: string }; length?: number; hem?: string; size?: number; sleeves?: string }
/** An item that the character wears. */
export interface WornItem { id: string; bytes: Uint8Array }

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
  /** What it takes from the others that is handed to it, by its kind (docs/AGENTS.md), as its agent/module.json says: 'character' puts it into the Avatar Editor's "Use in". */
  takes?: string[];
  /** What the button for that is called: "Use in Animation". Left out: "Use in" and its title. */
  use?: string;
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
  /** For a module with ready-made garments for the wardrobe in the Clothes panel: loads its list and its maker, without starting the module (docs/MORE-MODULES.md). */
  wardrobe?: () => Promise<{ default: ModuleWardrobe }>;
  /** Loads it: its default export is the module's root component. */
  load: () => Promise<{ default: Component }>;
}

export const MODULES: StudioModule[] = [
  { id: 'hair', name: 'Hair', title: 'Hair Designer', icon: 'spline', load: () => import('@hair/module') },
  { id: 'avatar', name: 'Avatar', title: 'Avatar Editor', icon: 'user-round', load: () => import('@avatar/module') },
  { id: 'item', name: 'Item', title: 'Item Designer', icon: 'shirt', place: 'clothes',
    edits: { holds: 'x-xocialize.outfit-recipe', verb: 'Edit Shape', make: 'With Sliders', about: 'Tops, skirts, socks, gloves, shoes, hats and more, shaped by their lengths and widths.' },
    wardrobe: () => import('@item/wardrobe/index.js') as Promise<{ default: ModuleWardrobe }>,
    load: () => import('@item/module') },
  { id: 'scene', name: 'Scenes', title: 'Scenes', icon: 'house', takes: sceneTakes, load: () => import('@scene/module') },
  ...more, // a host's own, from outside this repository (docs/MORE-MODULES.md); none on the web
];
