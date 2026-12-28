<!-- The Clothes panel in the dock, beside the wardrobe (WardrobeShelf.vue): what the character wears besides its hair
     (clothes, shoes, hats, accessories); the chosen one with its cuts, its sleeves, fabric,
     colour, length and size (GarmentRows.vue), Edit (in the module that made it), Place and Take
     Off; and the outfit: which one it is, and keeping what is worn as one. Each change is one undo step through
     vrmx-core's closet. The stage shows what is worn as a save draws it: Spec-fitted garments fitted
     to the edited body, shoes lifting the figure. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Btn from '@/components/Btn.vue';
import Icon from '@/components/Icon.vue';
import GarmentRows from './GarmentRows.vue';
import { leftOffText } from '../character/wearing.js';

type Outfit = { key: string; id: string | null; name: string; worn: boolean; changed: boolean };
type Piece = { id: string; name: string; type: string; slot: string; worn: boolean; thumbnail: string | null; source: string | null; model?: string | null };
type Maker = { id: string; title: string; icon: string; verb: string; make: string; about: string };
type Card = { id: string; name: string; cuts: { key: string; name: string }[] };
const props = defineProps<{
  clothes: Piece[];
  /** which of the wardrobe's cards, and which cut of it (null when that can't be told), each of the clothes is */
  ofCard?: Record<string, { card: Card; cut: string | null }>;
  /** the worn item chosen, here or on its card */
  chosen?: string | null;
  /** the modules that make clothes (the shell's), and which of the clothes each can open again */
  makers?: Maker[];
  madeIn?: Record<string, { module: string; verb: string; word?: string }>;
  /** all the outfits: the person's own (those with an id are in this character's closet) and the ready-made ones */
  outfits?: { own: Outfit[]; ready: Outfit[] };
  /** which of the clothes are the person's own, and what each says of itself (wardrobe/yours.js) */
  own?: { list: { key: string; word: string }[]; of: Record<string, string> };
  /** what can be changed about the chosen one beside her (wardrobe/clothes.js), and the one a change is being made to */
  choices?: any;
  changing?: string | null;
  lock: string | null;
  /** the clothes' small pictures, by id */
  thumbs: Record<string, string>;
  /** what the last wear of several items left off (the store's `left`) */
  left?: { id: string; name: string; by: { id: string; name: string } | null }[];
  disabled?: boolean;
  /** how far worn shoes raise the figure, metres */
  lift?: number;
  /** how long the last fit of the clothes to this body took, ms (null: nothing to fit) */
  fitMs?: number | null;
  /** the item being placed on Spec (Move, Turn, Size, Shape written into the item), or null */
  placing?: { id: string; name: string; mode: string; eachSide: boolean; pair: boolean; grid: number[]; picked: number[] | null; revision: number; lift: number | null; placed?: number | null } | null;
  act: {
    edit: (id: string) => void;
    change: (id: string, set: any) => any;
    choose: (id: string) => void;
    wear: (key: string) => void;
    takeOff: (id: string) => void;
    saveOutfit: (name: string, over?: string | null) => void;
    renameOutfit: (id: string, name: string) => void;
    deleteOutfit: (id: string) => void;
    place: (id: string | null, mode?: string) => void;
    placeEachSide: (on: boolean) => void;
    nudge: (change: any) => void;
    exportItem: (id: string) => void;
    clearPlace: (id: string) => void;
  };
}>();

const off = computed(() => props.disabled || !!props.lock);
const worn = computed(() => props.clothes.filter((c) => c.worn));
const TYPE_NAMES: Record<string, string> = { top: 'Top', coat: 'Coat', dress: 'Dress', skirt: 'Skirt', pants: 'Trousers', shorts: 'Shorts', legwear: 'Legwear', socks: 'Socks', shoes: 'Shoes', gloves: 'Gloves', hat: 'Hat', bodyAccessory: 'Accessory', tail: 'Tail', glasses: 'Glasses' };
const cutName = (c: Piece) => { const o = props.ofCard?.[c.id]; return o?.cut && o.card.cuts.length > 1 ? o.card.cuts.find((k) => k.key === o.cut)?.name || '' : ''; };
const ownWord = (c: Piece) => { const key = props.own?.of[c.id]; return key ? props.own!.list.find((g) => g.key === key)?.word || '' : ''; };
const sub = (c: Piece) => ownWord(c) || cutName(c) || [TYPE_NAMES[c.type] || c.type, c.source && !props.ofCard?.[c.id]?.cut ? `from ${c.source}` : ''].filter(Boolean).join(' · ');
const picked = computed(() => worn.value.find((c) => c.id === props.chosen) || null);
// (another cut would take the place of a garment of the person's own, not change it. One that was only changed beside her has
// its cuts still: it stays in her closet when another is put on)
const card = computed(() => (picked.value && (!props.own?.of[picked.value.id] || props.ofCard?.[picked.value.id]?.cut && props.own.of[picked.value.id].startsWith('closet:')) ? props.ofCard?.[picked.value.id]?.card || null : null));
const cut = computed(() => (picked.value ? props.ofCard?.[picked.value.id]?.cut || null : null));
const makerOf = (id: string) => props.makers?.find((m) => m.id === props.madeIn?.[id]?.module)?.title || 'Its module';

// the outfit: the one that is worn as it is, or that was changed since; a name to keep what is worn under
const outfit = computed(() => { const all = [...(props.outfits?.own || []), ...(props.outfits?.ready || [])]; return all.find((o) => o.worn) || all.find((o) => o.changed) || null; });
const outfitName = ref('');
const renaming = ref(false);
const renameTo = ref('');
watch(() => outfit.value?.key, () => { renaming.value = false; });
function saveNew() {
  const name = outfitName.value.trim();
  if (!name) return;
  props.act.saveOutfit(name);
  outfitName.value = '';
}
function startRename() { renameTo.value = outfit.value!.name; renaming.value = true; }
function doRename() {
  const o = outfit.value, name = renameTo.value.trim();
  if (o?.id && name && name !== o.name) props.act.renameOutfit(o.id, name);
  renaming.value = false;
}

// placing an item on Spec: the gizmo's modes on the stage, and the same changes typed in (each one undo step, written
// into the item as its next revision)
const PLACE_MODES = [
  { mode: 'translate', label: 'Move', icon: 'move', title: 'Move it on Spec: drag the arrows on the stage' },
  { mode: 'rotate', label: 'Turn', icon: 'rotate-cw', title: 'Turn it on Spec: drag a ring on the stage' },
  { mode: 'scale', label: 'Size', icon: 'maximize-2', title: 'Size it: drag a handle on the stage' },
  { mode: 'shape', label: 'Shape', icon: 'grid-2x2', title: 'Bend it: pick one of the lattice points on the stage, then drag it' },
];
const nudge = ref({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, size: 100 });
const pointMove = ref({ x: 0, y: 0, z: 0 });
const nudgeEdited = computed(() => { const n = nudge.value; return [n.x, n.y, n.z, n.tx, n.ty, n.tz].some((v) => +v) || +n.size !== 100; });
const num = (v: any) => (Number.isFinite(+v) ? +v : 0);
function applyNudge() {
  const n = nudge.value;
  props.act.nudge({ place: { move: [num(n.x) / 100, num(n.y) / 100, num(n.z) / 100], turn: [num(n.tx), num(n.ty), num(n.tz)], size: Math.max(50, Math.min(200, num(n.size) || 100)) / 100 } });
  nudge.value = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, size: 100 };
}
function applyPoint() {
  const p = props.placing;
  if (!p?.picked) return;
  const m = pointMove.value;
  props.act.nudge({ shape: { grid: p.grid, points: [{ at: p.picked, move: [num(m.x) / 1000, num(m.y) / 1000, num(m.z) / 1000] }] } });
  pointMove.value = { x: 0, y: 0, z: 0 };
}
const placeCaption = computed(() => {
  const p = props.placing;
  if (!p) return '';
  const pair = p.pair && p.eachSide ? ' Each side changes on its own, the right one mirrored: a move to the side moves them apart, a turn turns both toes out.' : '';
  if (p.mode === 'shape') return `Pick a point of the lattice on the stage, then drag it: the item bends around it.${p.pair && p.eachSide ? ' The points are on the left one; the right one follows, mirrored.' : ''}`;
  return `Drag the handles on the stage; each drag changes the item itself (its next revision, one undo step).${pair}`;
});

</script>

<template>
  <section class="hs-section av-look av-clothes">
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <h3>Wearing</h3>
    <div v-if="worn.length" class="av-wears" role="list" aria-label="Wearing">
      <div v-for="c in worn" :id="`av-clothes-worn-${c.id}`" :key="c.id" role="listitem" :class="['av-wear', { on: c.id === chosen }]">
        <button :id="`av-clothes-pick-${c.id}`" type="button" class="av-wear-pick" :aria-pressed="c.id === chosen" :title="`Choose ${c.name}: its cut, editing and placing are below`" @click="act.choose(c.id)">
          <img v-if="thumbs[c.id]" class="thumb" :src="thumbs[c.id]" alt="" /><Icon v-else name="shirt" />
          <span class="grow"><span class="name truncate">{{ c.name }}</span><span class="sub truncate">{{ sub(c) }}</span></span>
        </button>
        <Btn :id="`av-clothes-off-${c.id}`" size="xs" icon-only icon="x" :disabled="off" :title="`Take ${c.name} off (one undo step)`" @click="act.takeOff(c.id)" />
      </div>
    </div>
    <p v-else class="caption">Nothing worn besides the hair. A click on a card in the wardrobe puts it on.</p>

    <div v-if="picked" id="av-clothes-chosen" class="av-picked">
      <h3>{{ picked.name }}</h3>
      <div v-if="(card?.cuts?.length || 0) > 1" class="av-cuts" role="group" :aria-label="`${picked.name}: cut`">
        <span class="av-cuts-label">Cut</span>
        <span class="av-cuts-list">
          <button v-for="k in card!.cuts" :id="`av-cut-${k.key.replace(/[^a-z0-9-]+/gi, '-')}`" :key="k.key" type="button" :class="['av-cut', { on: k.key === cut }]" :aria-pressed="k.key === cut" :disabled="off" :title="k.key === cut ? 'Worn now' : `Wear the ${card!.name.toLowerCase()} in this cut instead (one undo step)`" @click="k.key !== cut && act.wear(k.key)">{{ k.name }}</button>
        </span>
      </div>
      <GarmentRows v-if="choices?.id === picked.id" :key="picked.id" :choices="choices" :name="picked.name" :disabled="!!lock || (disabled && !changing)" :busy="!!changing" :act="(set: any) => act.change(picked!.id, set)" />
      <div class="av-picked-acts">
        <Btn v-if="madeIn?.[picked.id]" :id="`av-clothes-edit-${picked.id}`" variant="primary" :disabled="off" @click="act.edit(picked.id)">{{ madeIn[picked.id].verb }}…</Btn>
        <Btn :id="`av-clothes-place-${picked.id}`" icon-only icon="move-3d" :class="{ on: placing?.id === picked.id }" :aria-pressed="placing?.id === picked.id" :disabled="off" :title="placing?.id === picked.id ? 'Stop placing it' : 'Place: move, turn, size or bend it, written into the item'" @click="act.place(placing?.id === picked.id ? null : picked.id)" />
        <Btn id="av-clothes-take-off" :disabled="off" title="Take it off (one undo step)" @click="act.takeOff(picked.id)">Take Off</Btn>
      </div>
      <p v-if="madeIn?.[picked.id]?.word" class="caption">The {{ madeIn[picked.id].word }} opens it by itself. Use on Avatar there brings you back here with the change.</p>
      <p v-else-if="madeIn?.[picked.id]" class="caption">{{ makerOf(picked.id) }} opens it together with what else is worn. Done brings you back here with the change.</p>
      <p v-else class="caption">It doesn’t hold what it was made from, so it can be placed but not edited.</p>
    </div>
    <template v-if="placing">
      <h3 id="av-place-title">Place {{ placing.name }}</h3>
      <div class="av-fit-modes" role="group" :aria-label="`Place ${placing.name} on the stage`">
        <Btn v-for="m in PLACE_MODES" :id="`av-place-mode-${m.label.toLowerCase()}`" :key="m.mode" size="xs" :icon="m.icon" :class="{ on: placing.mode === m.mode }" :aria-pressed="placing.mode === m.mode" :disabled="off" :title="m.title" @click="act.place(placing.id, m.mode)">{{ m.label }}</Btn>
        <Btn id="av-place-done" size="xs" title="Stop placing (Esc)" @click="act.place(null)">Done</Btn>
      </div>
      <p class="caption">{{ placeCaption }}</p>
      <label v-if="placing.pair" class="av-check"><input id="av-place-each-side" type="checkbox" :checked="placing.eachSide" :disabled="off" @change="act.placeEachSide(($event.target as HTMLInputElement).checked)" /> Each side on its own</label>
      <template v-if="placing.mode === 'shape'">
        <p v-if="!placing.picked" class="caption">No point picked yet.</p>
        <template v-else>
          <p class="caption">Point {{ placing.picked.join(' · ') }} of {{ placing.grid.join(' × ') }}. Move it by:</p>
          <div class="av-place-row">
            <label>{{ placing.pair && placing.eachSide ? 'Out' : 'Left' }} <input id="av-place-point-x" v-model="pointMove.x" class="hs-field" type="number" step="1" aria-label="Move the point to the left, millimetres" /> mm</label>
            <label>Up <input id="av-place-point-y" v-model="pointMove.y" class="hs-field" type="number" step="1" aria-label="Move the point up, millimetres" /> mm</label>
            <label>Forward <input id="av-place-point-z" v-model="pointMove.z" class="hs-field" type="number" step="1" aria-label="Move the point forward, millimetres" /> mm</label>
            <Btn id="av-place-point-apply" size="xs" :disabled="off || ![pointMove.x, pointMove.y, pointMove.z].some((v) => +v)" title="Move the picked point (one undo step)" @click="applyPoint">Apply</Btn>
          </div>
        </template>
      </template>
      <template v-else>
        <p class="caption">Or by numbers:</p>
        <div class="av-place-row">
          <label>{{ placing.pair && placing.eachSide ? 'Apart' : 'Left' }} <input id="av-place-x" v-model="nudge.x" class="hs-field" type="number" step="0.1" aria-label="Move to the left (her left), centimetres" /> cm</label>
          <label>Up <input id="av-place-y" v-model="nudge.y" class="hs-field" type="number" step="0.1" aria-label="Move up, centimetres" /> cm</label>
          <label>Forward <input id="av-place-z" v-model="nudge.z" class="hs-field" type="number" step="0.1" aria-label="Move forward, centimetres" /> cm</label>
        </div>
        <div class="av-place-row">
          <label>Tilt <input id="av-place-tx" v-model="nudge.tx" class="hs-field" type="number" step="1" aria-label="Turn about the side to side axis, degrees" /> °</label>
          <label>Turn <input id="av-place-ty" v-model="nudge.ty" class="hs-field" type="number" step="1" aria-label="Turn about the up axis, degrees" /> °</label>
          <label>Lean <input id="av-place-tz" v-model="nudge.tz" class="hs-field" type="number" step="1" aria-label="Turn about the front to back axis, degrees" /> °</label>
          <label>Size <input id="av-place-size" v-model="nudge.size" class="hs-field" type="number" step="1" min="50" max="200" aria-label="Size, per cent" /> %</label>
        </div>
        <Btn id="av-place-apply" size="xs" :disabled="off || !nudgeEdited" title="Change the item by these numbers (one undo step)" @click="applyNudge">Apply</Btn>
      </template>
      <div class="av-fit-modes">
        <Btn id="av-place-export" size="xs" icon="download" title="Save this item as it is now, as a .vrmxw file" @click="act.exportItem(placing.id)">Export Item…</Btn>
        <Btn v-if="placing.placed" id="av-place-clear" size="xs" :disabled="off" title="Put the garment back as its values build it (one undo step)" @click="act.clearPlace(placing.id)">Clear Placement</Btn>
      </div>
      <p v-if="placing.placed != null" id="av-place-recipe" class="caption">{{ placing.placed ? `Placed: ${placing.placed} ${placing.placed === 1 ? 'change' : 'changes'}, kept with the garment's recipe, so it still fits every body.` : 'Made from a recipe: a change is kept with it, so it still fits every body.' }}</p>
      <p class="caption">Revision {{ placing.revision }}{{ placing.lift != null ? ` · raises the figure ${(placing.lift * 1000).toFixed(1)} mm` : '' }}. These change the item itself, wherever it is worn; undo takes each one back.</p>
    </template>
    <p v-if="left?.length" id="av-clothes-left" class="hs-note" role="status">{{ leftOffText(left) }}</p>
    <p v-if="lift" id="av-clothes-lift" class="caption">The shoes raise the figure {{ (lift * 1000).toFixed(0) }} mm.</p>
    <p v-if="worn.length" class="caption">Clothes made on Spec are fitted to this body as a save fits them{{ fitMs != null ? ` (${fitMs} ms)` : '' }}.</p>

    <h3>Outfit</h3>
    <div id="av-outfit-now" class="av-outfit-now">
      <template v-if="renaming">
        <input id="av-outfit-name" v-model="renameTo" class="hs-field grow" :aria-label="`A new name for ${outfit?.name}`" maxlength="80" @keydown.enter.prevent="doRename" @keydown.esc.prevent="renaming = false" />
        <Btn id="av-outfit-rename-ok" size="xs" :disabled="off || !renameTo.trim()" @click="doRename">Rename</Btn>
        <Btn id="av-outfit-rename-cancel" size="xs" @click="renaming = false">Cancel</Btn>
      </template>
      <template v-else>
        <span class="grow"><span class="name truncate">{{ outfit?.name || (worn.length ? 'Not saved yet' : 'None') }}</span><span v-if="outfit?.changed" class="sub">changed since it was saved</span></span>
        <Btn v-if="outfit?.id && outfit.changed" id="av-outfit-update" size="xs" :disabled="off || !worn.length" :title="`Make ${outfit.name} what is worn now (one undo step)`" @click="act.saveOutfit(outfit.name, outfit.id)">Update</Btn>
        <Btn v-if="outfit?.id" id="av-outfit-rename" size="xs" icon-only icon="pencil" :disabled="off" :title="`Rename ${outfit.name}`" :aria-label="`Rename ${outfit.name}`" @click="startRename" />
        <Btn v-if="outfit?.id" id="av-outfit-delete" size="xs" icon-only icon="trash-2" :disabled="off" :title="`Delete the outfit ${outfit.name}; the clothes stay (one undo step)`" :aria-label="`Delete the outfit ${outfit.name}`" @click="act.deleteOutfit(outfit.id)" />
      </template>
    </div>
    <div v-if="worn.length && !(outfit?.id && outfit.worn)" class="av-outfit-save">
      <input id="av-outfit-new" v-model="outfitName" class="hs-field grow" placeholder="A name for what is worn" aria-label="A name for a new outfit" maxlength="80" :disabled="off" @keydown.enter.prevent="saveNew" />
      <Btn id="av-outfit-save" :disabled="off || !outfitName.trim()" title="Keep what is worn besides the hair as an outfit of this character (one undo step)" @click="saveNew">Save Outfit</Btn>
    </div>
    <p class="caption">An outfit keeps garments of every kind together. Wearing one swaps all the clothes and leaves the hair.</p>
  </section>
</template>
