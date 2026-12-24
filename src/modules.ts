// The modules of VRMX Studio for the web, in the order they were built. The order is the selector's, and ⌥1, ⌥2 … follow
// it. A module is listed on the day it is built, never before: no placeholders (phase 1 plan, decision 14).
import type { Component } from 'vue';
import more from 'virtual:vrmx-studio/more-modules';

export interface StudioModule {
  /** Its id, used in the address (?module=hair) and by the shell. */
  id: string;
  /** Its short name, shown beside its icon while it is in front. */
  name: string;
  /** Its full name, for the tooltip and the window's title. */
  title: string;
  /** A lucide icon by its kebab-case name (src/studio/icons.js). */
  icon: string;
  /** Loads it: its default export is the module's root component. */
  load: () => Promise<{ default: Component }>;
}

export const MODULES: StudioModule[] = [
  { id: 'hair', name: 'Hair', title: 'Hair Designer', icon: 'spline', load: () => import('@hair/module') },
  { id: 'avatar', name: 'Avatar', title: 'Avatar Editor', icon: 'user-round', load: () => import('@avatar/module') },
  { id: 'item', name: 'Item', title: 'Item Designer', icon: 'shirt', load: () => import('@item/module') },
  ...more, // a host's own, from outside this repository (docs/MORE-MODULES.md); none on the web
];
