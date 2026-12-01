import { useEffect, useRef, useState } from "react";
import type { ClientMessage, Lang } from "../../../shared/types";
import { LangToggle } from "../components/LangToggle";
import { t } from "../lib/i18n";

export function Home({
  lang,
  onLang,
  send,
  error,
  onPurged,
}: {
  lang: Lang;
  onLang: (l: Lang) => void;
  send: (m: ClientMessage) => void;
  error: string | null;
  onPurged?: () => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"create" | "join">("create");
  const [purgeFlash, setPurgeFlash] = useState(false);
  const tapsRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (mode === "create") {
      send({ type: "CREATE_ROOM", name: name.trim(), lang });
    } else {
      if (code.trim().length < 4) return;
      send({ type: "JOIN_ROOM", code: code.trim().toUpperCase(), name: name.trim() });
    }
  };

  const onTitleTap = () => {
    tapsRef.current += 1;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      tapsRef.current = 0;
    }, 2000);

    if (tapsRef.current >= 6) {
      tapsRef.current = 0;
      if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
      send({ type: "PURGE_SERVER" });
      onPurged?.();
      setPurgeFlash(true);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => setPurgeFlash(false), 2500);
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-10 pt-12 fade-in">
      <div className="mb-10 flex items-start justify-between">
        <div>
          <h1
            className="cursor-default select-none text-4xl font-black tracking-tight"
            onClick={onTitleTap}
          >
            {t(lang, "title")}
          </h1>
          <p className="mt-2 text-sm text-mute">{t(lang, "tagline")}</p>
          {purgeFlash && (
            <p className="mt-2 text-xs text-crimson">{t(lang, "serverCleared")}</p>
          )}
        </div>
        <LangToggle lang={lang} onChange={onLang} />
      </div>

      <div className="mb-6 flex gap-2 rounded-xl bg-elevated p-1">
        <button
          type="button"
          className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
            mode === "create" ? "bg-crimson text-white" : "text-mute"
          }`}
          onClick={() => setMode("create")}
        >
          {t(lang, "createRoom")}
        </button>
        <button
          type="button"
          className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
            mode === "join" ? "bg-slateblue text-white" : "text-mute"
          }`}
          onClick={() => setMode("join")}
        >
          {t(lang, "joinRoom")}
        </button>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="block">
          <span className="mb-1.5 block text-xs uppercase tracking-wider text-mute">
            {t(lang, "yourName")}
          </span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            className="w-full rounded-xl border border-white/10 bg-elevated px-4 py-3 outline-none focus:border-crimson"
            autoComplete="nickname"
          />
        </label>

        {mode === "join" && (
          <label className="block">
            <span className="mb-1.5 block text-xs uppercase tracking-wider text-mute">
              {t(lang, "roomCode")}
            </span>
            <input
              value={code}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))
              }
              maxLength={4}
              className="w-full rounded-xl border border-white/10 bg-elevated px-4 py-3 tracking-[0.4em] outline-none focus:border-slateblue"
              placeholder="ABCD"
              autoCapitalize="characters"
            />
          </label>
        )}

        {error && (
          <p className="rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2 text-sm text-crimson">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="mt-2 rounded-xl bg-chalk py-3.5 text-sm font-bold text-ink transition-opacity active:opacity-80"
        >
          {mode === "create" ? t(lang, "createRoom") : t(lang, "joinRoom")}
        </button>
      </form>
    </div>
  );
}
