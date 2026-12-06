<!-- The Hair panel (docs/avatar/DESIGN.md §4, §6; phase 1 plan §5): the hair the character wears, the closet's other hair
     pieces, and a hair item opened from a file, each worn through vrmx-core's closet as one undo step. The hair follows
     the head's size and shape by itself (vrmx-core's head fit). -->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import Btn from '@/components/Btn.vue';
import ListRow from '@/components/ListRow.vue';

type Hair = { id: string; name: string; thumbnail: string | null; designer: boolean; source: string | null; adjust: any };
const props = defineProps<{
  hair: Hair | null;
  hairs: { id: string; name: string; worn: boolean }[];
  lock: string | null;
  picture: (path: string | null) => Uint8Array | null;
  busy?: string;
  disabled?: boolean;
  act: {
    wearFile: (bytes: Uint8Array, name: string) => void;
    wearCloset: (id: string) => void;
    takeOff: () => void;
  };
}>();

// the worn hair's thumbnail, as a URL made from the closet's picture
const thumb = ref('');
watch(() => props.hair?.thumbnail, (path) => {
  if (thumb.value) URL.revokeObjectURL(thumb.value);
  const bytes = props.picture(path || null);
  thumb.value = bytes ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' })) : '';
}, { immediate: true });
onBeforeUnmount(() => { if (thumb.value) URL.revokeObjectURL(thumb.value); });

const off = computed(() => props.disabled || !!props.lock);
const spares = computed(() => props.hairs.filter((h) => !h.worn));
const input = ref<HTMLInputElement | null>(null);
async function onFile(e: Event) {
  const el = e.target as HTMLInputElement;
  const f = el.files?.[0];
  el.value = '';
  if (f) props.act.wearFile(new Uint8Array(await f.arrayBuffer()), f.name);
}
</script>

<template>
  <section class="hs-section av-look av-hair">
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <h3>Worn</h3>
    <ListRow v-if="hair" id="av-hair-worn" class="av-hair-worn" :thumb="thumb || undefined" :icon="thumb ? undefined : 'waves'" :name="hair.name"
      :sub="`${hair.designer ? 'Made in the hair designer' : 'A hair item'}${hair.source ? ` · from ${hair.source}` : ''}`">
      <template #end><Btn id="av-hair-off" size="xs" :disabled="off" title="Take the hair off (one undo step)" @click="act.takeOff()">Take off</Btn></template>
    </ListRow>
    <p v-else class="caption">No hair. Choose a hair below.</p>
    <p v-if="hair" class="caption">The hair follows the head's size and shape by itself.</p>

    <template v-if="spares.length">
      <h3>In this character's closet</h3>
      <div class="av-hair-list" role="group" aria-label="The closet's other hair pieces">
        <ListRow v-for="h in spares" :id="`av-hair-closet-${h.id}`" :key="h.id" as="button" icon="waves" :name="h.name" :class="{ disabled: off }" :title="`Wear ${h.name}`" @click="!off && act.wearCloset(h.id)" />
      </div>
    </template>

    <h3>From a file</h3>
    <Btn id="av-hair-file" icon="folder-open" block :disabled="off" @click="input?.click()">Open a Hair Item…</Btn>
    <input ref="input" type="file" accept=".vrmxw" hidden @change="onFile" />
    <p class="caption">A hair item (.vrmxw), such as one exported from the hair designer.</p>
    <p v-if="busy" class="caption">{{ busy }}</p>
  </section>
</template>
