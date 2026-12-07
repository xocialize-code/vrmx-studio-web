<!-- The States panel (expression states plan step 3; VRMX-A 0.40 §6.4): pick one of the seven states and see it on the
     stage at an intensity; set its face (VRM's presets and the face's shapes, with weights), its eyes (an eye state by
     name or kind), its mouth (a mouth state the character has), its blush, its voice and its slot, for the state itself
     or for its low or high band. What is not set is the state's fallback (§6.4's table); a band's unset keys are the
     state's own. Every change goes through `act` (the handle's commands), one undo step each. -->
<script setup lang="ts">
import { computed } from 'vue';
import Icon from '@/components/Icon.vue';
import Slider from '@/components/Slider.vue';
import Segmented from '@/components/Segmented.vue';
import { STATES, STATE_NAMES as NAMES, STATE_TABLE, BANDS, bandOf, VOICE_LABELS, VOICE_STYLES, EYE_STATE_KINDS, ANIMATION_SLOTS } from '../states/show.js';

type Act = {
  pick: (name: string) => void;
  intensity: (k: number) => void;
  band: (b: string) => void;
  edit: (name: string, changes: Record<string, any>, opts?: { band?: string | null }) => void;
  reset: (name: string) => void;
  editEyes: (name: string) => void;
  editMouth: (name: string) => void;
};
const props = defineProps<{
  states: Record<string, any>;
  pick: string;
  intensity: number;
  band: string; // 'state' | 'low' | 'high': what the controls edit
  expressions: string[]; // the VRM expressions the model has (its presets offer the face's expressions)
  morphs: { key: string; group: string; label: string }[];
  eyeStates: { name: string; kind: string | null }[];
  mouthStates: { name: string; shapes: boolean }[];
  shown: null | { mouth?: any; missing?: string[] };
  lock: string | null;
  disabled?: boolean;
  act: Act;
}>();

const STATE_NAMES: Record<string, string> = NAMES;
const off = computed(() => props.disabled || !!props.lock);
const own = computed(() => props.states[props.pick] || {});
const inBand = computed(() => props.band === 'low' || props.band === 'high');
const scopeDoc = computed(() => (inBand.value ? own.value.bands?.[props.band] || {} : own.value));
const table = computed(() => (STATE_TABLE as any)[props.pick]);
const scope = () => (inBand.value ? props.band : null);
const has = (k: string) => k in scopeDoc.value;
// what a key is in this scope when it isn't set here: the table's for the state itself, the state's own for a band
function inherited(k: string) {
  if (inBand.value && k in own.value) return own.value[k];
  if (k === 'eyes') return table.value.eyes ? { kind: table.value.eyes } : null;
  if (k === 'mouth' || k === 'blush') return null;
  return table.value[k] ?? null;
}
const value = (k: string) => (has(k) ? scopeDoc.value[k] : inherited(k));
const edit = (changes: Record<string, any>) => props.act.edit(props.pick, changes, { band: scope() });

const pct = (v: number) => `${Math.round(v * 100)} %`;
const bandName = computed(() => ({ low: `the low band (below ${pct(BANDS.low)})`, high: `the high band (above ${pct(BANDS.high)})` } as any)[bandOf(props.intensity) || ''] || `the state itself (${pct(BANDS.low)} to ${pct(BANDS.high)})`);
const edited = (name: string) => !!props.states[name];
const inheritWord = computed(() => (inBand.value ? 'as the state' : 'its fallback'));

// ---- the face: VRM expressions and face shapes with weights ----
const PRESETS = ['neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised'];
const face = computed(() => value('face') || { expressions: {} });
const faceExpressions = computed(() => Object.entries(face.value.expressions || {}) as [string, number][]);
const faceMorphs = computed(() => Object.entries(face.value.morphs || {}) as [string, number][]);
const offeredExpressions = computed(() => PRESETS.filter((p) => props.expressions.includes(p) && !(p in (face.value.expressions || {}))));
const offeredMorphs = computed(() => props.morphs.filter((m) => !(m.key in (face.value.morphs || {}))));
const morphLabel = (key: string) => props.morphs.find((m) => m.key === key)?.label || key;
function setFace(part: 'expressions' | 'morphs', key: string, w: number | null) {
  const f = JSON.parse(JSON.stringify(face.value));
  f[part] ||= {};
  if (w == null) delete f[part][key]; else f[part][key] = Math.round(Math.max(0, Math.min(1, w)) * 100) / 100;
  edit({ face: f });
}

// ---- the eyes: by name, by kind, the default eyes ----
const KIND_NAMES: Record<string, string> = { standard: 'Default', confused: 'Confused', angry: 'Angry', surprised: 'Surprised', love: 'Love', admiration: 'Admiration' };
const eyesValue = computed(() => {
  if (!has('eyes')) return '';
  const e = scopeDoc.value.eyes;
  if (e === null) return 'none';
  if (e && typeof e === 'object' && typeof e.file === 'string') return 'file';
  if (typeof e === 'string') return `name:${e}`;
  if (e?.kind) return `kind:${e.kind}`;
  return 'own';
});
const eyesInherited = computed(() => {
  const e = inherited('eyes');
  if (e == null) return 'none';
  if (typeof e === 'string') return `the ${e} eye state`;
  if (e.file) return 'its own eyes';
  if (e.kind) return `${KIND_NAMES[e.kind] || e.kind} eyes`;
  return 'its own art';
});
function setEyes(v: string) {
  if (v === 'file') return;
  if (v === '') edit({ eyes: undefined });
  else if (v === 'none') edit({ eyes: null });
  else if (v.startsWith('name:')) edit({ eyes: v.slice(5) });
  else if (v.startsWith('kind:')) edit({ eyes: { kind: v.slice(5) } });
}
const namedEyes = computed(() => props.eyeStates.filter((s) => s.name !== 'default'));

// ---- the mouth ----
const isFile = (m: any) => !!m && typeof m === 'object' && typeof m.file === 'string';
const mouthValue = computed(() => (!has('mouth') ? '' : scopeDoc.value.mouth === null ? 'none' : isFile(scopeDoc.value.mouth) ? 'file' : `name:${scopeDoc.value.mouth}`));
const mouthWord = (m: any) => (isFile(m) ? 'its own mouth' : m || 'none');
function setMouth(v: string) { if (v !== 'file') edit({ mouth: v === '' ? undefined : v === 'none' ? null : v.slice(5) }); }

// ---- blush, voice, slot ----
const blushOn = computed(() => has('blush') && Number.isFinite(scopeDoc.value.blush));
const voice = computed(() => value('voice') || {});
function setVoice(k: 'label' | 'style', v: string) {
  const next = { ...voice.value };
  if (v) next[k] = v; else delete next[k];
  edit({ voice: Object.keys(next).length ? next : undefined });
}
const slots = ANIMATION_SLOTS.filter((s: string) => s.startsWith('emote.') || ['laugh', 'nod', 'shake', 'shrug', 'think', 'greet', 'bow', 'clap'].includes(s));
</script>

<template>
  <section class="hs-section av-look av-states">
    <p v-if="lock" class="hs-note" role="alert">{{ lock }}</p>
    <div class="av-state-grid" role="group" aria-label="Expression state">
      <button v-for="n in STATES" :id="`av-state-${n}`" :key="n" type="button" :class="['av-state', { on: pick === n }]" :aria-pressed="pick === n" :title="`Show ${STATE_NAMES[n]} on the stage${edited(n) ? ' (set for this character)' : ''}`" @click="act.pick(n)">
        {{ STATE_NAMES[n] }}<span v-if="edited(n)" class="av-state-dot" aria-label="set for this character"></span>
      </button>
    </div>

    <Slider id="av-state-intensity" name="Intensity" :value="intensity" :min="0" :max="1" :reset-to="0.6" :changed="Math.abs(intensity - 0.6) > 1e-3" :display="pct(intensity)" @update:value="(v: number) => act.intensity(v)" />
    <p class="caption">Shows {{ bandName }}. Eye and mouth states show above {{ pct(BANDS.binary) }}, unless a band names them.</p>

    <h3>Edit</h3>
    <Segmented id="av-state-band" :model-value="band" block label="What the controls edit" :options="[{ value: 'state', label: 'The state' }, { value: 'low', label: 'Low band' }, { value: 'high', label: 'High band' }]" @update:model-value="(b: string | undefined) => act.band(b || 'state')" />
    <p class="caption">{{ inBand ? `What the ${band} band changes; anything not set here is as the state.` : 'Anything not set here is the state\'s fallback, which every app knows.' }}</p>

    <h3>Face<button v-if="has('face')" id="av-state-face-reset" type="button" class="av-reset" :disabled="off" :title="`The face ${inheritWord}`" @click="edit({ face: undefined })"><Icon name="rotate-ccw" />{{ inBand ? 'As the state' : 'Fallback' }}</button></h3>
    <p v-if="!has('face')" class="caption">The face {{ inheritWord }}: changing a weight makes it this {{ inBand ? 'band' : 'state' }}'s own.</p>
    <div v-for="[name, w] in faceExpressions" :key="`x-${name}`" class="av-state-row">
      <Slider :id="`av-state-face-${name}`" :name="name.charAt(0).toUpperCase() + name.slice(1)" :value="w" :min="0" :max="1" :changed="false" no-fill :display="pct(w)" @update:value="(v: number) => setFace('expressions', name, v)" />
      <button type="button" class="hs-icon-link av-state-x" :disabled="off" :title="`Take ${name} out of the face`" @click="setFace('expressions', name, null)"><Icon name="x" /></button>
    </div>
    <div v-for="[key, w] in faceMorphs" :key="`m-${key}`" class="av-state-row">
      <Slider :id="`av-state-morph-${key}`" :name="morphLabel(key)" :value="w" :min="0" :max="1" :changed="false" no-fill :display="pct(w)" @update:value="(v: number) => setFace('morphs', key, v)" />
      <button type="button" class="hs-icon-link av-state-x" :disabled="off" :title="`Take ${morphLabel(key)} out of the face`" @click="setFace('morphs', key, null)"><Icon name="x" /></button>
    </div>
    <div class="av-state-add">
      <span class="hs-select"><select id="av-state-add-expression" :disabled="off || !offeredExpressions.length" aria-label="Add an expression" @change="(e: Event) => { const t = e.target as HTMLSelectElement; if (t.value) setFace('expressions', t.value, 1); t.value = ''; }">
        <option value="">Expression…</option><option v-for="p in offeredExpressions" :key="p" :value="p">{{ p.charAt(0).toUpperCase() + p.slice(1) }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
      <span class="hs-select"><select id="av-state-add-morph" :disabled="off || !offeredMorphs.length" aria-label="Add a face shape" @change="(e: Event) => { const t = e.target as HTMLSelectElement; if (t.value) setFace('morphs', t.value, 0.5); t.value = ''; }">
        <option value="">Face shape…</option><optgroup v-for="g in [...new Set(offeredMorphs.map((m) => m.group))]" :key="g" :label="g"><option v-for="m in offeredMorphs.filter((x) => x.group === g)" :key="m.key" :value="m.key">{{ m.label }}</option></optgroup>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>

    <h3>Eyes</h3>
    <span class="hs-select av-state-select"><select id="av-state-eyes" :value="eyesValue" :disabled="off" aria-label="Eyes" @change="setEyes(($event.target as HTMLSelectElement).value)">
      <option value="">{{ inBand ? 'As the state' : 'Fallback' }}: {{ eyesInherited }}</option>
      <option v-if="inBand" value="none">None in this band</option>
      <optgroup v-if="namedEyes.length" label="Its eye states"><option v-for="s in namedEyes" :key="s.name" :value="`name:${s.name}`">{{ s.name }}{{ s.kind ? ` (${KIND_NAMES[s.kind] || s.kind})` : '' }}</option></optgroup>
      <option v-if="eyesValue === 'file'" value="file">Its own eyes, made in the Eyes panel</option>
      <optgroup label="By kind"><option v-for="k in EYE_STATE_KINDS" :key="k" :value="`kind:${k}`">{{ KIND_NAMES[k] || k }}</option></optgroup>
      <option v-if="eyesValue === 'own'" value="own">Its own art, from the file</option>
    </select><Icon name="chevron-down" class="chev" /></span>
    <button v-if="pick !== 'default'" id="av-state-edit-eyes" type="button" class="hs-btn av-state-edit" :disabled="off" :title="`Edit ${STATE_NAMES[pick]}'s own eyes in the Eyes panel, saved into its folder`" @click="act.editEyes(pick)"><Icon name="eye" />{{ eyesValue === 'file' ? 'Edit its eyes' : 'Make its own eyes' }} in the Eyes panel</button>
    <p v-if="eyesValue === 'file'" class="caption">Made with the eye tools for {{ inBand ? `the ${band} band` : 'this state' }}, and saved into its folder.</p>
    <p v-else class="caption">{{ namedEyes.length ? 'A kind shows the first eye state of that kind, or the default eyes when it has none.' : 'This character has only its default eyes: a kind shows them until it has eye states of its own.' }}</p>

    <h3>Mouth</h3>
    <span class="hs-select av-state-select"><select id="av-state-mouth" :value="mouthValue" :disabled="off" aria-label="Mouth" @change="setMouth(($event.target as HTMLSelectElement).value)">
      <option value="">{{ inBand ? `As the state: ${mouthWord(own.mouth)}` : 'None' }}</option>
      <option v-if="inBand" value="none">None in this band</option>
      <option v-if="mouthValue === 'file'" value="file">Its own mouth, made in the Mouth panel</option>
      <option v-for="m in mouthStates" :key="m.name" :value="`name:${m.name}`">{{ m.name }}{{ m.shapes ? '' : ' (not shown on this stage)' }}</option>
      <option v-if="has('mouth') && scopeDoc.mouth && !isFile(scopeDoc.mouth) && !mouthStates.some((m) => m.name === scopeDoc.mouth)" :value="`name:${scopeDoc.mouth}`">{{ scopeDoc.mouth }} (not in its mouth states)</option>
    </select><Icon name="chevron-down" class="chev" /></span>
    <button v-if="pick !== 'default'" id="av-state-edit-mouth" type="button" class="hs-btn av-state-edit" :disabled="off" :title="`Shape ${STATE_NAMES[pick]}'s own mouth in the Mouth panel, saved into its folder`" @click="act.editMouth(pick)"><Icon name="smile" />{{ mouthValue === 'file' ? 'Edit its mouth' : 'Make its own mouth' }} in the Mouth panel</button>
    <p v-if="mouthValue === 'file'" class="caption">Shaped in the Mouth panel for {{ inBand ? `the ${band} band` : 'this state' }}, and saved into its folder. Above 0.5 it takes the mouth from the face.</p>
    <p v-else-if="!mouthStates.length" class="caption">This character has no mouth states of its own. The face's own mouth shows.</p>
    <p v-else-if="shown?.mouth && !shown.mouth.shapes && shown.mouth.shown" class="caption">{{ shown.mouth.name }} is made of offsets, which this stage can't show yet: the face leaves the mouth to it, as the file will.</p>

    <h3>Blush</h3>
    <label class="av-switch-row"><span>Its own blush</span><input id="av-state-blush-on" type="checkbox" :checked="blushOn" :disabled="off" @change="edit({ blush: ($event.target as HTMLInputElement).checked ? 0.6 : undefined })" /></label>
    <Slider v-if="blushOn" id="av-state-blush" name="Blush strength" :value="scopeDoc.blush" :min="0" :max="1" :changed="false" :display="pct(scopeDoc.blush)" @update:value="(v: number) => edit({ blush: Math.round(v * 100) / 100 })" />
    <p class="caption">{{ blushOn ? `Reached at full intensity, from the character’s own blush, in the colour the Skin panel gives (a soft pink when it gives none). ${inBand ? 'A band’s own blush shows here, but the character’s VRM holds one per state: the state’s own.' : 'Saved into the character’s VRM, so other VRM apps show it too.'}` : `The blush ${inBand ? 'as the state' : 'as the character is'}.` }}</p>

    <h3>Voice</h3>
    <div class="av-state-add">
      <span class="hs-select"><select id="av-state-voice-label" :value="voice.label || ''" :disabled="off" aria-label="Voice emotion" @change="setVoice('label', ($event.target as HTMLSelectElement).value)">
        <option value="">No emotion label</option><option v-for="l in VOICE_LABELS" :key="l" :value="l">{{ l }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
      <span class="hs-select"><select id="av-state-voice-style" :value="voice.style || ''" :disabled="off" aria-label="Voice style" @change="setVoice('style', ($event.target as HTMLSelectElement).value)">
        <option value="">No style</option><option v-for="st in [...new Set([...VOICE_STYLES, ...(voice.style ? [voice.style] : [])])]" :key="st" :value="st">{{ st }}</option>
      </select><Icon name="chevron-down" class="chev" /></span>
    </div>
    <p class="caption">{{ has('voice') ? 'Handed to whatever speaks for the character.' : `The voice ${inheritWord}.` }}<button v-if="has('voice')" type="button" class="av-link" :disabled="off" @click="edit({ voice: undefined })">{{ inBand ? 'As the state' : 'Fallback' }}</button></p>

    <h3>Moment</h3>
    <span class="hs-select av-state-select"><select id="av-state-slot" :value="has('slot') ? scopeDoc.slot : ''" :disabled="off" aria-label="Animation slot" @change="edit({ slot: ($event.target as HTMLSelectElement).value || undefined })">
      <option value="">{{ inBand ? 'As the state' : 'Fallback' }}: {{ value('slot') || 'none' }}</option>
      <option v-for="sl in slots" :key="sl" :value="sl">{{ sl }}</option>
    </select><Icon name="chevron-down" class="chev" /></span>
    <p class="caption">The animation played when an app sets the state for a moment.</p>

    <p v-if="shown?.missing?.length" class="hs-note">Not on this model, so not shown: {{ shown.missing.join(', ') }}.</p>
    <button id="av-state-reset" type="button" class="hs-btn" :disabled="off || !edited(pick)" :title="`Take ${STATE_NAMES[pick]} back to its fallback: nothing is written for it (one undo step)`" @click="act.reset(pick)"><Icon name="rotate-ccw" />{{ STATE_NAMES[pick] }} back to its fallback</button>
    <p class="caption av-later">Only the states that differ from their fallback are saved. The faces are written into avatar.vrm too, so plain VRM apps have confused, love and scared.</p>
  </section>
</template>
