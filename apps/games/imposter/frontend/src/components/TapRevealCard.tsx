import type { PlayerPrivate } from "../../../shared/types";

interface TapRevealCardProps {
  priv: PlayerPrivate;
  hintsEnabled: boolean;
  revealed: boolean;
  onToggle: () => void;
}

export function TapRevealCard({
  priv,
  hintsEnabled,
  revealed,
  onToggle,
}: TapRevealCardProps) {
  const isImposter = priv.isImposter;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={revealed}
      className={`group relative flex min-h-[260px] w-full flex-col items-center justify-center rounded-3xl border-2 px-6 py-8 text-center transition-all active:scale-[0.98] ${
        !revealed
          ? "border-white/15 bg-gradient-to-b from-surface to-elevated shadow-2xl shadow-black/40 hover:border-white/25"
          : isImposter
            ? "border-crimson/70 bg-gradient-to-b from-crimson/20 via-elevated to-elevated shadow-2xl shadow-crimson/20"
            : "border-emeraldword/60 bg-gradient-to-b from-emeraldword/15 via-elevated to-elevated shadow-2xl shadow-emeraldword/15"
      }`}
    >
      {!revealed ? (
        <div className="flex flex-col items-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-chalk">
            <svg
              className="h-8 w-8 text-chalk/80"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </div>
          <p className="text-xl font-extrabold tracking-tight text-chalk">
            Tap to Reveal
          </p>
          <p className="mt-2 max-w-[230px] text-xs leading-relaxed text-mute">
            Make sure nobody else is looking at your screen
          </p>
        </div>
      ) : isImposter ? (
        <div className="card-reveal flex w-full flex-col items-center">
          <span className="rounded-full border border-crimson/40 bg-crimson/20 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-crimson">
            Your Role
          </span>
          <p className="mt-4 text-4xl font-black tracking-tight text-crimson">
            IMPOSTER
          </p>
          <p className="mt-2 text-xs text-mute">
            Blend in and figure out the secret word
          </p>

          {hintsEnabled && priv.hint ? (
            <div className="mt-6 w-full max-w-xs rounded-2xl border border-amberaccent/30 bg-amberaccent/10 px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amberaccent">
                Hint
              </p>
              <p className="mt-1 text-lg font-bold text-chalk">{priv.hint}</p>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs text-mute">
              Hints are OFF — no clue this round
            </div>
          )}

          <span className="mt-6 text-[11px] font-medium uppercase tracking-wider text-mute">
            Tap again to hide
          </span>
        </div>
      ) : (
        <div className="card-reveal flex w-full flex-col items-center">
          {priv.category && (
            <span className="rounded-full border border-emeraldword/40 bg-emeraldword/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-emeraldword">
              {priv.category}
            </span>
          )}
          <p className="mt-5 text-4xl font-black tracking-tight text-chalk break-words">
            {priv.word}
          </p>
          <p className="mt-3 max-w-[240px] text-xs text-mute">
            Give a clever clue without making it obvious to the imposter
          </p>
          <span className="mt-6 text-[11px] font-medium uppercase tracking-wider text-mute">
            Tap again to hide
          </span>
        </div>
      )}
    </button>
  );
}
