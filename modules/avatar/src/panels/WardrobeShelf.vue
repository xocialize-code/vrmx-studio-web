<!-- The wardrobe beside the stage (wardrobe/catalog.js): the places on the left, the ready-made clothes of one on cards,
     and a search over all of them. A click on a card puts it on; one that is worn is lit, and a click chooses it in the
     dock. Below the places: the modules that make something new, and an item from a file. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import Btn from '@/components/Btn.vue';
import Icon from '@/components/Icon.vue';
import { PLACES, find } from '../wardrobe/catalog.js';

type Cut = { key: string; name: string; picture: string | null };
type Card = { id: string; name: string; place: string; cuts: Cut[]; chosen: string };
const props = defineProps<{
  cards: Card[] | null;
  /** what is worn of it: by card, the item and its cut (null when that can't be told) */
  worn: Record<string, { item: string; cut: string | null }>;
  /** the item chosen in the dock */
  chosen: string | null;
  makers: { id: string; title: string; icon: string; make: string; about: string }[];
  /** the card being made */
  making: string | null;
  busy?: string;
  disabled?: boolean;
  act: { wear: (key: string) => void; choose: (item: string) => void; make: (module: string) => void; wearFile: (bytes: Uint8Array, name: string) => void };
}>();

const place = ref('tops');
const text = ref('');
const looking = computed(() => !!text.value.trim());
const count = (id: string) => (props.cards || []).filter((c) => c.place === id).length;
const shown = computed<Card[]>(() => (props.cards ? find(props.cards, looking.value ? { text: text.value } : { place: place.value }) : []) as Card[]);
const pictureOf = (c: Card) => (c.cuts.find((k) => k.key === props.worn[c.id]?.cut) || c.cuts.find((k) => k.key === c.chosen) || c.cuts[0]).picture;
const sub = (c: Card) => [c.cuts.length > 1 ? `${c.cuts.length} cuts` : '', props.worn[c.id] ? 'worn' : ''].filter(Boolean).join(' · ');
function pick(c: Card) {
  const on = props.worn[c.id];
  if (on) props.act.choose(on.item); else props.act.wear(c.chosen);
}
function show(id: string) { place.value = id; text.value = ''; }
defineExpose({ show });

const input = ref<HTMLInputElement | null>(null);
async function onFile(e: Event) {
  const el = e.target as HTMLInputElement;
  const f = el.files?.[0];
  el.value = '';
  if (f) props.act.wearFile(new Uint8Array(await f.arrayBuffer()), f.name);
}
</script>

<template>
  <section class="av-shelf" aria-label="Wardrobe">
    <nav class="av-places" aria-label="Kinds of clothes">
      <button v-for="p in PLACES" :id="`av-shelf-${p.id}`" :key="p.id" type="button" :class="{ on: !looking && place === p.id }" :aria-pressed="!looking && place === p.id" @click="show(p.id)"><span class="truncate">{{ p.name }}</span><span class="count">{{ count(p.id) || '' }}</span></button>
      <div class="av-places-new">
        <template v-if="makers.length">
          <h3>New</h3>
          <button v-for="m in makers" :id="`av-clothes-make-${m.id}`" :key="m.id" type="button" :title="`${m.title}: ${m.about}`" @click="act.make(m.id)"><Icon :name="m.icon" /><span>{{ m.make }}…</span></button>
        </template>
        <button id="av-clothes-file" type="button" :disabled="disabled" title="Wear an item from a file (.vrmxw), such as one exported here" @click="input?.click()"><Icon name="folder-open" /><span>Open a File…</span></button>
        <input ref="input" type="file" accept=".vrmxw" aria-label="An item to wear" hidden @change="onFile" />
      </div>
    </nav>
    <div class="av-cards-side">
      <div class="av-search">
        <Icon name="search" />
        <input id="av-clothes-search" v-model="text" class="hs-field" type="search" placeholder="Search all clothes" aria-label="Search all clothes" @keydown.esc.prevent="text = ''" />
      </div>
      <h3>{{ looking ? 'Found' : 'Ready-made' }}</h3>
      <p v-if="!cards" class="caption">Opening the wardrobe…</p>
      <p v-else-if="!shown.length" id="av-clothes-none" class="caption">No ready-made clothes by that name. <template v-if="makers.length">Something new can be made with the buttons on the left.</template></p>
      <div v-else class="av-cards" role="group" :aria-label="looking ? 'Clothes found' : PLACES.find((p) => p.id === place)?.name">
        <button v-for="c in shown" :id="`av-card-${c.id}`" :key="c.id" type="button" :class="['av-card', { on: worn[c.id], chosen: worn[c.id] && worn[c.id].item === chosen, making: making === c.id }]"
          :aria-pressed="!!worn[c.id]" :disabled="disabled" :title="worn[c.id] ? `${c.name}, worn: choose it on the right` : `Put on: ${c.name}`" @click="pick(c)">
          <span class="pic"><img v-if="pictureOf(c)" :src="pictureOf(c) || undefined" alt="" draggable="false" /><Icon v-else name="shirt" /></span>
          <span class="name">{{ c.name }}</span>
          <span class="sub">{{ sub(c) }}</span>
        </button>
      </div>
      <p v-if="busy" id="av-clothes-busy" class="av-making" role="status">{{ busy }}</p>
    </div>
  </section>
</template>
