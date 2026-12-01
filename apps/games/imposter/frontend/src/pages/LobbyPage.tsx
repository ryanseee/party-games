import { useEffect, useRef, useState } from "react";
import {
  CATEGORIES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ClientMessage,
  type ClientView,
} from "../../../shared/types";
import { CategoryPicker } from "../components/CategoryPicker";

interface LobbyPageProps {
  view: ClientView;
  send: (msg: ClientMessage) => void;
}

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back for browsers or contexts that block the Clipboard API.
    }
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  try {
    if (!document.execCommand("copy")) {
      throw new Error("Clipboard copy was rejected");
    }
  } finally {
    textarea.remove();
  }
}

export function LobbyPage({ view, send }: LobbyPageProps) {
  const room = view.room;
  const you = view.you!;
  const isHost = you.isHost;

  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showSettings, setShowSettings] = useState(isHost);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const playerCount = room.players.length;
  const canStart =
    playerCount >= MIN_PLAYERS &&
    playerCount <= room.maxPlayers &&
    room.selectedCategories.length >= 1;
  const needed = Math.max(0, MIN_PLAYERS - playerCount);

  const maxImposterControl = Math.max(1, playerCount >= 2 ? playerCount - 1 : room.maxPlayers - 1);
  const minPlayerCap = Math.max(MIN_PLAYERS, playerCount);

  const copyRoomCode = async () => {
    try {
      await copyText(room.code);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopyStatus("idle"), 1800);
  };

  const categoryLabels = CATEGORIES.filter((c) =>
    room.selectedCategories.includes(c.id),
  );

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-4 pb-32 pt-5 fade-in">
      {/* Header */}
      <header className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-mute">
            Waiting Lobby
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="rounded-xl border border-white/15 bg-elevated px-3.5 py-1.5 text-2xl font-black tracking-[0.25em] text-chalk">
              {room.code}
            </span>
            <button
              type="button"
              onClick={copyRoomCode}
              className="rounded-xl border border-white/15 bg-surface px-3 py-2 text-xs font-semibold text-chalk active:scale-95"
            >
              {copyStatus === "copied"
                ? "Copied!"
                : copyStatus === "failed"
                  ? "Copy failed"
                  : "Copy Code"}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => send({ type: "LEAVE_ROOM" })}
          className="rounded-xl border border-white/15 bg-elevated px-3 py-2 text-xs font-semibold text-mute hover:text-chalk"
        >
          Leave
        </button>
      </header>

      {room.notice && (
        <div className="mb-4 rounded-xl border border-amberaccent/40 bg-amberaccent/10 px-3.5 py-2.5 text-xs font-medium text-amberaccent">
          {room.notice}
        </div>
      )}

      {/* Room Settings */}
      <section className="mb-5 rounded-2xl border border-white/10 bg-elevated p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-mute">
              Game Settings
            </h2>
            <p className="mt-1 text-sm font-semibold text-chalk">
              {playerCount >= 2
                ? `${room.imposterCount} Imposter${room.imposterCount > 1 ? "s" : ""}`
                : `${room.requestedImposters} Imposter${room.requestedImposters > 1 ? "s" : ""} (target)`}
              {" · "}
              Hints{" "}
              <span
                className={
                  room.hintsEnabled ? "text-emeraldword" : "text-crimson"
                }
              >
                {room.hintsEnabled ? "ON" : "OFF"}
              </span>
              {" · "}
              Max {room.maxPlayers}
            </p>
          </div>

          {isHost && (
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="rounded-lg border border-white/15 bg-surface px-2.5 py-1.5 text-xs font-semibold text-chalk"
            >
              {showSettings ? "Hide" : "Edit"}
            </button>
          )}
        </div>

        {!isHost || !showSettings ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {categoryLabels.map((cat) => (
              <span
                key={cat.id}
                className="rounded-lg border border-violetaccent/35 bg-violetaccent/10 px-2.5 py-1 text-xs font-medium text-chalk"
              >
                {cat.emoji} {cat.label}
              </span>
            ))}
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4 border-t border-white/10 pt-4">
            {/* Max Players */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-mute">
                  Max Players ({minPlayerCap}–{MAX_PLAYERS})
                </span>
                <span className="font-bold text-chalk">{room.maxPlayers}</span>
              </div>
              <input
                type="range"
                min={minPlayerCap}
                max={MAX_PLAYERS}
                value={room.maxPlayers}
                onChange={(e) =>
                  send({
                    type: "UPDATE_CONFIG",
                    config: { maxPlayers: Number(e.target.value) },
                  })
                }
                className="w-full accent-crimson"
              />
            </div>

            {/* Imposter Count */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-mute">
                  Imposters
                </span>
                <p className="text-[11px] text-mute/75">
                  {playerCount >= 2
                    ? `Capped at ${playerCount - 1} (players - 1)`
                    : "Auto-adjusts as players join"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={
                    (playerCount >= 2
                      ? room.imposterCount
                      : room.requestedImposters) <= 1
                  }
                  onClick={() =>
                    send({
                      type: "UPDATE_CONFIG",
                      config: {
                        imposterCount: Math.max(
                          1,
                          (playerCount >= 2
                            ? room.imposterCount
                            : room.requestedImposters) - 1,
                        ),
                      },
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                >
                  -
                </button>
                <span className="w-7 text-center text-base font-extrabold text-crimson">
                  {playerCount >= 2
                    ? room.imposterCount
                    : room.requestedImposters}
                </span>
                <button
                  type="button"
                  disabled={
                    (playerCount >= 2
                      ? room.imposterCount
                      : room.requestedImposters) >= maxImposterControl
                  }
                  onClick={() =>
                    send({
                      type: "UPDATE_CONFIG",
                      config: {
                        imposterCount: Math.min(
                          maxImposterControl,
                          (playerCount >= 2
                            ? room.imposterCount
                            : room.requestedImposters) + 1,
                        ),
                      },
                    })
                  }
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                >
                  +
                </button>
              </div>
            </div>

            {/* Hints Toggle */}
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-mute">
                Imposter Hints
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={room.hintsEnabled}
                onClick={() =>
                  send({
                    type: "UPDATE_CONFIG",
                    config: { hintsEnabled: !room.hintsEnabled },
                  })
                }
                className={`rounded-full border px-3.5 py-1 text-xs font-bold transition-colors ${
                  room.hintsEnabled
                    ? "border-emeraldword/60 bg-emeraldword/20 text-emeraldword"
                    : "border-white/15 bg-surface text-mute"
                }`}
              >
                {room.hintsEnabled ? "ON" : "OFF"}
              </button>
            </div>

            {/* Categories */}
            <CategoryPicker
              selected={room.selectedCategories}
              onChange={(selectedCategories) =>
                send({ type: "UPDATE_CONFIG", config: { selectedCategories } })
              }
            />
          </div>
        )}
      </section>

      {/* Player List */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-mute">
            Players ({playerCount}/{room.maxPlayers})
          </h2>
          {needed > 0 && (
            <span className="text-xs font-medium text-amberaccent">
              Need {needed} more to start
            </span>
          )}
        </div>

        <ul className="space-y-2">
          {room.players.map((p, idx) => (
            <li
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-elevated px-3.5 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    p.connected ? "bg-emeraldword" : "bg-amberaccent"
                  }`}
                  title={p.connected ? "Connected" : "Reconnecting"}
                />
                <span className="text-xs font-bold text-mute">#{idx + 1}</span>
                <span className="truncate text-sm font-semibold text-chalk">
                  {p.name}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {p.isHost && (
                  <span className="rounded-md bg-crimson/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-crimson">
                    Host
                  </span>
                )}
                {p.id === you.playerId && (
                  <span className="rounded-md bg-violetaccent/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violetaccent">
                    You
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Sticky Bottom Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-white/10 bg-ink/95 px-4 py-4 backdrop-blur">
        <div className="mx-auto max-w-lg">
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={() => send({ type: "START_GAME" })}
              className="w-full rounded-2xl bg-crimson py-4 text-sm font-extrabold uppercase tracking-wider text-white shadow-lg shadow-crimson/20 transition-opacity active:opacity-85 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {canStart
                ? `Start Game (${playerCount} Players)`
                : `Waiting for ${needed} more player${needed === 1 ? "" : "s"}`}
            </button>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-elevated py-3.5 text-sm font-medium text-mute">
              <span className="h-2 w-2 animate-pulse rounded-full bg-violetaccent" />
              Waiting for host to start the game...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
