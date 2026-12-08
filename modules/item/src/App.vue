<script setup lang="ts">
// The Item Designer's frame: the hair designer's regions at its sizes, as the Avatar Editor's (docs/avatar/DESIGN.md §1),
// so switching modules never moves the frame. vrmx-studio Docs/plans/OUTFIT-PLAN.md step 3 slice 4, the shell: Spec on
// the Avatar Editor's stage wearing the outfit, built live by vrmx-core's builders; the Outfit, Tailor, Look and Export
// panels; undo and redo; the outfit file; and the handle (window.__itemDesigner). The rail shows only built panels.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch, type Component } from 'vue';
import MenuBar from '@hair/components/MenuBar.vue';
import Icon from '@/components/Icon.vue';
import { createStage } from '@avatar/stage/stage.js';
import { VIEWS, VIEW_NAMES, revealLook } from '@avatar/stage/views.js';
import { LICENCES } from '@hair/core/export.js';
import { outfitBody, PRESET_IDS, FAMILY_NAMES } from '@vrmxa-core/outfit/index.js';
import { createOutfit, OUTFIT_FILE_SUFFIX } from './outfit/doc.js';
import { createOutfitPreview } from './outfit/preview.js';
import { toonMaterial } from './outfit/material.js';
import { exportItems } from './outfit/export.js';
import * as tailor from './outfit/tailor.js';
import { installHandle } from './handle.js';
import OutfitPanel from './panels/OutfitPanel.vue';
import TailorPanel from './panels/TailorPanel.vue';
import LookPanel from './panels/LookPanel.vue';
import ExportPanel from './panels/ExportPanel.vue';

const MODULE_ID = 'item';
const shell = inject<{ switcher: Component; active?: { value: string } } | null>('vrmx-studio-shell', null);
const inFront = () => !shell?.active || shell.active.value === MODULE_ID;

// ---- the outfit ----------------------------------------------------------------------------------------------------
const outfit = createOutfit();
const os = outfit.state;
const KEEP_KEY = 'vrmx-item-designer:kept';
const AUTHOR_KEY = 'vrmxa-hair-editor:author'; // the name the hair designer's export remembers: one author on this computer
// the outfit is kept on this computer as it changes, with whether it was saved to a file since, and comes back so on the
// next visit (a kept outfit with unsaved changes still asks before New or Open replaces it)
function restoreKept() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEEP_KEY) || 'null');
    if (!kept?.outfit) return false;
    outfit.commands.restore(kept);
    return true;
  } catch (e) { console.info('[item] the kept outfit could not be opened:', (e as Error)?.message || e); }
  return false;
}
if (!restoreKept()) outfit.commands.newOutfit();
watch(() => [os.name, os.garments, os.dirty], () => {
  try { localStorage.setItem(KEEP_KEY, JSON.stringify(outfit.commands.kept())); } catch { /* private mode */ }
}, { deep: true });
const selected = computed(() => os.garments.find((g: any) => g.id === os.selected) || null);
const findings = (id: string) => { try { return outfit.findings(id); } catch { return []; } };
// the garments as plain objects (not Vue's proxies) for vrmx-core, which copies and keeps them
const plainGarments = () => os.garments.map((g: any) => ({ id: g.id, recipe: JSON.parse(JSON.stringify(g.recipe)) }));

// ---- the stage -----------------------------------------------------------------------------------------------------
const stageHost = ref<HTMLElement | null>(null);
const stage = shallowRef<any>(null);
const preview = shallowRef<any>(null);
let body: any = null;
let specBytes: Uint8Array | null = null;
const ui = reactive({ view: 'front', loading: 'Loading Spec…', failed: '', backend: '', buildMs: 0, hidden: 0, panel: 'outfit' });
const darkLook = () => document.documentElement.classList.contains('dark');
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const look = () => revealLook({ dark: darkLook(), wire: cssVar('--c-reveal-wire'), band: cssVar('--c-reveal-band') });

async function fetchSpec() {
  const res = await fetch(`${import.meta.env.BASE_URL}models/spec.vrm`);
  if (!res.ok) throw new Error(`Spec (models/spec.vrm) is not in this build (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}
let markReady: () => void = () => {};
const ready = new Promise<void>((res) => { markReady = res; });

function show() {
  if (!preview.value) return;
  try {
    const r = preview.value.update(plainGarments(), outfit.unders());
    if (r.rebuilt.length) ui.buildMs = r.ms;
    ui.hidden = preview.value.hidden;
    ui.failed = '';
  } catch (e: any) {
    ui.failed = `The outfit couldn't be built: ${e?.message || e}`;
    console.error('[item]', e);
  }
}
// every change of the outfit is shown at once, at most once a frame
let showQueued = false;
watch(() => os.garments, () => {
  if (showQueued || !preview.value) return;
  showQueued = true;
  requestAnimationFrame(() => { showQueued = false; show(); });
}, { deep: true });

async function startStage() {
  try {
    const s = await createStage(stageHost.value as HTMLElement, { look, onLost: (m: string) => (ui.failed = m) });
    stage.value = markRaw(s);
    ui.backend = s.backend;
    specBytes = await fetchSpec();
    body = outfitBody(specBytes);
    const shown = await s.load(specBytes, { reveal: true });
    preview.value = markRaw(createOutfitPreview({ model: s.model, body, material: (c: any) => toonMaterial(c, s.mtoonMaterial) }));
    show();
    ui.loading = '';
    markReady();
    await shown?.ready;
  } catch (e: any) {
    markReady();
    ui.loading = '';
    ui.failed = `The stage could not start: ${e?.message || e}`;
    console.error('[item]', e);
  }
}

// ---- files ---------------------------------------------------------------------------------------------------------
function offerDownload(bytes: Uint8Array, name: string, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const fileInput = ref<HTMLInputElement | null>(null);
const notice = ref('');
const error = ref('');
function chooseFile() { fileInput.value?.click(); }
async function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0];
  (e.target as HTMLInputElement).value = '';
  if (f) await openText(await f.text(), f.name);
}
async function openText(text: string, name = 'outfit') {
  if (os.dirty && os.garments.length && !confirm('Open another outfit? This one has changes that are only kept on this computer, not in a file.')) return false;
  try { outfit.commands.open(text); error.value = ''; notice.value = `Opened ${name}.`; return true; }
  catch (e: any) { error.value = e?.message || String(e); return false; }
}
function saveFile({ download = true } = {}) {
  const file = outfit.commands.toFile();
  if (download) {
    const slug = os.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'outfit';
    offerDownload(new TextEncoder().encode(`${JSON.stringify(file, null, 1)}\n`), `${slug}${OUTFIT_FILE_SUFFIX}`, 'application/json');
  }
  outfit.commands.markSaved();
  notice.value = download ? 'Saved the outfit file.' : '';
  return file;
}
function newOutfit() {
  if (os.dirty && os.garments.length && !confirm('Start a new outfit? This one is only kept on this computer, not in a file.')) return;
  outfit.commands.newOutfit();
}

// ---- export --------------------------------------------------------------------------------------------------------
const exportForm = reactive({ author: (typeof localStorage !== 'undefined' && localStorage.getItem(AUTHOR_KEY)) || '', licence: LICENCES[0].url });
watch(() => exportForm.author, (v) => { try { localStorage.setItem(AUTHOR_KEY, v.trim()); } catch { /* private mode */ } });
const exportState = reactive({ busy: '', error: '', results: [] as any[] });
async function runExport({ ids = null as string[] | null, download = true, meta = null as any } = {}) {
  await ready;
  if (!specBytes) throw new Error('Spec is not loaded');
  const m = meta || { authors: [exportForm.author.trim()], licenseUrl: exportForm.licence };
  exportState.busy = 'Writing the items…'; exportState.error = '';
  try {
    const out = await exportItems(specBytes, plainGarments(), { meta: m, body, ids });
    exportState.results = out;
    if (download) for (const r of out) offerDownload(r.bytes, r.fileName, 'application/zip');
    return out.map(({ id, name, fileName, bytes, findings: f }) => ({ id, name, fileName, bytes, findings: f }));
  } catch (e: any) {
    exportState.error = e?.message || String(e);
    throw e;
  } finally { exportState.busy = ''; }
}
const exportAct = {
  exportSelected: () => selected.value && runExport({ ids: [selected.value.id] }).catch(() => {}),
  exportAll: () => runExport().catch(() => {}),
  chooseFile, saveFile: () => saveFile(),
};

// ---- the panels ----------------------------------------------------------------------------------------------------
const PANELS = [
  { id: 'outfit', name: 'Outfit', icon: 'shirt', title: 'Outfit: the garments' },
  { id: 'tailor', name: 'Tailor', icon: 'scissors', title: 'Tailor: the selected garment\'s shape' },
  { id: 'look', name: 'Look', icon: 'palette', title: 'Look: the selected garment\'s colour' },
  { id: 'export', name: 'Export', icon: 'download', title: 'Export: the items, and the outfit file' },
];
const panelName = computed(() => PANELS.find((p) => p.id === ui.panel)?.name || '');
function showPanel(id: string) {
  if (!PANELS.some((p) => p.id === id)) throw new Error(`no panel "${id}"; the panels: ${PANELS.map((p) => p.id).join(', ')}`);
  ui.panel = id;
}
function setView(v: string) {
  if (!VIEWS.includes(v)) throw new Error(`no view "${v}"; the views: ${VIEWS.join(', ')}`);
  ui.view = v;
  stage.value?.setView(v);
}
const act = outfit.commands;

// ---- menus, keys and the dock ------------------------------------------------------------------------------------------
const menus = computed(() => [
  { id: 'itFile', label: 'File', items: [
    { id: 'it-new', label: 'New Outfit', action: newOutfit },
    { id: 'it-open', label: 'Open Outfit…', key: '⌘O', action: chooseFile },
    { id: 'it-save', label: 'Save Outfit', key: '⌘S', action: () => saveFile() },
    { sep: true },
    { id: 'it-export-sel', label: 'Export Selected Item…', action: exportAct.exportSelected, disabled: !selected.value || !exportForm.author.trim() },
    { id: 'it-export-all', label: 'Export All Items…', key: '⇧⌘E', action: exportAct.exportAll, disabled: !os.garments.length || !exportForm.author.trim() },
  ] },
  { id: 'itEdit', label: 'Edit', items: [
    { id: 'it-undo', label: os.undoLabel ? `Undo ${os.undoLabel}` : 'Undo', key: '⌘Z', action: act.undo, disabled: !os.undoLabel },
    { id: 'it-redo', label: os.redoLabel ? `Redo ${os.redoLabel}` : 'Redo', key: '⇧⌘Z', action: act.redo, disabled: !os.redoLabel },
    { sep: true },
    { id: 'it-remove', label: 'Take Off the Selected Garment', action: () => selected.value && act.remove(selected.value.id), disabled: !selected.value },
  ] },
  { id: 'itView', label: 'View', items: [
    ...VIEWS.map((v: string, i: number) => ({ id: `it-view-${v}`, label: (VIEW_NAMES as any)[v], key: String(i + 1), checked: ui.view === v, action: () => setView(v) })),
    { sep: true },
    { id: 'it-reframe', label: 'Reset the View', action: () => stage.value?.reframe() },
  ] },
]);

function onKey(e: KeyboardEvent) {
  if (!inFront() || e.defaultPrevented) return;
  const mod = e.metaKey || e.ctrlKey;
  const k = e.key.toLowerCase();
  if (mod && !e.shiftKey && !e.altKey && k === 's') { e.preventDefault(); saveFile(); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'o') { e.preventDefault(); chooseFile(); return; }
  if (mod && e.shiftKey && !e.altKey && k === 'e') { e.preventDefault(); exportAct.exportAll(); return; }
  const typing = (e.target as HTMLElement)?.closest?.('textarea, select, input:not([type=range]):not([type=color]):not([type=checkbox]):not([type=radio])');
  if (mod && !e.altKey && k === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) act.redo(); else act.undo(); return; }
  if (mod && !e.shiftKey && !e.altKey && k === 'y' && !typing) { e.preventDefault(); act.redo(); return; }
  if (mod || e.altKey || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
  const n = ['1', '2', '3'].indexOf(e.key);
  if (n >= 0 && VIEWS[n]) { e.preventDefault(); setView(VIEWS[n]); }
}

const DOCK_KEY = 'vrmx-item-dock';
const dock = ref(Math.min(480, Math.max(240, Number(localStorage.getItem(DOCK_KEY)) || 300)));
function dragEdge(e: PointerEvent) {
  const x0 = e.clientX, w0 = dock.value;
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  const move = (m: PointerEvent) => { dock.value = Math.min(480, Math.max(240, w0 - (m.clientX - x0))); };
  const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); localStorage.setItem(DOCK_KEY, String(dock.value)); };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
}
const backendName = computed(() => ({ webgpu: 'WebGPU', webgl: 'WebGL', 'webgl-fallback': 'WebGL (fallback)' } as Record<string, string>)[ui.backend] || ui.backend);
const savedState = computed(() => (os.dirty ? 'Kept on this computer; not saved to a file' : 'Saved'));

onMounted(() => {
  const wait = <T extends (...a: any[]) => any>(fn: T) => async (...a: Parameters<T>) => { await ready; return fn(...a); };
  installHandle({
    outfit,
    tailor,
    ready,
    panel: () => ui.panel,
    stage: () => stage.value,
    preview: () => preview.value,
    commands: {
      ...Object.fromEntries(Object.entries(outfit.commands).filter(([k]) => !['open', 'toFile', 'markSaved', 'kept', 'restore'].includes(k)).map(([k, fn]) => [k, wait(fn as any)])),
      open: wait((file: any) => { const text = typeof file === 'string' ? file : JSON.stringify(file); outfit.commands.open(text); return outfit.commands.toFile(); }),
      save: wait((o: { download?: boolean } = {}) => saveFile({ download: o.download ?? false })),
      exportItems: (o: { ids?: string[]; download?: boolean; meta?: any } = {}) => runExport({ ids: o.ids ?? null, download: o.download ?? false, meta: o.meta ?? null }),
      setView: wait(setView),
      showPanel,
      presets: () => [...PRESET_IDS],
      families: () => [...FAMILY_NAMES],
    },
  });
  window.addEventListener('keydown', onKey);
  startStage();
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  preview.value?.dispose();
  stage.value?.dispose();
});
</script>

<template>
  <div class="app hs av it" :style="{ '--dock': `${dock}px` }">
    <main class="hs-main">
      <header class="hs-top">
        <MenuBar :menus="menus" />
        <div v-if="shell" class="hs-modules"><component :is="shell.switcher" /></div>
        <div v-else class="hs-title"><span>Item Designer</span></div>
        <input ref="fileInput" type="file" aria-label="Open an outfit" accept=".json,application/json" hidden @change="onFile" />
      </header>

      <div class="hs-options" role="toolbar" aria-label="What the stage shows">
        <span class="hs-opt-title"><Icon name="shirt" />Item</span>
        <div id="it-views" class="hs-seg2" role="group" aria-label="View">
          <button v-for="(v, i) in VIEWS" :id="`it-view-${v}-btn`" :key="v" type="button" :class="{ on: ui.view === v }" :title="`${(VIEW_NAMES as any)[v]} (${i + 1})`" @click="setView(v)">{{ (VIEW_NAMES as any)[v] }}</button>
        </div>
        <button id="it-undo-btn" type="button" class="hs-btn" :disabled="!os.undoLabel" :title="os.undoLabel ? `Undo ${os.undoLabel} (⌘Z)` : 'Undo (⌘Z)'" @click="act.undo()"><Icon name="undo-2" /></button>
        <button id="it-redo-btn" type="button" class="hs-btn" :disabled="!os.redoLabel" :title="os.redoLabel ? `Redo ${os.redoLabel} (⇧⌘Z)` : 'Redo (⇧⌘Z)'" @click="act.redo()"><Icon name="redo-2" /></button>
      </div>

      <nav class="hs-rail" aria-label="Panels">
        <button v-for="p in PANELS" :id="`it-panel-${p.id}`" :key="p.id" type="button" :class="['hs-slot', { on: ui.panel === p.id }]" :title="p.title" :aria-label="p.name" :aria-pressed="ui.panel === p.id" @click="showPanel(p.id)"><Icon :name="p.icon" /></button>
      </nav>

      <section class="hs-stage av-stage" aria-label="Stage">
        <div ref="stageHost" class="stage-canvas"></div>
        <div class="av-view-name">{{ (VIEW_NAMES as any)[ui.view] }}</div>
        <div v-if="ui.loading" class="stage-message">{{ ui.loading }}</div>
        <div v-else-if="ui.failed" class="stage-message warn">{{ ui.failed }}</div>
      </section>

      <div class="hs-edge" role="separator" aria-orientation="vertical" aria-label="Dock width" @pointerdown="dragEdge"></div>

      <aside class="hs-dock av-dock it-dock" :aria-label="panelName">
        <div class="hs-panel hs-right">
          <div class="hs-tabs av-dock-head"><button type="button" class="on">{{ panelName }}</button></div>
          <div class="hs-panel-body">
            <OutfitPanel v-if="ui.panel === 'outfit'" :state="os" :label-of="outfit.labelOf" :findings="findings" :act="act" />
            <TailorPanel v-else-if="ui.panel === 'tailor'" :garment="selected" :label="selected ? outfit.labelOf(selected) : ''" :findings="selected ? findings(selected.id) : []" :act="act" />
            <LookPanel v-else-if="ui.panel === 'look'" :garment="selected" :act="act" />
            <ExportPanel v-else :form="exportForm" :licences="LICENCES" :results="exportState.results" :busy="exportState.busy" :error="exportState.error || error" :has-selected="!!selected" :has-any="!!os.garments.length" :act="exportAct" />
            <p v-if="notice && ui.panel === 'export'" class="caption it-notice">{{ notice }}</p>
          </div>
        </div>
      </aside>

      <footer class="hs-status">
        <span id="it-saved">{{ savedState }}</span>
        <span id="it-count">{{ os.garments.length }} garment{{ os.garments.length === 1 ? '' : 's' }}</span>
        <span v-if="os.undoLabel" id="it-undo-label" title="⌘Z">Undo: {{ os.undoLabel }}</span>
        <span v-if="ui.buildMs" id="it-build">built in {{ ui.buildMs }} ms</span>
        <span v-if="backendName">{{ backendName }}</span>
        <span class="msg" :class="{ warn: !!ui.failed }">{{ ui.failed || '' }}</span>
      </footer>
    </main>
  </div>
</template>
