// The curtain's settings and its button (gap plan B3) as rows of the Main table, shown with two or more anchors
// selected, or one plain curve. (Was components/CurtainPanel.vue.)
const mm = (v) => `${Math.round(v * 1000)} mm`;
const shapes = [
  { value: 'point', label: 'Point', title: 'The hem comes to a point in the middle (or rises there, with a negative hem)' },
  { value: 'round', label: 'Round', title: 'The hem curves through the middle' },
  { value: 'alternate', label: 'Alternate', title: 'Every other curve shorter by the hem, so the hem breaks into points' },
];

/** @param {any} settings the editor's curtain settings (ed.ui.curtain) @param {number} roots @param {() => void} make */
export function curtainRows(settings, roots, make) {
  const set = (k, v) => { settings[k] = v; };
  return [
    { kind: 'heading', level: 3, text: 'Curtain' },
    { kind: 'caption', text: `One wide lock from these ${roots} anchors: a curve hangs from each and from points between them, walled in a chain. Its own group, tips open. With Keep curves outside the body on, long curves go over the shoulders, behind them for a curtain facing back.` },
    { kind: 'slider', id: 'curtain-length', mt: true, label: 'Length', value: settings.length, min: 0.02, max: 0.6, step: 0.005, reset: 0.08, display: mm(settings.length), digits: 0, scale: 1000, suffix: ' mm', set: (v) => set('length', v) },
    { kind: 'slider', id: 'curtain-hem', label: 'Hem', value: settings.hem, min: -0.15, max: 0.3, step: 0.005, centred: true, reset: 0, display: mm(settings.hem), digits: 0, scale: 1000, suffix: ' mm', set: (v) => set('hem', v) },
    { kind: 'segmented', id: 'curtain-shape', label: 'Hem shape', value: settings.shape, options: shapes, set: (v) => set('shape', v || 'point') },
    { kind: 'slider', id: 'curtain-between', label: 'Curves between each pair', value: settings.between, min: 0, max: 3, step: 1, reset: 1, display: String(settings.between), digits: 0, set: (v) => set('between', Math.round(v)) },
    { kind: 'buttons', items: [{ id: 'make-curtain', label: 'Make curtain', icon: 'layers', primary: true, help: 'Hang a curtain from the selected anchors', press: make }] },
  ];
}
