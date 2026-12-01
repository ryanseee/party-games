import { useEffect, useRef, useState } from "react";
import type { Lang } from "../../../shared/types";

const OPTIONS: { id: Lang; label: string }[] = [
  { id: "en", label: "EN" },
  { id: "zh", label: "中" },
];

export function LangToggle({
  lang,
  onChange,
}: {
  lang: Lang;
  onChange: (l: Lang) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = OPTIONS.find((o) => o.id === lang)?.label ?? "EN";

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-elevated px-3 py-1 text-xs font-semibold tracking-wide text-chalk transition-colors hover:border-white/20"
        onClick={() => setOpen((v) => !v)}
      >
        {current}
        <span className="text-[0.65rem] text-mute" aria-hidden>
          ▾
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          className="absolute right-0 z-20 mt-1 min-w-full overflow-hidden rounded-xl border border-white/10 bg-elevated py-1 shadow-lg"
        >
          {OPTIONS.map((opt) => (
            <li key={opt.id} role="option" aria-selected={opt.id === lang}>
              <button
                type="button"
                className={`block w-full px-3 py-1.5 text-left text-xs font-semibold tracking-wide transition-colors ${
                  opt.id === lang
                    ? "bg-chalk text-ink"
                    : "text-mute hover:bg-white/5 hover:text-chalk"
                }`}
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
