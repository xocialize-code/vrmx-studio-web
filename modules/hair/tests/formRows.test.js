// An Attributes table drawn by the page (FormRows): the Materials rows keep the ids the page's own controls had, a colour
// row sets and resets, and a slider's release (its undo step) comes once its drag ends, not on every move.
import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import FormRows from '@editor/components/FormRows.vue';

describe('the form table', () => {
  it('draws a colour row with its picker, its caption and its reset', async () => {
    const set = vi.fn(), reset = vi.fn();
    const w = mount(FormRows, { props: { rows: [
      { kind: 'colour', id: 'colour-root-g1', label: 'Root', indent: true, value: '#553322', changed: true, caption: 'Its own', set, reset },
    ] } });
    const pick = w.find('#colour-root-g1');
    expect(pick.attributes('type')).toBe('color');
    expect(w.find('.colour-row').classes()).toContain('hs-colour-sub');
    expect(w.text()).toContain('Its own');
    await pick.setValue('#112233');
    expect(set).toHaveBeenCalledWith('#112233');
    await w.find('#colour-root-g1-reset').trigger('click');
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('releases a slider once its drag ends, and shows a label row with its help', async () => {
    const set = vi.fn(), release = vi.fn();
    const w = mount(FormRows, { props: { rows: [
      { kind: 'label', text: 'Shadow line', help: 'Where the shade starts' },
      { kind: 'slider', id: 'look-shine', label: 'Highlight', value: 0.5, min: 0, max: 1, step: 0.01, reset: 0.35, display: '50 %', unit: 'pct', set, release },
    ] } });
    expect(w.find('[title="Where the shade starts"]').text()).toBe('Shadow line');
    const range = w.find('input[type=range]');
    range.element.value = '0.6';
    await range.trigger('input'); // a move of the drag
    expect(set).toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
    await range.trigger('change');
    expect(release).toHaveBeenCalledTimes(1);
  });
});
