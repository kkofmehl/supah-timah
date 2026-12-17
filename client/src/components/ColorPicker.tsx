import { PRESET_COLORS } from '../lib/colors';

interface ColorPickerProps {
  value: string;
  onChange: (color: string) => void;
}

export function ColorPicker({ value, onChange }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {PRESET_COLORS.map((color) => {
        const selected = value.toLowerCase() === color.toLowerCase();
        return (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            className={`w-8 h-8 rounded-full border-2 transition-transform active:scale-95 ${
              selected
                ? 'border-ink ring-2 ring-ink/25 scale-105'
                : 'border-ink/15'
            }`}
            style={{ backgroundColor: color }}
            aria-label={`Color ${color}`}
          />
        );
      })}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-8 h-8 rounded-full cursor-pointer border border-line-strong bg-surface p-0 overflow-hidden"
        aria-label="Custom color"
      />
    </div>
  );
}

export { PRESET_COLORS };
