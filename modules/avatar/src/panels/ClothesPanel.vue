<!-- The Clothes panel: what the character wears besides its hair (clothes, shoes, hats, accessories), each with Take
     Off; the closet's saved outfits (what is worn kept under a name, put on again, renamed, deleted); the closet's
     spares to put on; the Item Designer's outfit; and an item opened from a file. Each change is one undo step through
     vrmx-core's closet. The stage shows what is worn as a save draws it: Spec-fitted garments fitted
     to the edited body, shoes lifting the figure. -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import Btn from '@/components/Btn.vue';
import ListRow from '@/components/ListRow.vue';
import { leftOffText } from '../character/wearing.js';

type Outfit = { id: string; name: string; items: string[]; names: string[]; missing: number; worn: boolean; changed: boolean };
type Piece = { id: string; name: string; type: string; slot: string; worn: boolean; thumbnail: string | null; source: string | null; model?: string | null };
const props = defineProps<{
  clothes: Piece[];
  /** the closet's saved outfits */
  outfits?: Outfit[];
  lock: string | null;
  picture: (path: string | null) => Uint8Array | null;
  busy?: string;
  /** what the last wear of several items left off (the store's `left`) */
  left?: { id: string; name: string; by: { id: string; name: string } | null }[];
  disabled?: boolean;
  /** inside the studio's shell, beside the Item Designer */
  designer?: boolean;
  /** how far worn shoes raise the figure, metres */
  lift?: number;
  /** how long the last fit of the clothes to this body took, ms (null: nothing to fit) */
  fitMs?: number | null;
  act: {
    fromDesigner: () => void;
    wearFile: (bytes: Uint8Array, name: string) => void;
    takeOff: (id: string) => void;
    putOn: (id: string) => void;
    saveOutfit: (name: string, over?: string | null) => void;
    applyOutfit: (id: string) => void;
    renameOutfit: (id: string, name: string) => void;
    deleteOutfit: (id: string) => void;
  };
}>();

const off = computed(() => props.disabled || !!props.lock);
const worn = computed(() => props.clothes.filter((c) => c.worn));
const spares = computed(() => props.clothes.filter((c) => !c.worn));
const TYPE_NAMES: Record<string, string> = { top: 'Top', coat: 'Coat', dress: 'Dress', skirt: 'Skirt', pants: 'Trousers', shorts: 'Shorts', legwear: 'Legwear', socks: 'Socks', shoes: 'Shoes', gloves: 'Gloves', hat: 'Hat', bodyAccessory: 'Accessory', tail: 'Tail', glasses: 'Glasses' };
const sub = (c: Piece) => [TYPE_NAMES[c.type] || c.type, c.source ? `from ${c.source}` : ''].filter(Boolean).join(' · ');

// thumbnails, as URLs made from the closet's pictures
const thumbs = ref<Record<string, string>>({});
// keyed on the model too: an item updated in place keeps its picture's path, with a new picture there
watch(() => props.clothes.map((c) => `${c.id}:${c.thumbnail}:${c.model}`).join(), () => {
  for (const u of Object.values(thumbs.value)) URL.revokeObjectURL(u);
  const next: Record<string, string> = {};
  for (const c of props.clothes) {
    const bytes = props.picture(c.thumbnail);
    if (bytes) next[c.id] = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
  }
  thumbs.value = next;
}, { immediate: true });
onBeforeUnmount(() => { for (const u of Object.values(thumbs.value)) URL.revokeObjectURL(u); });

// the saved outfits: a name for a new one; one row at a time being renamed
const outfitName = ref('');
const renaming = ref<string | null>(null);
const renameTo = ref('');
const outfitSub = (o: Outfit) => [o.names.length ? `${o.names.length} ${o.names.length === 1 ? 'item' : 'items'}` : 'Nothing in it', o.worn ? (o.changed ? 'worn, changed since' : 'worn now') : '', o.missing ? `${o.missing} no longer in the closet` : ''].filter(Boolean).join(' · ');
function saveNew() {
  const name = outfitName.value.trim();
  if (!name) return;
  props.act.saveOutfit(name);
  outfitName.value = '';
}
function startRename(o: Outfit) { renaming.value = o.id; renameTo.value = o.name; }
function doRename(o: Outfit) {
  const name = renameTo.value.trim();
  if (name && name !== o.name) props.act.renameOutfit(o.id, name);
  renaming.value = null;
}

const input = ref<HTMLInputElement | null>(null);
async function onFile(e: Event) {
  const el = e.target as HTMLInputElement;
  const f = el.files?.[0];
  el.value = '';
  if (f) props.act.wearFile(new Uint8Array(await f.arrayBuffer()), f.name);
}
</script>

<template>
  <section class="hs-section av-look av-clothes">
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <h3>Worn</h3>
    <div v-if="worn.length" class="av-hair-list" role="list" aria-label="Worn">
      <ListRow v-for="c in worn" :id="`av-clothes-worn-${c.id}`" :key="c.id" role="listitem" :thumb="thumbs[c.id] || undefined" :icon="thumbs[c.id] ? undefined : 'shirt'" :name="c.name" :sub="sub(c)">
        <template #end><Btn :id="`av-clothes-off-${c.id}`" size="xs" :disabled="off" :title="`Take ${c.name} off; it stays in the closet (one undo step)`" @click="act.takeOff(c.id)">Take off</Btn></template>
      </ListRow>
    </div>
    <p v-else class="caption">Nothing worn besides the hair.</p>
    <p v-if="left?.length" id="av-clothes-left" class="hs-note" role="status">{{ leftOffText(left) }}</p>
    <p v-if="lift" id="av-clothes-lift" class="caption">The shoes raise the figure {{ (lift * 1000).toFixed(0) }} mm.</p>
    <p v-if="worn.length" class="caption">Clothes made on Spec are fitted to this body as a save fits them{{ fitMs != null ? ` (${fitMs} ms)` : '' }}.</p>

    <h3>Saved Outfits</h3>
    <div v-if="outfits?.length" class="av-hair-list" role="list" aria-label="Saved outfits">
      <ListRow v-for="o in outfits" :id="`av-outfit-${o.id}`" :key="o.id" role="listitem" icon="shirt" :on="o.worn && !o.changed" :name="o.name" :sub="outfitSub(o)" :title="o.names.join(', ')">
        <template v-if="renaming === o.id" #default>
          <input :id="`av-outfit-name-${o.id}`" v-model="renameTo" class="hs-field grow" :aria-label="`A new name for ${o.name}`" maxlength="80" @keydown.enter.prevent="doRename(o)" @keydown.esc.prevent="renaming = null" />
        </template>
        <template #end>
          <template v-if="renaming === o.id">
            <Btn :id="`av-outfit-rename-ok-${o.id}`" size="xs" :disabled="off || !renameTo.trim()" @click="doRename(o)">Rename</Btn>
            <Btn :id="`av-outfit-rename-cancel-${o.id}`" size="xs" @click="renaming = null">Cancel</Btn>
          </template>
          <template v-else>
            <Btn :id="`av-outfit-wear-${o.id}`" size="xs" :disabled="off || (o.worn && !o.changed)" :title="`Wear ${o.name}: the clothes worn are replaced by its items; the hair stays (one undo step)`" @click="act.applyOutfit(o.id)">Wear</Btn>
            <Btn v-if="o.worn && o.changed" :id="`av-outfit-update-${o.id}`" size="xs" :disabled="off || !worn.length" :title="`Make ${o.name} what is worn now (one undo step)`" @click="act.saveOutfit(o.name, o.id)">Update</Btn>
            <Btn :id="`av-outfit-rename-${o.id}`" size="xs" icon-only icon="pencil" :disabled="off" :title="`Rename ${o.name}`" :aria-label="`Rename ${o.name}`" @click="startRename(o)" />
            <Btn :id="`av-outfit-delete-${o.id}`" size="xs" icon-only icon="trash-2" :disabled="off" :title="`Delete ${o.name}; what is worn and the closet's items stay (one undo step)`" :aria-label="`Delete ${o.name}`" @click="act.deleteOutfit(o.id)" />
          </template>
        </template>
      </ListRow>
    </div>
    <div class="av-outfit-save">
      <input id="av-outfit-new" v-model="outfitName" class="hs-field grow" placeholder="A name for what is worn" aria-label="A name for a new outfit" maxlength="80" :disabled="off || !worn.length" @keydown.enter.prevent="saveNew" />
      <Btn id="av-outfit-save" :disabled="off || !worn.length || !outfitName.trim()" title="Keep what is worn besides the hair as an outfit in this character's closet (one undo step)" @click="saveNew">Save Outfit</Btn>
    </div>
    <p class="caption">An outfit is the clothes worn now, kept under a name in this character's closet. The hair is not part of it.</p>

    <template v-if="designer">
      <h3>From the Item Designer</h3>
      <Btn id="av-clothes-designer" icon="shirt" block :disabled="off" title="Wear the outfit open in the Item Designer, each garment as the item Export would make" @click="act.fromDesigner()">Wear the Item Designer's Outfit</Btn>
      <p class="caption">Each garment of the outfit open in the Item Designer, made into an item as Export would. Wearing it again after a change updates the same items.</p>
    </template>

    <template v-if="spares.length">
      <h3>In this character's closet</h3>
      <div class="av-hair-list" role="group" aria-label="The closet's spares">
        <ListRow v-for="c in spares" :id="`av-clothes-closet-${c.id}`" :key="c.id" as="button" :thumb="thumbs[c.id] || undefined" :icon="thumbs[c.id] ? undefined : 'shirt'" :name="c.name" :sub="sub(c)"
          :class="{ disabled: off }" :title="`Wear ${c.name}; what shares its place comes off`" @click="!off && act.putOn(c.id)" />
      </div>
    </template>

    <h3>From a file</h3>
    <Btn id="av-clothes-file" icon="folder-open" block :disabled="off" @click="input?.click()">Open an Item…</Btn>
    <input ref="input" type="file" accept=".vrmxw" hidden @change="onFile" />
    <p class="caption">A worn item (.vrmxw), such as one exported from the Item Designer.</p>
    <p v-if="busy" class="caption">{{ busy }}</p>
  </section>
</template>
