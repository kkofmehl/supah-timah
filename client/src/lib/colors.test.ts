import { describe, it, expect } from 'vitest';
import {
  CANVAS_COLOR,
  DEFAULT_PHASE_COLORS,
  PRESET_COLORS,
  isLightColor,
} from './colors';

describe('isLightColor', () => {
  it('identifies light pastel and warm off-white colors as light', () => {
    expect(isLightColor(CANVAS_COLOR)).toBe(true);
    expect(isLightColor('#F7C6C7')).toBe(true);
    expect(isLightColor('#C3E8D1')).toBe(true);
    expect(isLightColor('#DACCF7')).toBe(true);
    expect(isLightColor('#fff')).toBe(true);
  });

  it('identifies dark and legacy saturated colors as dark', () => {
    expect(isLightColor('#1a1a2e')).toBe(false);
    expect(isLightColor('#000')).toBe(false);
    expect(isLightColor('#E74C3C')).toBe(false);
    expect(isLightColor('#4A90D9')).toBe(false);
    expect(isLightColor('#9B59B6')).toBe(false);
  });

  it('handles lowercase hex without leading hash and defaults invalid values to light', () => {
    expect(isLightColor('1a1a2e')).toBe(false);
    expect(isLightColor('f6f3ee')).toBe(true);
    expect(isLightColor('not-a-color')).toBe(true);
  });
});

describe('pastel palette', () => {
  it('uses a light non-pure-white canvas color', () => {
    expect(CANVAS_COLOR.toLowerCase()).not.toBe('#ffffff');
    expect(isLightColor(CANVAS_COLOR)).toBe(true);
  });

  it('keeps all preset and default phase colors light', () => {
    for (const color of PRESET_COLORS) {
      expect(isLightColor(color)).toBe(true);
    }
    for (const color of Object.values(DEFAULT_PHASE_COLORS)) {
      expect(isLightColor(color)).toBe(true);
      expect(PRESET_COLORS).toContain(color);
    }
  });
});
