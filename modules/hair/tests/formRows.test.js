// An Attributes table drawn by the page (FormRows): the Materials rows keep the ids the page's own controls had, a colour
// row sets and resets, and a slider's release (its undo step) comes once its drag ends, not on every move. Main's kinds: a
// fold keeps its rows in the page when folded, a select that names an action shows its own value again, and a text box
// with buttons beside it sets as it is typed in when it is live.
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

  it('folds rows away, keeping them in the page, and passes the fold on', async () => {
    const set = vi.fn();
    const w = mount(FormRows, { props: { rows: [
      { kind: 'fold', id: 'fold-tips', key: 'tips', title: 'Tips', open: false, set, rows: [{ kind: 'caption', id: 'tips-count', text: '3 locks' }] },
    ] } });
    const h = w.find('#fold-tips');
    expect(h.attributes('aria-expanded')).toBe('false');
    expect(h.attributes('title')).toBe('Show Tips');
    expect(w.find('#tips-count').exists()).toBe(true); // still in the page, so its id answers
    expect(w.find('.hs-fold-body').attributes('style')).toContain('display: none');
    await h.trigger('click');
    expect(set).toHaveBeenCalledWith(true);
  });

  it('chooses from a select under its groups, and types into a live text box with its button', async () => {
    const choose = vi.fn(), type = vi.fn(), save = vi.fn();
    const w = mount(FormRows, { props: { rows: [
      { kind: 'select', id: 'move-to', aria: 'Move to a group', value: '', placeholder: 'Move to a group…', options: [{ value: 'g1', label: 'Fringe', group: 'Groups' }, { value: 'new', label: 'New group' }], set: choose },
      { kind: 'field', id: 'save-name', value: '', live: true, placeholder: 'Name', set: type, items: [{ id: 'save', label: 'Save', press: save }] },
      { kind: 'buttons', items: [{ text: 'Or' }, { id: 'small', label: 'Small', fit: true, press: () => {} }] },
    ] } });
    const s = w.find('#move-to');
    expect(s.find('optgroup').attributes('label')).toBe('Groups');
    expect(s.find('option[disabled]').text()).toBe('Move to a group…');
    s.element.value = 'g1';
    await s.trigger('change');
    expect(choose).toHaveBeenCalledWith('g1');
    expect(s.element.value).toBe(''); // the action's placeholder again
    const f = w.find('#save-name');
    f.element.value = 'Taper 2';
    await f.trigger('input');
    expect(type).toHaveBeenCalledWith('Taper 2');
    await w.find('#save').trigger('click');
    expect(save).toHaveBeenCalledTimes(1);
    expect(w.find('#small').classes()).not.toContain('grow');
    expect(w.find('span.caption').text()).toBe('Or');
  });
});
