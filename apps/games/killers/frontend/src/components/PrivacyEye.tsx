import { useEffect, useState } from "react";
import type { Lang } from "../../../shared/types";
import type { PlayerPrivate } from "../../../shared/types";
import { roleName, t } from "../lib/i18n";

export function PrivacyEye({
  lang,
  priv,
}: {
  lang: Lang;
  priv?: PlayerPrivate;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setOpen(false), 3000);
    return () => clearTimeout(id);
  }, [open]);

  if (!priv) {
    return (
      <div className="rounded-full border border-white/10 bg-elevated px-3 py-1 text-xs text-mute">
        ••••••
      </div>
    );
  }

  const color =
    priv.alignment === "EVIL" ? "text-crimson" : "text-slateblue";

  return (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      className="rounded-full border border-white/10 bg-elevated px-3 py-1 text-xs transition-colors hover:border-white/25"
    >
      {open ? (
        <span className={`privacy-reveal font-semibold ${color}`}>
          {roleName(lang, priv.role_id)} · {t(lang, "hideRole")}
        </span>
      ) : (
        <span className="text-mute tracking-widest">
          •••••• <span className="tracking-normal">{t(lang, "tapToPeek")}</span>
        </span>
      )}
    </button>
  );
}
