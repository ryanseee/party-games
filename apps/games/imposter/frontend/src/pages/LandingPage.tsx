import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_IMPOSTER_COUNT,
  DEFAULT_MAX_PLAYERS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type ClientMessage,
} from "../../../shared/types";
import { CategoryPicker } from "../components/CategoryPicker";

interface LandingPageProps {
  send: (msg: ClientMessage) => void;
  error: string | null;
  onClearError: () => void;
  onPurged: () => void;
  connected: boolean;
}

const DEFAULT_CATEGORIES = ["animals", "food", "places", "movies", "objects"];

export function LandingPage({
  send,
  error,
  onClearError,
  onPurged,
  connected,
}: LandingPageProps) {
  const [mode, setMode] = useState<"create" | "join">(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("code") ? "join" : "create";
  });
  const [name, setName] = useState("");
  const [code, setCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get("code") || "")
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4);
  });

  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_MAX_PLAYERS);
  const [imposterCount, setImposterCount] = useState(DEFAULT_IMPOSTER_COUNT);
  const [hintsEnabled, setHintsEnabled] = useState(false);
  const [selectedCategories, setSelectedCategories] =
    useState<string[]>(DEFAULT_CATEGORIES);
  const [localError, setLocalError] = useState<string | null>(null);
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

  useEffect(() => {
    if (imposterCount >= maxPlayers) {
      setImposterCount(Math.max(1, maxPlayers - 1));
    }
  }, [maxPlayers, imposterCount]);

  const displayedError = localError || error;

  const handleModeSwitch = (nextMode: "create" | "join") => {
    setMode(nextMode);
    setLocalError(null);
    onClearError();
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
      if (!connected) {
        setLocalError("Connecting to server — please try again");
        return;
      }
      send({ type: "PURGE_SERVER" });
      onPurged();
      setPurgeFlash(true);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => setPurgeFlash(false), 2500);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();

    const cleanName = name.trim();
    if (!cleanName) {
      setLocalError("Please enter your name");
      return;
    }

    if (mode === "create") {
      if (selectedCategories.length === 0) {
        setLocalError("Select at least one category");
        return;
      }
      send({
        type: "CREATE_ROOM",
        name: cleanName,
        config: {
          maxPlayers,
          imposterCount: Math.min(imposterCount, maxPlayers - 1),
          hintsEnabled,
          selectedCategories,
        },
      });
    } else {
      const cleanCode = code.trim().toUpperCase();
      if (cleanCode.length !== 4) {
        setLocalError("Enter a 4-letter room code");
        return;
      }
      send({
        type: "JOIN_ROOM",
        code: cleanCode,
        name: cleanName,
      });
    }
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-4 pb-10 pt-8 fade-in">
      <header className="mb-6 text-center">
        <h1
          className="cursor-default select-none text-4xl font-black tracking-tight text-chalk"
          onClick={onTitleTap}
        >
          IMPOSTER
        </h1>
        <p className="mt-1.5 text-sm text-mute">
          Everyone gets the same secret word, except the imposters.
        </p>
        {purgeFlash && (
          <p className="mt-2 text-xs text-crimson">Server cleared</p>
        )}
      </header>

      {/* Mode Switch */}
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-elevated p-1.5">
        <button
          type="button"
          onClick={() => handleModeSwitch("create")}
          className={`rounded-xl py-2.5 text-sm font-bold transition-all ${
            mode === "create"
              ? "bg-crimson text-white shadow-md shadow-crimson/25"
              : "text-mute hover:text-chalk"
          }`}
        >
          Create Room
        </button>
        <button
          type="button"
          onClick={() => handleModeSwitch("join")}
          className={`rounded-xl py-2.5 text-sm font-bold transition-all ${
            mode === "join"
              ? "bg-violetaccent text-white shadow-md shadow-violetaccent/25"
              : "text-mute hover:text-chalk"
          }`}
        >
          Join Room
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Name */}
        <div className="rounded-2xl border border-white/10 bg-elevated p-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-mute">
              Your Name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setLocalError(null);
              }}
              maxLength={20}
              placeholder={mode === "create" ? "Host name" : "Enter nickname"}
              autoComplete="nickname"
              className="w-full rounded-xl border border-white/10 bg-surface px-4 py-3 text-base text-chalk placeholder:text-mute/50 outline-none focus:border-crimson"
            />
          </label>

          {mode === "join" && (
            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-mute">
                Room Code
              </span>
              <input
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z]/g, "")
                      .slice(0, 4),
                  );
                  setLocalError(null);
                }}
                maxLength={4}
                placeholder="ABCD"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-xl border border-white/10 bg-surface px-4 py-3 text-center text-2xl font-black tracking-[0.45em] text-chalk placeholder:text-mute/40 outline-none focus:border-violetaccent"
              />
            </label>
          )}
        </div>

        {/* Create Room Options */}
        {mode === "create" && (
          <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-elevated p-4">
            {/* Player Limit */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-mute">
                    Max Players
                  </span>
                  <p className="text-[11px] text-mute/75">
                    3–20 players (includes you as host)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease max players"
                    onClick={() =>
                      setMaxPlayers((v) => Math.max(MIN_PLAYERS, v - 1))
                    }
                    disabled={maxPlayers <= MIN_PLAYERS}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                  >
                    -
                  </button>
                  <span className="w-7 text-center text-base font-extrabold">
                    {maxPlayers}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase max players"
                    onClick={() =>
                      setMaxPlayers((v) => Math.min(MAX_PLAYERS, v + 1))
                    }
                    disabled={maxPlayers >= MAX_PLAYERS}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={MIN_PLAYERS}
                max={MAX_PLAYERS}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full accent-crimson"
              />
            </div>

            <div className="h-px bg-white/10" />

            {/* Imposter Count */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-mute">
                  Imposters
                </span>
                <p className="text-[11px] text-mute/75">
                  Max 1 less than total players
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Decrease imposters"
                  onClick={() => setImposterCount((v) => Math.max(1, v - 1))}
                  disabled={imposterCount <= 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                >
                  -
                </button>
                <span className="w-7 text-center text-base font-extrabold text-crimson">
                  {imposterCount}
                </span>
                <button
                  type="button"
                  aria-label="Increase imposters"
                  onClick={() =>
                    setImposterCount((v) => Math.min(maxPlayers - 1, v + 1))
                  }
                  disabled={imposterCount >= maxPlayers - 1}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-surface text-sm font-bold disabled:opacity-35"
                >
                  +
                </button>
              </div>
            </div>

            <div className="h-px bg-white/10" />

            {/* Imposter Hints Toggle */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-mute">
                  Imposter Hints
                </span>
                <p className="text-[11px] text-mute/75">
                  {hintsEnabled
                    ? "ON — imposters get a subtle clue word"
                    : "OFF — imposters play completely blind"}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hintsEnabled}
                onClick={() => setHintsEnabled((v) => !v)}
                className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border p-1 transition-colors ${
                  hintsEnabled
                    ? "border-emeraldword/60 bg-emeraldword/20"
                    : "border-white/15 bg-surface"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full transition-transform ${
                    hintsEnabled
                      ? "translate-x-8 bg-emeraldword"
                      : "translate-x-0 bg-mute"
                  }`}
                />
                <span className="sr-only">Toggle imposter hints</span>
              </button>
            </div>

            <div className="h-px bg-white/10" />

            {/* Categories */}
            <CategoryPicker
              selected={selectedCategories}
              onChange={setSelectedCategories}
            />
          </div>
        )}

        {displayedError && (
          <div className="rounded-xl border border-crimson/40 bg-crimson/15 px-3.5 py-2.5 text-center text-sm font-medium text-crimson">
            {displayedError}
          </div>
        )}

        <button
          type="submit"
          disabled={!connected}
          className="mt-1 w-full rounded-2xl bg-chalk py-4 text-sm font-extrabold uppercase tracking-wider text-ink shadow-lg transition-opacity active:opacity-85 disabled:opacity-45"
        >
          {!connected
            ? "Connecting..."
            : mode === "create"
              ? "Create Room"
              : "Join Room"}
        </button>
      </form>
    </div>
  );
}
