import type { ClientMessage, ClientView, Lang, RoleId } from "../../../shared/types";
import { LangToggle } from "../components/LangToggle";
import { roleName, t, winConditionLabel } from "../lib/i18n";

function roleChipColor(role: RoleId) {
  if (role === "KILLER" || role === "SILENT_KILLER") return "border-crimson/40 text-crimson";
  if (role === "CIVILIAN") return "border-white/15 text-mute";
  return "border-slateblue/40 text-slateblue";
}

export function Lobby({
  lang,
  onLang,
  view,
  send,
}: {
  lang: Lang;
  onLang: (l: Lang) => void;
  view: ClientView;
  send: (m: ClientMessage) => void;
}) {
  const room = view.room;
  const isHost = view.you?.isHost;
  const filled = room.players.length;
  const canStartFull = filled === room.playerCount;
  const emptySeats = room.playerCount - filled;
  const canStartBots = filled >= 1 && emptySeats > 0;

  const seats = Array.from({ length: room.playerCount }, (_, i) => i + 1);
  const bySeat = new Map(room.players.map((p) => [p.seat, p]));

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-4 pb-40 pt-6 fade-in">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-mute">
            {room.code}
          </p>
          <h1 className="text-2xl font-black">{t(lang, "title")}</h1>
        </div>
        <LangToggle
          lang={lang}
          onChange={(l) => {
            onLang(l);
            send({ type: "SET_LANG", lang: l });
          }}
        />
      </header>

      {isHost && (
        <section className="mb-6 rounded-2xl border border-white/10 bg-elevated p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="text-mute">{t(lang, "players")}</span>
            <span className="font-bold">{room.playerCount}</span>
          </div>
          <input
            type="range"
            min={3}
            max={12}
            value={room.playerCount}
            onChange={(e) =>
              send({ type: "SET_PLAYER_COUNT", count: Number(e.target.value) })
            }
            className="w-full accent-crimson"
          />
          <p className="mt-3 text-sm font-semibold">
            {room.mode === "QUICK" ? t(lang, "modeQuick") : t(lang, "modeClassic")}
          </p>
          <p className="mt-1 text-xs text-mute">
            {winConditionLabel(lang, room.winCondition)}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {room.rolePreview.map((role, i) => (
              <span
                key={`${role}-${i}`}
                className={`rounded-md border px-2 py-0.5 text-[11px] ${roleChipColor(role)}`}
              >
                {roleName(lang, role)}
              </span>
            ))}
          </div>
        </section>
      )}

      {!isHost && (
        <p className="mb-4 text-sm text-mute">
          {room.mode === "QUICK" ? t(lang, "modeQuick") : t(lang, "modeClassic")}{" "}
          · {winConditionLabel(lang, room.winCondition)}
        </p>
      )}

      <section>
        <h2 className="mb-3 text-xs uppercase tracking-wider text-mute">
          {t(lang, "seats")} ({filled}/{room.playerCount})
        </h2>
        <ul className="space-y-2">
          {seats.map((seat) => {
            const p = bySeat.get(seat);
            return (
              <li
                key={seat}
                className={`flex items-center justify-between rounded-xl border px-3 py-3 ${
                  p
                    ? "border-white/10 bg-elevated"
                    : "border-dashed border-white/10 bg-transparent"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 text-sm font-bold text-mute">#{seat}</span>
                  <span className="text-sm font-medium">
                    {p?.name ?? (
                      <span className="text-mute">
                        {t(lang, "bot")}?
                      </span>
                    )}
                    {p?.isHost ? (
                      <span className="ml-2 text-[10px] uppercase text-crimson">
                        {t(lang, "host")}
                      </span>
                    ) : null}
                    {p?.isBot ? (
                      <span className="ml-2 text-[10px] uppercase text-mute">
                        {t(lang, "bot")}
                      </span>
                    ) : null}
                    {view.you?.seat === seat ? (
                      <span className="ml-2 text-[10px] uppercase text-slateblue">
                        {t(lang, "you")}
                      </span>
                    ) : null}
                  </span>
                </div>
                {isHost && p && seat > 1 && bySeat.get(seat - 1) && (
                  <button
                    type="button"
                    className="text-xs text-mute underline"
                    onClick={() =>
                      send({ type: "SWAP_SEATS", seatA: seat - 1, seatB: seat })
                    }
                  >
                    ↑ {t(lang, "swap")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isHost && (
        <div className="fixed bottom-0 left-0 right-0 border-t border-white/10 bg-ink/95 p-4 backdrop-blur">
            <div className="mx-auto flex w-full max-w-lg flex-col gap-2">
            <button
              type="button"
              disabled={!canStartFull}
              onClick={() => send({ type: "START_GAME" })}
              className="w-full rounded-xl bg-crimson py-3.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {canStartFull ? t(lang, "startGame") : t(lang, "needPlayers")}
            </button>
            {emptySeats > 0 && (
              <>
                <button
                  type="button"
                  disabled={!canStartBots}
                  onClick={() => send({ type: "START_GAME", fillBots: true })}
                  className="w-full rounded-xl border border-white/20 bg-elevated py-3 text-sm font-semibold text-chalk disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {`${t(lang, "startWithBots")} · ${emptySeats}`}
                </button>
                <p className="text-center text-[11px] text-mute">
                  {t(lang, "startWithBotsHint")}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {!isHost && (
        <p className="mt-8 text-center text-sm text-mute">{t(lang, "waiting")}</p>
      )}
    </div>
  );
}
