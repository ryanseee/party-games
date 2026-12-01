import { useWebSocket } from "./hooks/useWebSocket";
import { LandingPage } from "./pages/LandingPage";
import { LobbyPage } from "./pages/LobbyPage";
import { GamePage } from "./pages/GamePage";

export default function App() {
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

  const inRoom = Boolean(view?.you && view?.room);
  const phase = view?.room.phase;

  return (
    <div className="min-h-[100dvh]">
      {status !== "open" && inRoom && (
        <div className="fixed left-0 right-0 top-0 z-40 bg-amberaccent/90 px-3 py-1 text-center text-xs font-bold text-ink">
          {status === "connecting"
            ? "Reconnecting to server..."
            : "Connection lost — retrying..."}
        </div>
      )}

      {!inRoom && (
        <LandingPage
          send={(msg) => {
            setError(null);
            send(msg);
          }}
          error={error}
          onClearError={() => setError(null)}
          onPurged={clearSession}
          connected={status === "open"}
        />
      )}

      {inRoom && phase === "LOBBY" && view && (
        <LobbyPage view={view} send={send} />
      )}

      {inRoom && phase === "ACTIVE" && view && (
        <GamePage
          view={view}
          send={send}
          onHostEndToHome={clearSession}
        />
      )}

      {error && inRoom && (
        <div className="fixed left-4 right-4 top-3 z-50 mx-auto max-w-md rounded-xl border border-crimson/50 bg-crimson/95 px-4 py-2.5 text-center text-xs font-bold text-white shadow-lg">
          {error}
        </div>
      )}

      {hostEnded && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-elevated p-6 text-center shadow-2xl">
            <h2 className="text-lg font-extrabold text-chalk">Game Ended</h2>
            <p className="mt-2 text-sm text-mute">
              The host has ended the game.
            </p>
            <button
              type="button"
              onClick={dismissHostEnded}
              className="mt-5 w-full rounded-xl bg-chalk py-3 text-xs font-extrabold uppercase tracking-wider text-ink"
            >
              OK, Back to Home
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
