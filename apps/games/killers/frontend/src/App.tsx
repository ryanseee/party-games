import { useEffect, useState } from "react";
import type { Lang } from "../../shared/types";
import { useWebSocket } from "./hooks/useWebSocket";
import { Home } from "./pages/Home";
import { Lobby } from "./pages/Lobby";
import { Gameplay } from "./pages/Gameplay";
import { t } from "./lib/i18n";

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("killers_lang");
    return saved === "zh" ? "zh" : "en";
  });
  const {
    view,
    error,
    setError,
    status,
    send,
    clearSession,
    hostEnded,
    dismissHostEnded,
  } = useWebSocket();

  useEffect(() => {
    localStorage.setItem("killers_lang", lang);
    document.title = t(lang, "title");
  }, [lang]);

  const inRoom = !!view?.you && !!view.room;
  const phase = view?.room.phase;

  return (
    <div className="min-h-[100dvh]">
      {status !== "open" && !inRoom && (
        <p className="px-5 pt-4 text-center text-xs text-mute">
          {status === "connecting" ? t(lang, "connecting") : t(lang, "reconnect")}
        </p>
      )}

      {!inRoom && (
        <Home
          lang={lang}
          onLang={setLang}
          send={(m) => {
            setError(null);
            send(m);
          }}
          error={error}
          onPurged={clearSession}
        />
      )}

      {inRoom && phase === "LOBBY" && view && (
        <Lobby lang={lang} onLang={setLang} view={view} send={send} />
      )}

      {inRoom && phase && phase !== "LOBBY" && view && (
        <Gameplay
          lang={lang}
          onLang={setLang}
          view={view}
          send={send}
          onLeaveHome={clearSession}
        />
      )}

      {inRoom && phase === "GAME_OVER" && (
        <div className="fixed bottom-20 left-0 right-0 flex justify-center px-4">
          <button
            type="button"
            className="rounded-xl border border-white/20 bg-elevated px-4 py-2 text-sm"
            onClick={clearSession}
          >
            {t(lang, "backHome")}
          </button>
        </div>
      )}

      {error && inRoom && (
        <div className="fixed left-3 right-3 top-3 z-50 rounded-lg border border-crimson/40 bg-crimson/90 px-3 py-2 text-center text-sm text-white">
          {error}
        </div>
      )}

      {hostEnded && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-6">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-elevated p-5 text-center">
            <p className="text-sm font-semibold">{t(lang, "hostEndedGame")}</p>
            <button
              type="button"
              className="mt-4 w-full rounded-lg bg-chalk py-2.5 text-xs font-bold text-ink"
              onClick={dismissHostEnded}
            >
              {t(lang, "acknowledge")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
