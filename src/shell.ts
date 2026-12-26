// What the shell gives its modules (Vue's provide/inject), under a plain string key so that a module needs nothing from
// the shell to build on its own:
//   modules    the list (src/modules.ts)
//   active     the id of the module in front (a ref)
//   open(id)   brings a module to the front, as it is
//   places, place, go(id)  the selector's entries (src/places.js), the one that is lit (a ref), and to one of them: go('clothes')
//              is the Avatar Editor with its Clothes panel. A module behind two entries has a say in which is lit: its
//              handle's place() names it, and showPlace(id) is called when somebody goes to one
//   switcher   the module selector, for the module to show in its top row where its own title would be
//   visitBar   the bar over a module's stage while it edits a garment for the Clothes panel (src/VisitBar.vue): what is
//              edited, Cancel and Done
//   provide(id, handle)  a module offers the others a handle (plain functions); → a function that takes it back. Its `nap` lets the
//              module give back its graphics while nobody looks (docs/MORE-MODULES.md, "A place at rest")
//   hosted     the parts a host (VRMX Studio on the Mac) shows with its own controls in place of the page's (a ref:
//              'switcher' is the selector above; the modules read the rest), from ?hosted= or window.__studio.setHosted
//   handle(id)  a module's handle, mounting the module hidden first if it hasn't been opened (null if it offers none):
//              how the Avatar asks the hair designer for its hair, or hands it one to edit
//   offered(id)  the same handle if the module has offered one already, else null: for a question that isn't worth opening it for
// A module that isn't in front stays mounted with its work as it was, only hidden: it should leave the keyboard alone
// while `active` isn't its id.
import type { Component, Ref } from 'vue';
import type { StudioModule } from './modules';
import type { StudioPlace } from './places';

export const SHELL_KEY = 'vrmx-studio-shell';

export interface StudioShell {
  modules: StudioModule[];
  active: Ref<string>;
  open: (id: string) => void;
  places: StudioPlace[];
  place: Ref<string | null>;
  go: (id: string) => Promise<void>;
  switcher: Component;
  visitBar: Component;
  provide: (id: string, handle: object) => () => void;
  handle: <T = any>(id: string) => Promise<T | null>;
  offered: <T = any>(id: string) => T | null;
  hosted: Ref<string[]>;
}
