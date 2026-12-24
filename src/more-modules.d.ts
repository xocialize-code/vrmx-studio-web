// Written by scripts/more-modules.mjs when the page is built: the modules of VRMX_STUDIO_MODULES' folders, or none.
declare module 'virtual:vrmx-studio/more-modules' {
  const modules: import('./modules').StudioModule[];
  export default modules;
}
