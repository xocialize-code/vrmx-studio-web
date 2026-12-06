// What the shell gives its modules (Vue's provide/inject), under a plain string key so that a module needs nothing from
// the shell to build on its own:
//   modules    the list (src/modules.ts)
//   active     the id of the module in front (a ref)
//   open(id)   brings a module to the front
//   switcher   the module selector, for the module to show in its top row where its own title would be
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
}
