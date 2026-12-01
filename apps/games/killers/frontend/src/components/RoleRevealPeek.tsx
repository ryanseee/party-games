import { useEffect, useState } from "react";
import type { Lang, PlayerPrivate } from "../../../shared/types";
import { roleName, t } from "../lib/i18n";

/** Big role card on ROLE_REVEAL — hidden until tapped, auto-hides after 3s. */
export function RoleRevealPeek({
  lang,
  priv,
}: {
  lang: Lang;
  priv: PlayerPrivate;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setOpen(false), 3000);
    return () => clearTimeout(id);
  }, [open]);

  const color =
    priv.alignment === "EVIL" ? "text-crimson" : "text-slateblue";

  return (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      className="mb-3 w-full rounded-xl border border-white/10 bg-elevated p-6 text-center transition-colors active:border-white/25"
    >
      {open ? (
        <div className="privacy-reveal">
          <p className="text-xs uppercase tracking-wider text-mute">
            {t(lang, "hideRole")}
          </p>
          <p className={`mt-2 text-3xl font-black ${color}`}>
            {roleName(lang, priv.role_id)}
          </p>
          <p className={`mt-1 text-sm font-semibold ${color}`}>
            {priv.alignment === "EVIL" ? "EVIL" : "GOOD"}
          </p>
        </div>
      ) : (
        <div>
          <p className="text-3xl tracking-[0.35em] text-mute">••••••</p>
          <p className="mt-3 text-sm text-mute">{t(lang, "tapToPeek")}</p>
        </div>
      )}
    </button>
  );
}
