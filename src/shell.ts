// What the shell gives its modules (Vue's provide/inject), under a plain string key so that a module needs nothing from
// the shell to build on its own:
//   modules    the list (src/modules.ts)
//   active     the id of the module in front (a ref)
//   open(id)   brings a module to the front
//   switcher   the module selector, for the module to show in its top row where its own title would be
//   provide(id, handle)  a module offers the others a handle (plain functions); → a function that takes it back
//   hosted     the parts a host (VRMX Studio on the Mac) shows with its own controls in place of the page's (a ref:
//              'switcher' is the selector above; the modules read the rest), from ?hosted= or window.__studio.setHosted
//   handle(id)  a module's handle, mounting the module hidden first if it hasn't been opened (null if it offers none):
//              how the Avatar asks the hair designer for its hair, or hands it one to edit
// A module that isn't in front stays mounted with its work as it was, only hidden: it should leave the keyboard alone
// while `active` isn't its id.
import type { Component, Ref } from 'vue';
import type { StudioModule } from './modules';

export const SHELL_KEY = 'vrmx-studio-shell';

export interface StudioShell {
  modules: StudioModule[];
  active: Ref<string>;
  open: (id: string) => void;
  switcher: Component;
  provide: (id: string, handle: object) => () => void;
  handle: <T = any>(id: string) => Promise<T | null>;
  hosted: Ref<string[]>;
}
