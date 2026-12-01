import { useEffect, useState } from "react";
import type { ClientMessage, ClientView } from "../../../shared/types";
import { TapRevealCard } from "../components/TapRevealCard";

interface GamePageProps {
  view: ClientView;
  send: (msg: ClientMessage) => void;
  onHostEndToHome: () => void;
}

export function GamePage({ view, send, onHostEndToHome }: GamePageProps) {
  const room = view.room;
  const you = view.you!;
  const priv = you.private;
  const isHost = you.isHost;

  const [revealed, setRevealed] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);

  // Reset reveal state whenever a new round starts
  useEffect(() => {
    setRevealed(false);
  }, [room.roundNumber]);

  const youStart = room.startingPlayerId === you.playerId;

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-4 pb-28 pt-4 fade-in">
      {/* Top Info Bar */}
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-white/10 bg-elevated px-2.5 py-1 text-xs font-bold tracking-widest text-mute">
            {room.code}
          </span>
          <span className="rounded-lg border border-violetaccent/35 bg-violetaccent/15 px-2.5 py-1 text-xs font-bold text-violetaccent">
            Round {room.roundNumber}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowPlayers((v) => !v)}
          className="rounded-lg border border-white/10 bg-elevated px-2.5 py-1 text-xs font-semibold text-mute hover:text-chalk"
        >
          {room.players.length} Players · {room.imposterCount} Imposter
          {room.imposterCount > 1 ? "s" : ""}
        </button>
      </header>

      {room.notice && (
        <div className="mb-3 rounded-xl border border-amberaccent/40 bg-amberaccent/10 px-3 py-2 text-center text-xs font-medium text-amberaccent">
          {room.notice}
        </div>
      )}

      {/* Starting Player Banner */}
      {room.startingPlayerName && (
        <div
          className={`mb-4 rounded-2xl border px-4 py-3 text-center ${
            youStart
              ? "border-amberaccent/50 bg-amberaccent/15"
              : "border-white/10 bg-elevated"
          }`}
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-mute">
            Starting Player
          </p>
          <p className="mt-0.5 text-base font-extrabold text-chalk">
            {room.startingPlayerName}
            {youStart && (
              <span className="ml-2 text-xs font-bold uppercase text-amberaccent">
                (You start!)
              </span>
            )}
          </p>
        </div>
      )}

      {/* Optional collapsible roster */}
      {showPlayers && (
        <div className="mb-4 rounded-2xl border border-white/10 bg-elevated p-3">
          <div className="flex flex-wrap gap-1.5">
            {room.players.map((p) => (
              <span
                key={p.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                  p.id === room.startingPlayerId
                    ? "border-amberaccent/50 bg-amberaccent/10 text-chalk"
                    : "border-white/10 bg-surface text-mute"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    p.connected ? "bg-emeraldword" : "bg-amberaccent"
                  }`}
                />
                {p.name}
                {p.isHost ? " ★" : ""}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Central Tap to Reveal Card */}
      <main className="flex flex-1 flex-col items-center justify-center py-2">
        {priv ? (
          <TapRevealCard
            priv={priv}
            hintsEnabled={room.hintsEnabled}
            revealed={revealed}
            onToggle={() => setRevealed((v) => !v)}
          />
        ) : (
          <div className="w-full rounded-3xl border border-white/10 bg-elevated p-8 text-center text-sm text-mute">
            Loading your assignment...
          </div>
        )}

        <p className="mt-4 text-center text-xs text-mute">
          Discuss out loud, give 1-word clues, and vote out the imposter!
        </p>
      </main>

      {/* Host Controls */}
      {isHost && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-ink/95 px-4 py-3.5 backdrop-blur">
          <div className="mx-auto flex max-w-lg gap-2.5">
            <button
              type="button"
              onClick={() => send({ type: "NEXT_ROUND" })}
              className="flex-1 rounded-xl bg-chalk py-3 text-xs font-extrabold uppercase tracking-wider text-ink active:opacity-85"
            >
              Next Round
            </button>
            <button
              type="button"
              onClick={() => setConfirmEnd(true)}
              className="rounded-xl border border-crimson/60 bg-crimson/10 px-4 py-3 text-xs font-extrabold uppercase tracking-wider text-crimson active:bg-crimson/20"
            >
              End Game
            </button>
          </div>
        </div>
      )}

      {/* Host End Game Confirmation Modal */}
      {confirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-elevated p-6 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-chalk">
              End Game for Everyone?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-mute">
              This will close the room and return all players to the home screen.
            </p>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmEnd(false)}
                className="flex-1 rounded-xl border border-white/15 bg-surface py-3 text-xs font-bold text-chalk"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmEnd(false);
                  send({ type: "END_GAME" });
                  onHostEndToHome();
                }}
                className="flex-1 rounded-xl bg-crimson py-3 text-xs font-extrabold text-white"
              >
                Confirm End
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
