<!-- The wardrobe beside the stage (wardrobe/clothes.js): the outfits and the places on the left; the clothes of one on cards,
     the person's own above the ready-made ones; and a search over all of them. A click on a card puts it on; one that is
     worn is lit, and a click chooses it in the dock. Below the places: the modules that make something new, and an item
     from a file. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Btn from '@/components/Btn.vue';
import Icon from '@/components/Icon.vue';
import { PLACES, find } from '../wardrobe/catalog.js';
import { findOwn } from '../wardrobe/yours.js';

type Cut = { key: string; name: string; picture: string | null };
type Card = { id: string; name: string; place: string; cuts: Cut[]; chosen: string; word?: string };
/** One of the person's own garments, and an outfit (wardrobe/yours.js). */
type Own = { key: string; name: string; place: string; word: string; sub: string; item: string | null; worn: boolean; removable: boolean };
type Outfit = { key: string; id: string | null; name: string; sub: string; names: string[]; worn: boolean; changed: boolean };
const props = defineProps<{
  cards: Card[] | null;
  /** what is worn of it: by card, the item and its cut (null when that can't be told) */
  worn: Record<string, { item: string; cut: string | null }>;
  own: Own[];
  outfits: { own: Outfit[]; ready: Outfit[] };
  /** projects of the Library that couldn't be read */
  failed?: string[];
  /** the picture's address of one of the person's own garments, or of an outfit */
  pictureOf: (x: Own | Outfit) => string | null;
  /** the item chosen in the dock */
  chosen: string | null;
  makers: { id: string; title: string; icon: string; make: string; about: string }[];
  /** the card being made */
  making: string | null;
  busy?: string;
  disabled?: boolean;
  act: { wear: (key: string) => void; wearOwn: (key: string) => void; wearOutfit: (key: string) => void; removeOwn: (item: string) => void; deleteOutfit: (id: string) => void; seen: (list: (Own | Outfit)[]) => void; choose: (item: string) => void; make: (module: string) => void; wearFile: (bytes: Uint8Array, name: string) => void };
}>();

const place = ref('tops');
const text = ref('');
const looking = computed(() => !!text.value.trim());
const outfitsOpen = computed(() => !looking.value && place.value === 'outfits');
const count = (id: string) => (props.cards || []).filter((c) => c.place === id).length + props.own.filter((g) => g.place === id).length;
const outfitCount = computed(() => props.outfits.own.length + props.outfits.ready.length);
const shown = computed<Card[]>(() => (props.cards ? find(props.cards, looking.value ? { text: text.value } : { place: place.value }) : []) as Card[]);
const owned = computed<Own[]>(() => (looking.value ? findOwn(props.own, text.value) : props.own.filter((g) => g.place === place.value)) as Own[]);
const outfitsShown = computed(() => ({ own: (looking.value ? findOwn(props.outfits.own, text.value) : outfitsOpen.value ? props.outfits.own : []) as Outfit[], ready: (looking.value ? findOwn(props.outfits.ready, text.value) : outfitsOpen.value ? props.outfits.ready : []) as Outfit[] }));
const nothing = computed(() => !shown.value.length && !owned.value.length && !outfitsShown.value.own.length && !outfitsShown.value.ready.length);
// the pictures of the person's own are made when somebody sees their cards
watch(() => [...owned.value, ...outfitsShown.value.own], (list) => props.act.seen(list), { immediate: true });
const cardPicture = (c: Card) => (c.cuts.find((k) => k.key === props.worn[c.id]?.cut) || c.cuts.find((k) => k.key === c.chosen) || c.cuts[0]).picture;
const sub = (c: Card) => [c.word || '', c.cuts.length > 1 ? `${c.cuts.length} cuts` : '', props.worn[c.id] ? 'worn' : ''].filter(Boolean).join(' · ');
function pick(c: Card) {
  const on = props.worn[c.id];
  if (on) props.act.choose(on.item); else props.act.wear(c.chosen);
}
const ownSub = (g: Own) => [g.word, g.sub, g.worn ? 'worn' : ''].filter(Boolean).join(' · ');
const outfitSub = (o: Outfit) => [o.sub, o.worn ? 'worn' : o.changed ? 'worn, changed' : ''].filter(Boolean).join(' · ');
const cardId = (key: string) => key.replace(/[^a-z0-9-]+/gi, '-');
const outfitGroups = computed(() => [{ name: 'Your outfits', list: outfitsShown.value.own }, { name: 'Ready-made outfits', list: outfitsShown.value.ready }].filter((g) => g.list.length));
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
      <button id="av-shelf-outfits" type="button" class="av-places-outfits" :class="{ on: outfitsOpen }" :aria-pressed="outfitsOpen" title="Clothes worn together, put on with one click" @click="show('outfits')"><span class="truncate">Outfits</span><span class="count">{{ outfitCount || '' }}</span></button>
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
        <input id="av-clothes-search" v-model="text" class="hs-field" type="search" placeholder="Search clothes and outfits" aria-label="Search clothes and outfits" @keydown.esc.prevent="text = ''" />
      </div>
      <p v-if="!cards" class="caption av-shelf-first">Opening the wardrobe…</p>
      <p v-else-if="nothing" id="av-clothes-none" class="caption av-shelf-first">{{ looking ? 'No clothes by that name.' : 'No ready-made clothes of this kind.' }} <template v-if="makers.length">Something new can be made with the buttons on the left.</template></p>
      <template v-if="cards && owned.length">
        <h3>Yours</h3>
        <div id="av-cards-own" class="av-cards" role="group" aria-label="Your own clothes">
          <div v-for="g in owned" :key="g.key" class="av-card-box">
            <button :id="`av-own-${cardId(g.key)}`" type="button" :class="['av-card', { on: g.worn, chosen: g.worn && g.item === chosen, making: making === g.key }]"
              :aria-pressed="g.worn" :disabled="disabled" :title="g.worn ? `${g.name}, worn: choose it on the right` : `Put on: ${g.name}`" @click="act.wearOwn(g.key)">
              <span class="pic"><img v-if="pictureOf(g)" :src="pictureOf(g) || undefined" alt="" draggable="false" /><Icon v-else name="shirt" /></span>
              <span class="name">{{ g.name }}</span>
              <span class="sub">{{ ownSub(g) }}</span>
            </button>
            <button v-if="g.removable" type="button" class="av-card-x" :disabled="disabled" :aria-label="`Remove ${g.name} from her closet`" :title="`Remove ${g.name} from her closet (one undo step)`" @click="act.removeOwn(g.item!)"><Icon name="x" /></button>
          </div>
        </div>
      </template>
      <h3 v-if="cards && shown.length">Ready-made</h3>
      <div v-if="cards && shown.length" class="av-cards" role="group" :aria-label="looking ? 'Ready-made clothes found' : PLACES.find((p) => p.id === place)?.name">
        <button v-for="c in shown" :id="`av-card-${c.id}`" :key="c.id" type="button" :class="['av-card', { on: worn[c.id], chosen: worn[c.id] && worn[c.id].item === chosen, making: making === c.id }]"
          :aria-pressed="!!worn[c.id]" :disabled="disabled" :title="worn[c.id] ? `${c.name}, worn: choose it on the right` : `Put on: ${c.name}`" @click="pick(c)">
          <span class="pic"><img v-if="cardPicture(c)" :src="cardPicture(c) || undefined" alt="" draggable="false" /><Icon v-else name="shirt" /></span>
          <span class="name">{{ c.name }}</span>
          <span class="sub">{{ sub(c) }}</span>
        </button>
      </div>
      <template v-if="cards">
        <template v-for="group in outfitGroups" :key="group.name">
          <h3>{{ looking ? group.name : group.name === 'Your outfits' ? 'Yours' : 'Ready-made' }}</h3>
          <div class="av-cards tall" role="group" :aria-label="group.name">
            <div v-for="o in group.list" :key="o.key" class="av-card-box">
              <button :id="`av-outfit-${cardId(o.key)}`" type="button" :class="['av-card', { on: o.worn, making: making === o.key }]" :aria-pressed="o.worn" :disabled="disabled || o.worn"
                :title="o.worn ? `${o.name}, worn: ${o.names.join(', ')}` : `Wear ${o.names.join(', ')} in place of all her clothes; the hair stays (one undo step)`" @click="act.wearOutfit(o.key)">
                <span class="pic"><img v-if="pictureOf(o)" :src="pictureOf(o) || undefined" alt="" draggable="false" /><Icon v-else name="user-round" /></span>
                <span class="name">{{ o.name }}</span>
                <span class="sub">{{ outfitSub(o) }}</span>
              </button>
              <button v-if="o.id" type="button" class="av-card-x" :disabled="disabled" :aria-label="`Delete the outfit ${o.name}`" :title="`Delete the outfit ${o.name}; its clothes stay in her closet (one undo step)`" @click="act.deleteOutfit(o.id)"><Icon name="x" /></button>
            </div>
          </div>
        </template>
        <p v-if="outfitsOpen && !outfits.own.length" class="caption">What she wears can be saved as an outfit on the right. It then stands here, above the ready-made ones.</p>
        <p v-if="failed?.length && (outfitsOpen || owned.length)" id="av-clothes-failed" class="caption">Couldn’t be read from the Library: {{ failed.join(', ') }}.</p>
      </template>
      <p v-if="busy" id="av-clothes-busy" class="av-making" role="status">{{ busy }}</p>
    </div>
  </section>
</template>
