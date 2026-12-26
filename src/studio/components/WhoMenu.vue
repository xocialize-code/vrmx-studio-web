<!-- Who is shown: Spec, the other published figures, and the characters that came from the Avatar Editor (people.js). For every module that shows a character.
  id: what the button and the entries are called in the page; who: { id, name } of the one who is shown; people: people.js all(); coming: the name of somebody who is on her way, or ''; use: what the Avatar Editor's button for this module is called -->
<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import Icon from './Icon.vue';
import { FIGURES } from '../people.js';
const props = defineProps({ id: String, who: Object, people: Array, coming: String, ready: Boolean, label: String, title: String, use: String });
const emit = defineEmits(['pick', 'forget', 'open']);
const open = ref(false), root = ref(null), at = ref(null), pictures = new Map();
/** A character's picture, as an address the page can show. */
const picture = (p) => { if (!p.picture) return null; const was = pictures.get(p.id); if (was?.of === p.picture) return was.url; if (was) URL.revokeObjectURL(was.url); const url = URL.createObjectURL(p.picture); pictures.set(p.id, { of: p.picture, url }); return url; };
const said = computed(() => (props.coming ? `${props.coming} is coming…` : props.who.name));
const button = () => root.value?.querySelector('[aria-haspopup]');
const away = (e) => { if (!root.value?.contains(e.target)) open.value = false; };
/** The bar above the stage scrolls sideways and would cut the list off, so it is placed on the page itself, under its button. */
watch(open, (yes) => { if (yes) { const r = button().getBoundingClientRect(); at.value = { top: `${r.bottom + 6}px`, left: `${Math.max(8, Math.min(r.left, innerWidth - 256))}px` }; window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key, true); nextTick(() => root.value?.querySelector('[aria-checked=true]')?.focus()); } else gone(); });
const gone = () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); };
onBeforeUnmount(() => { gone(); for (const { url } of pictures.values()) URL.revokeObjectURL(url); });
const pick = (id) => { open.value = false; if (id !== props.who.id) emit('pick', id); };
/** Up and down go through the list, as in any menu; Escape closes it. */
function key(e) {
  const l = [...root.value.querySelectorAll('[role=menuitemradio]')], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
  if (e.key === 'Escape') { open.value = false; button().focus(); } else if (to !== undefined) l[(to + l.length) % l.length]?.focus(); else return; e.preventDefault(); e.stopPropagation();
}
</script>
<template>
  <div ref="root" class="hs-who">
    <button :id="id" type="button" class="hs-btn" :disabled="!ready || !!coming" aria-haspopup="menu" :aria-expanded="open" :title="title" @click="open = !open"><Icon name="user-round" /><span class="name">{{ said }}</span><Icon name="chevron-down" /></button>
    <div v-if="open" class="hs-who-list" :style="at" role="menu" :aria-label="label">
      <button v-for="f in FIGURES" :id="`${id}-${f.id}`" :key="f.id" type="button" role="menuitemradio" :aria-checked="who.id === f.id" @click="pick(f.id)"><span class="face"><Icon name="person-standing" /></span><span class="name">{{ f.name }}</span><Icon v-if="who.id === f.id" name="check" /></button>
      <p class="caption">Your characters</p>
      <div v-for="p in people" :key="p.id" class="row">
        <button type="button" role="menuitemradio" :data-person="p.id" :aria-checked="who.id === p.id" @click="pick(p.id)"><span class="face"><img v-if="picture(p)" :src="picture(p)" alt="" /><Icon v-else name="user-round" /></span><span class="name">{{ p.name }}</span><Icon v-if="who.id === p.id" name="check" /></button>
        <button type="button" class="forget" :aria-label="`Remove ${p.name} from this list`" title="Remove from this list. Your own file stays as it is" @click="emit('forget', p.id)"><Icon name="x" /></button>
      </div>
      <p class="caption">{{ people.length ? 'The last five are kept.' : 'None yet.' }} Send one over from the Avatar with {{ use }}.</p>
      <button :id="`${id}-open`" type="button" role="menuitem" @click="open = false; emit('open')"><span class="face"><Icon name="folder-open" /></span><span class="name">Open a Character’s File…</span></button>
    </div>
  </div>
</template>
<style>
.hs-who { position: relative; }
.hs-who > .hs-btn .name { max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hs-who-list { position: fixed; z-index: 40; width: 240px; max-height: 70vh; overflow: auto; padding: 5px; border: 1px solid var(--hs-divider); border-radius: 8px; background: var(--hs-bar); box-shadow: 0 10px 30px #0008; }
.hs-who-list button { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 30px; padding: 3px 7px; border-radius: 5px; font-size: 12px; text-align: left; color: #dcdcdc; }
.hs-who-list button:hover, .hs-who-list button:focus-visible { background: var(--hs-hover); }
.hs-who-list .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hs-who-list .ico { flex: none; width: 14px; height: 14px; }
.hs-who-list .face { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 5px; overflow: hidden; background: #ffffff10; } .hs-who-list .face img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 12%; }
.hs-who-list .row { display: flex; align-items: center; } .hs-who-list .row .forget { flex: none; justify-content: center; width: 24px; padding: 0; opacity: .5; } .hs-who-list .row .forget:hover { opacity: 1; }
.hs-who-list .caption { margin: 7px 7px 4px; white-space: normal; line-height: 1.35; font-size: 11px; color: var(--hs-label); }
</style>
