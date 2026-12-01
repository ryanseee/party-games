import type { Lang, PlayerPublic } from "../../../shared/types";
import { roleName, t } from "../lib/i18n";

export function SeatGrid({
  lang,
  players,
  playerCount,
  selectedSeat,
  onSelect,
  killerVotes,
  highlightSeats,
  disabled,
  youSeat,
}: {
  lang: Lang;
  players: PlayerPublic[];
  playerCount: number;
  selectedSeat?: number | null;
  onSelect?: (seat: number) => void;
  killerVotes?: Record<number, number[]>;
  highlightSeats?: number[];
  disabled?: boolean;
  youSeat?: number;
}) {
  const bySeat = new Map(players.map((p) => [p.seat, p]));
  const seats = Array.from({ length: playerCount }, (_, i) => i + 1);

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {seats.map((seat) => {
        const p = bySeat.get(seat);
        const selected = selectedSeat === seat;
        const highlighted = highlightSeats?.includes(seat);
        const dots = killerVotes?.[seat] ?? [];
        const clickable = !!onSelect && !!p?.alive && !disabled;

        return (
          <button
            key={seat}
            type="button"
            disabled={!clickable}
            onClick={() => clickable && onSelect?.(seat)}
            className={`seat-alive relative flex min-h-[4.5rem] flex-col items-start justify-between rounded-xl border p-3 text-left ${
              !p
                ? "border-dashed border-white/10 bg-transparent text-mute"
                : p.alive
                  ? selected
                    ? "border-crimson bg-crimson/15"
                    : highlighted
                      ? "border-slateblue bg-slateblue/10"
                      : "border-white/10 bg-elevated"
                  : "border-white/5 bg-black/40 opacity-50"
            } ${clickable ? "cursor-pointer" : "cursor-default"}`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="text-xs font-bold text-mute">#{seat}</span>
              {youSeat === seat && (
                <span className="text-[10px] uppercase text-slateblue">
                  {t(lang, "you")}
                </span>
              )}
            </div>
            <div className="mt-1 w-full truncate text-sm font-medium">
              {p?.name ?? "—"}
              {p?.isBot ? (
                <span className="ml-1 text-[10px] uppercase text-mute">
                  {t(lang, "bot")}
                </span>
              ) : null}
            </div>
            {p?.role_id && (
              <div className="mt-0.5 w-full truncate text-[11px] font-semibold text-slateblue">
                {roleName(lang, p.role_id)}
              </div>
            )}
            <div className="mt-1 text-[10px] uppercase tracking-wider text-mute">
              {p
                ? p.alive
                  ? t(lang, "alive")
                  : t(lang, "dead")
                : "…"}
              {p && !p.connected ? " · …" : ""}
            </div>
            {dots.length > 0 && (
              <div className="absolute right-2 top-2 flex gap-0.5">
                {dots.map((voter) => (
                  <span
                    key={voter}
                    title={`#${voter}`}
                    className="pulse-dot inline-block h-2 w-2 rounded-full bg-crimson"
                  />
                ))}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
