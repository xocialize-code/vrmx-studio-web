<script setup lang="ts">
// The bar over a module's stage while it edits a garment for the Clothes panel: what is edited, and the way back. Done puts
// the change on the character, Cancel leaves her clothes as they were; the module gets back what was open in it before.
defineProps<{
  /** What is done to what: "Shape of", "Pattern of", and the garment's name. */
  what: string;
  name: string;
  /** Something to know about it, such as whose it is. */
  note?: string;
  /** What Done is doing now; the buttons wait. */
  busy?: string;
  /** Why Done didn't work. */
  error?: string;
  /** Whether there is anything to put on her yet. */
  changed?: boolean;
  /** What else she wears, shown in gray (avatar src/stage/rest.js): their names, and whether they are shown. */
  rest?: string[];
  restShown?: boolean;
}>();
defineEmits<{ (e: 'done'): void; (e: 'cancel'): void; (e: 'rest', shown: boolean): void }>();
</script>

<template>
  <div id="visit-bar" class="vs-visit" role="region" aria-label="Editing for Clothes">
    <span class="vs-visit-what">{{ what }} <b>{{ name }}</b></span>
    <span v-if="error" id="visit-error" class="vs-visit-note warn" role="alert">{{ error }}</span>
    <span v-else-if="busy" id="visit-busy" class="vs-visit-note" role="status">{{ busy }}</span>
    <span v-else-if="note" id="visit-note" class="vs-visit-note">{{ note }}</span>
    <button v-if="rest?.length" id="visit-rest" type="button" :class="['btn', 'xs', { on: restShown }]" :aria-pressed="restShown" :title="`Also worn, in gray: ${rest.join(', ')}. ${restShown ? 'Click to hide' : 'Click to show'}.`" @click="$emit('rest', !restShown)">Rest of Outfit</button>
    <button id="visit-cancel" type="button" class="btn xs" :disabled="!!busy" title="Back to Clothes; what the character wears stays as it was" @click="$emit('cancel')">Cancel</button>
    <button id="visit-done" type="button" class="btn xs primary" :disabled="!!busy" :title="changed ? 'Put the change on the character, and back to Clothes' : 'Back to Clothes; nothing has changed'" @click="$emit('done')">Done</button>
  </div>
</template>

<style>
.vs-visit { position: absolute; left: 50%; top: 10px; z-index: 30; display: flex; align-items: center; gap: 8px; width: max-content; max-width: calc(100% - 24px); padding: 6px 6px 6px 14px; transform: translateX(-50%); border: 1px solid var(--c-border); border-radius: 10px; background: var(--c-surface); color: var(--c-text-2); box-shadow: 0 4px 16px #00000052; font-size: 13px; }
.vs-visit-what { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.vs-visit-what b { color: var(--c-text); font-weight: 650; }
.vs-visit-note { flex: 0 1 auto; min-width: 0; color: var(--c-muted); font-size: 12px; }
.vs-visit-note.warn { color: var(--c-warn-text); }
.vs-visit .btn { flex: none; }
.vs-visit .btn.on { border-color: var(--c-accent); background: var(--hs-tool-on, var(--c-hover)); color: var(--hs-tool-on-text, var(--c-text)); }
.vs-visit .btn:first-of-type { margin-left: 8px; }
</style>
