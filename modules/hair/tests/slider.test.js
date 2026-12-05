// A slider's value box takes what it shows: a percentage as a percentage, millimetres as millimetres (the editor keeps
// lengths in metres). Typing "10" into a wave's Depth, shown "10.0 mm", set 10 m and so the slider's top, 60 mm.
import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import Slider from '../src/studio/components/Slider.vue';

const typeInto = async (props, text) => {
  const w = mount(Slider, { props: { id: 's', name: 'S', ...props } });
  const box = w.find('input[type=text]');
  await box.setValue(text);
  await box.trigger('change');
  return w.emitted('update:value')?.at(-1)?.[0];
};

describe('the slider\'s value box', () => {
  it('takes millimetres on a slider shown in millimetres', async () => {
    expect(await typeInto({ value: 0.012, min: 0, max: 0.06, step: 0.0005, display: '12.0 mm' }, '10')).toBeCloseTo(0.01, 9);
    expect(await typeInto({ value: 0.012, min: 0, max: 0.06, step: 0.0005, display: '12.0 mm' }, '7,5 mm')).toBeCloseTo(0.0075, 9);
    expect(await typeInto({ value: 0.012, min: 0, max: 0.06, step: 0.0005, display: '12.0 mm' }, '100')).toBe(0.06); // kept to the slider
    // one that keeps millimetres itself (the proportional radius: up to 300) takes them as they are
    expect(await typeInto({ value: 50, min: 5, max: 300, step: 1, display: '50 mm' }, '80')).toBe(80);
  });

  it('still takes a percentage on one shown as a percentage, and a plain number on any other', async () => {
    expect(await typeInto({ value: 0.5, min: 0, max: 1, step: 0.01, display: '50 %' }, '60')).toBeCloseTo(0.6, 9);
    expect(await typeInto({ value: 3, min: 0.5, max: 12, step: 0.5, display: '3' }, '2.5')).toBe(2.5);
    expect(await typeInto({ value: 90, min: -180, max: 180, step: 5, display: '90°' }, '45')).toBe(45);
  });
});
