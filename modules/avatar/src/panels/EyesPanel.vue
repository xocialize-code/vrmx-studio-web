<!-- The Eyes panel (docs/avatar/DESIGN.md §4; phase 1 plan §4): a preset for each eye, a bundled one or a design of the
     person's own that a host keeps (each eye its own, the default), or one for both, then each eye's iris colour and the strength of its shading and highlight, and the iris
     size. Every change goes through the module's commands, shown on the stage at once and put on the undo list. Each eye
     is named by the character's side and by where it shows. -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import ColourRow from '@/components/ColourRow.vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import Toggle from '@/components/Toggle.vue';
import { SIDE_NAMES } from '../eyes/eyes.js';
import { valueOf, isChanged, sliderValue, toHex, fromHex, IRIS_SIZE } from '../character/look.js';

type Side = { preset: string; name: string; colour: number[] | null; overlay: number | null; highlight: number | null; has: { overlay: boolean; highlight: boolean }; covered?: boolean };
const props = defineProps<{
  eyes: { kind: string; left: Side | null; right: Side | null; states: string[] };
  lock: string | null;
  presets: { id: string; name: string }[];
  thumb: (id: string) => string;
  /** opens a design of the person's own where it is painted, when there is a host that can */
  editDesign?: ((id: string) => void) | null;
  edits: any;
  busy?: string;
  disabled?: boolean;
  /** an expression state the panel edits (VRMX-A §6.4, D43): its name, whether it has eyes of its own yet, and their file */
  context?: { name: string; own: boolean; file: string | null } | null;
  act: {
    preset: (side: string, id: string | null) => void;
    settings: (side: string, changes: Record<string, any>) => void;
    edit: (path: string, value: any) => void;
    reset?: () => void;
  };
}>();

const same = ref(false); // off by default: each eye its own (decision 5)
const differ = computed(() => JSON.stringify(props.eyes.left) !== JSON.stringify(props.eyes.right));
// the right eye first: it shows on the person's left
const sections = computed(() => (same.value
  ? [{ side: 'both', name: 'Both eyes', seen: '', at: props.eyes.left ?? props.eyes.right }]
  : (['right', 'left'] as const).map((s) => ({ side: s, name: SIDE_NAMES[s].name, seen: SIDE_NAMES[s].seen, at: props.eyes[s] }))));
const others = computed(() => props.eyes.states.filter((n) => n !== 'default'));
const off = computed(() => props.disabled || !!props.lock);
const isListed = (id: string) => props.presets.some((p) => p.id === id), isDesign = (id: string) => id.startsWith('design:');
const pct = (v: number | null) => `${Math.round((v ?? 1) * 100)} %`;
function colour(side: string, hex: string) { const rgb = fromHex(hex); if (rgb) props.act.settings(side, { colour: rgb }); }
const s = IRIS_SIZE;
</script>

<template>
  <section class="hs-section av-look av-eyes">
    <div v-if="context" class="av-eyes-context" role="status">
      <p><strong>Editing {{ context.name }}'s eyes.</strong> {{ context.own ? `Saved into the state's folder (${context.file?.split('/').pop()}).` : 'It shows the character\'s eyes now: a change here gives it eyes of its own, saved into its folder.' }}</p>
      <button v-if="context.own" id="av-eyes-context-reset" type="button" class="av-reset" :disabled="off" @click="act.reset?.()"><Icon name="rotate-ccw" />As the character</button>
    </div>
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <p v-else-if="eyes.kind === 'own'" class="caption">This character's eyes are its own, from the file. A preset replaces its default eyes{{ others.length ? '; its other eye states stay' : '' }}.</p>
    <label class="av-switch-row"><span>Same preset for both eyes</span><Toggle id="av-eyes-same" v-model="same" label="Same preset for both eyes" /></label>
    <p v-if="same && differ && eyes.kind === 'presets'" class="caption">The eyes differ now: the next change applies to both.</p>

    <div v-for="sec in sections" :key="sec.side" class="av-eye" :data-side="sec.side">
      <h3>{{ sec.name }}<span v-if="sec.seen" class="av-seen">{{ sec.seen }}</span></h3>
      <div class="av-tiles av-eye-tiles" role="group" :aria-label="`${sec.name}: preset`">
        <button :id="`av-eye-${sec.side}-spec`" type="button" :class="['av-tile', { on: !sec.at && eyes.kind === 'spec' }]" :aria-pressed="!sec.at && eyes.kind === 'spec'" :disabled="off" title="Spec's own eye" @click="act.preset(sec.side, null)">
          <span class="av-eye-spec" aria-hidden="true"></span><span>Spec</span>
        </button>
        <button v-for="p in presets" :id="`av-eye-${sec.side}-${p.id}`" :key="p.id" type="button" :class="['av-tile', { on: sec.at?.preset === p.id }]" :aria-pressed="sec.at?.preset === p.id" :disabled="off" :title="p.name" @click="act.preset(sec.side, p.id)">
          <img v-if="thumb(p.id)" :src="thumb(p.id)" alt="" /><Icon v-else name="eye" /><span>{{ p.name }}</span>
        </button>
        <button v-if="sec.at && !isListed(sec.at.preset)" :id="`av-eye-${sec.side}-kept`" type="button" class="av-tile on" aria-pressed="true" aria-disabled="true" :title="`${sec.at.name}, as it is kept in this character`">
          <img v-if="thumb(sec.at.preset)" :src="thumb(sec.at.preset)" alt="" /><Icon v-else name="eye" /><span>{{ sec.at.name }}</span>
        </button>
      </div>
      <template v-if="sec.at">
        <ColourRow v-if="sec.at.colour" :id="`av-eye-${sec.side}-colour`" name="Iris colour" :value="toHex(sec.at.colour)" :changed="false" @update:value="colour(sec.side, $event)" @reset="act.preset(sec.side, sec.at.preset)" />
        <Slider v-if="sec.at.has.overlay" :id="`av-eye-${sec.side}-overlay`" name="Shading" :value="sec.at.overlay ?? 1" :min="0" :max="1" :reset-to="1" :changed="(sec.at.overlay ?? 1) < 1" :display="pct(sec.at.overlay)" @update:value="(v: number) => act.settings(sec.side, { overlay: v })" />
        <Slider v-if="sec.at.has.highlight" :id="`av-eye-${sec.side}-highlight`" name="Highlight" :value="sec.at.highlight ?? 1" :min="0" :max="1" :reset-to="1" :changed="(sec.at.highlight ?? 1) < 1" :display="pct(sec.at.highlight)" @update:value="(v: number) => act.settings(sec.side, { highlight: v })" />
        <p v-if="sec.at.covered && (sec.at.overlay ?? 1) >= 1" class="caption">{{ sec.at.name }}'s iris is painted in its own colours. Lower Shading, and Iris colour shows through.</p>
        <button v-if="editDesign && isDesign(sec.at.preset) && isListed(sec.at.preset)" :id="`av-eye-${sec.side}-edit`" type="button" class="hs-btn" @click="editDesign(sec.at.preset)"><Icon name="brush" />Edit in Eye Designer</button>
        <p v-if="!sec.at.has.highlight" class="caption">{{ sec.at.name }} has no highlight of its own: the eye shows Spec's.</p>
      </template>
    </div>

    <template v-if="!context">
    <h3>Size</h3>
    <Slider :id="`av-${s.path.replace(/\./g, '-')}`" :name="s.label" :value="valueOf(edits, s.path, s.def)" :min="s.min" :max="s.max" :centred="s.centred" :reset-to="s.def"
      :changed="isChanged(edits, s)" :display="valueOf(edits, s.path, s.def).toFixed(2)" @update:value="(v: number) => act.edit(s.path, sliderValue(s, v))" />
    </template>
    <p v-else class="caption">The iris size is the character's, in every state.</p>
    <p v-if="busy" class="caption">{{ busy }}</p>
    <p class="caption av-later">{{ editDesign ? 'Eyes you paint and save in the Eye Designer are here as well.' : 'Painting eyes is in the Mac app\'s Eye Designer. More presets come as they are made.' }}</p>
  </section>
</template>
