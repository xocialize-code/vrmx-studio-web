// Bone controls per lock (PRD H2-26, core/bones.js) as rows of the Main table (App.vue, "the Attributes panel as
// data"): how the selected locks' spring chains swing (Free, Stiff, Fixed) and how much of each, from the root, the head
// holds. For one curve (its whole lock) or many selected together. A choice is one undo step; the hold slider is live
// and its release one step. Try On shows the hair as it was when it started, so it says to start it again.
// (Was components/BonesPanel.vue; a table, so a host draws the same rows.)
import { SWINGS, HOLD_LIMITS, bonesSummary, boneWhy } from '../core/bones.js';

const pct = (v) => `${Math.round(v * 100)} %`;
const label = (v) => SWINGS.find((w) => w.value === v)?.label || v;

/**
 * @param {any} editor
 * @param {string[]} ids the curves
 * @param {string} prefix the ids' prefix: curve, many, mesh
 * @param {boolean} tryingOn
 */
export function bonesRows(editor, ids, prefix, tryingOn) {
  void editor.ui.revision;
  const doc = editor.document, s = bonesSummary(doc, ids);
  const why = ids.length === 1 ? boneWhy(doc, ids[0]) : s.count ? '' : 'None of them is a lock yet: wall curves together, or give a curve a profile';
  const holdMixed = s.hold.set > 0 && (s.hold.set < s.count || s.hold.max - s.hold.min > 0.005);
  const rows = why ? [{ kind: 'caption', id: `${prefix}-bones-why`, text: why }] : [
    ...(s.count > 1 ? [{ kind: 'caption', text: `${s.count} locks` }] : []),
    { kind: 'segmented', id: `${prefix}-swing`, label: 'Swing', value: s.swing, options: SWINGS.map((w) => ({ ...w })), set: (v) => { if (v) editor.setLockBones(ids, { swing: v }, `Swing: ${label(v)}`); } },
    { kind: 'toggle', id: `${prefix}-hold-own`, gap: 8, label: `Own root hold${holdMixed ? ' (mixed)' : ''}`, aria: 'Own root hold', help: 'How much of each lock, from the root, moves with the head only. Off: half the lock, at most 20 cm', value: s.hold.set === s.count, disabled: s.swing === 'fixed',
      set: (on) => editor.setLockBones(ids, { hold: on ? (s.hold.set ? s.hold.max : 0.3) : null }, on ? 'Own root hold' : 'Root hold as usual') },
    ...(s.hold.set && s.swing !== 'fixed' ? [{ kind: 'slider', id: `${prefix}-hold`, mt: true, label: 'Held at the root', value: s.hold.max, min: HOLD_LIMITS[0], max: HOLD_LIMITS[1], step: 0.01, reset: 0.3, display: pct(s.hold.max), unit: 'pct',
      help: 'The share of each lock, from the root, that moves with the head only; the rest swings. 0: the whole lock swings', set: (v) => editor.setLockBones(ids, { hold: v }), release: () => editor.commitProps('Root hold') }] : []),
    ...(s.swing === 'stiff' ? [{ kind: 'caption', gap: 6, text: "A stiffer spring (three times the hairstyle's, at least 2). VRM spring bones carry no angle limits the game reads, so this stands in for them." }]
      : s.swing === 'fixed' ? [{ kind: 'caption', gap: 6, text: 'No spring chain: moves with the head (a branch, with the joint it leaves from).' }] : []),
    ...(tryingOn ? [{ kind: 'caption', gap: 6, text: 'Try On shows the hair as it started: start it again to see a change.' }] : []),
  ];
  return [{ kind: 'fold', key: `${prefix}-bones`, title: 'Bones', rows }];
}
