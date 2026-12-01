import { ALL_CATEGORY_IDS, CATEGORIES } from "../../../shared/types";

interface CategoryPickerProps {
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

export function CategoryPicker({
  selected,
  onChange,
  disabled = false,
}: CategoryPickerProps) {
  const toggle = (id: string) => {
    if (disabled) return;
    if (selected.includes(id)) {
      if (selected.length <= 1) return; // Must keep at least 1 category
      onChange(selected.filter((c) => c !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const selectAll = () => {
    if (disabled) return;
    onChange([...ALL_CATEGORY_IDS]);
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-mute">
          Categories ({selected.length}/{CATEGORIES.length})
        </span>
        {!disabled && selected.length < CATEGORIES.length && (
          <button
            type="button"
            onClick={selectAll}
            className="text-xs font-semibold text-violetaccent hover:underline"
          >
            Select all
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {CATEGORIES.map((cat) => {
          const active = selected.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(cat.id)}
              aria-pressed={active}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all ${
                active
                  ? "border-violetaccent/70 bg-violetaccent/15 text-chalk shadow-sm"
                  : "border-white/10 bg-surface/60 text-mute hover:border-white/20"
              } ${disabled ? "cursor-default opacity-80" : "active:scale-[0.98]"}`}
            >
              <span className="text-base leading-none">{cat.emoji}</span>
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
