export const CANVAS_COLOR = '#F6F3EE';

export const PRESET_COLORS = [
  '#F7C6C7', // soft coral
  '#F9D5B5', // soft peach
  '#FBE6B2', // buttercream
  '#C3E8D1', // pastel mint
  '#BFE6E2', // soft seafoam
  '#C4E0F9', // pastel sky
  '#C9D7F8', // soft periwinkle
  '#DACCF7', // pastel lavender
  '#F6C8E0', // soft rose
  '#D5DEE8', // mist blue
];

export const DEFAULT_PHASE_COLORS = {
  work: '#F7C6C7',
  rest: '#C3E8D1',
  warmup: '#C9D7F8',
  cooldown: '#C4E0F9',
} as const;

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0] + cleaned[0], 16),
      parseInt(cleaned[1] + cleaned[1], 16),
      parseInt(cleaned[2] + cleaned[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return null;
}

function linearize(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/**
 * Returns true when dark foreground ink should be used on top of `hex`.
 * Keeps both new pastel colors and legacy darker saved-timer colors legible.
 */
export function isLightColor(hex: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return true;
  const [r, g, b] = rgb.map(linearize);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4;
}
