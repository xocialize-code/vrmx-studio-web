<script setup lang="ts">
// Bone controls per lock (PRD H2-26, core/bones.js): how the selected locks' spring chains swing (Free, Stiff, Fixed)
// and how much of each, from the root, the head holds. For one curve (its whole lock) or many selected together. A
// choice is one undo step; the hold slider is live and its release one step. Try On shows the hair as it was when it
// started, so it says to start it again.
import { computed } from 'vue';
import Fold from './Fold.vue';
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import Toggle from '@/components/Toggle.vue';
import { SWINGS, HOLD_LIMITS, bonesSummary, boneWhy } from '../core/bones.js';

const props = defineProps<{ editor: any; ids: string[]; prefix: string; tryingOn?: boolean }>();
const s = computed(() => { void props.editor.ui.revision; return bonesSummary(props.editor.document, props.ids); });
const why = computed(() => {
  void props.editor.ui.revision;
  if (props.ids.length === 1) return boneWhy(props.editor.document, props.ids[0]);
  return s.value.count ? '' : 'None of them is a lock yet: wall curves together, or give a curve a profile';
});
const pct = (v: number) => `${Math.round(v * 100)} %`;
const holdMixed = computed(() => s.value.hold.set > 0 && (s.value.hold.set < s.value.count || s.value.hold.max - s.value.hold.min > 0.005));
const label = (v: string) => SWINGS.find((w) => w.value === v)?.label || v;
function setSwing(v?: string) { if (v) props.editor.setLockBones(props.ids, { swing: v }, `Swing: ${label(v)}`); }
function setOwn(on: boolean) {
  props.editor.setLockBones(props.ids, { hold: on ? (s.value.hold.set ? s.value.hold.max : 0.3) : null }, on ? 'Own root hold' : 'Root hold as usual');
}
</script>
<template>
  <Fold :k="`${prefix}-bones`" title="Bones">
    <p v-if="why" :id="`${prefix}-bones-why`" class="caption">{{ why }}</p>
    <template v-else>
      <div v-if="s.count > 1" class="caption">{{ s.count }} locks</div>
      <Segmented :id="`${prefix}-swing`" :model-value="s.swing" :options="[...SWINGS]" block label="Swing" @update:model-value="setSwing" />
      <div class="hs-setting" style="margin-top: 8px" title="How much of each lock, from the root, moves with the head only. Off: half the lock, at most 20 cm"><span>Own root hold{{ holdMixed ? ' (mixed)' : '' }}</span><Toggle :id="`${prefix}-hold-own`" :model-value="s.hold.set === s.count" label="Own root hold" :disabled="s.swing === 'fixed'" @update:model-value="setOwn" /></div>
      <Slider v-if="s.hold.set && s.swing !== 'fixed'" :id="`${prefix}-hold`" class="mt-2" name="Held at the root" :value="s.hold.max" :min="HOLD_LIMITS[0]" :max="HOLD_LIMITS[1]" :step="0.01" :reset-to="0.3" :display="pct(s.hold.max)"
        title="The share of each lock, from the root, that moves with the head only; the rest swings. 0: the whole lock swings"
        @update:value="(v: number) => editor.setLockBones(ids, { hold: v })" @release="editor.commitProps('Root hold')" />
      <p v-if="s.swing === 'stiff'" class="caption" style="margin-top: 6px">A stiffer spring (three times the hairstyle's, at least 2). VRM spring bones carry no angle limits the game reads, so this stands in for them.</p>
      <p v-else-if="s.swing === 'fixed'" class="caption" style="margin-top: 6px">No spring chain: moves with the head (a branch, with the joint it leaves from).</p>
      <p v-if="tryingOn" class="caption" style="margin-top: 6px">Try On shows the hair as it started: start it again to see a change.</p>
    </template>
  </Fold>
</template>
