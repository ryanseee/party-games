import { useCallback, useEffect, useState } from "react";
import type { ClientMessage, ClientView, Lang } from "../../../shared/types";
import { LangToggle } from "../components/LangToggle";
import { PrivacyEye } from "../components/PrivacyEye";
import { RoleRevealPeek } from "../components/RoleRevealPeek";
import { SeatGrid } from "../components/SeatGrid";
import { useNarrator } from "../hooks/useNarrator";
import { phaseLabel, roleName, t, winReasonLabel } from "../lib/i18n";
import { expandCueToParts, lineForCue } from "../lib/narratorLines";

export function Gameplay({
  lang,
  onLang,
  view,
  send,
  onLeaveHome,
}: {
  lang: Lang;
  onLang: (l: Lang) => void;
  view: ClientView;
  send: (m: ClientMessage) => void;
  /** Host end-game: leave straight to home (no “host ended” popup). */
  onLeaveHome?: () => void;
}) {
  const room = view.room;
  const you = view.you!;
  const priv = you.private;
  const isHost = you.isHost;
  const [selected, setSelected] = useState<number | null>(null);
  const [centerIdx, setCenterIdx] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const onNarrationDone = useCallback(
    (audioSeq: number) => {
      send({ type: "NARRATION_DONE", audioSeq });
    },
    [send],
  );
  const { enqueue } = useNarrator(lang, isHost, onNarrationDone);

  useEffect(() => {
    const raw =
      room.audioCues && room.audioCues.length > 0
        ? room.audioCues
        : room.audioCue
          ? [room.audioCue]
          : [];
    const ctx = {
      deaths: room.lastDeaths,
      eliminated: room.lastEliminated,
      players: room.players,
      winner: room.winner,
    };
    const parts = raw.flatMap((cue) => expandCueToParts(cue, lang, ctx));
    enqueue(parts, room.audioSeq);
  }, [
    room.audioCue,
    room.audioCues,
    room.audioSeq,
    room.lastDeaths,
    room.lastEliminated,
    room.players,
    room.winner,
    lang,
    enqueue,
  ]);

  const phase = room.phase;
  const myRole = priv?.role_id;
  const alive = room.players.find((p) => p.id === you.playerId)?.alive ?? false;

  const canGuard = phase === "NIGHT_GUARD" && myRole === "GUARD" && alive;
  const canKiller =
    phase === "NIGHT_KILLER" &&
    alive &&
    (myRole === "KILLER" || myRole === "SILENT_KILLER");
  const canDoctor = phase === "NIGHT_DOCTOR" && myRole === "DOCTOR" && alive;
  const canDetective =
    phase === "NIGHT_DETECTIVE" && myRole === "DETECTIVE" && alive;
  const canVote = phase === "DAY_VOTE" && alive;
  const canKnightReveal =
    phase === "DAY_DISCUSSION" &&
    myRole === "KNIGHT" &&
    alive &&
    priv?.knightAvailable;
  const isKnightChallenger =
    phase === "KNIGHT_DUEL" && myRole === "KNIGHT" && alive;
  const canQuick =
    phase === "QUICK_NIGHT" &&
    alive &&
    myRole &&
    myRole !== "CIVILIAN";

  const actionLocked =
    !!priv?.actedThisPhase &&
    (canGuard || canDetective || canDoctor || canVote);
  const killerConfirmed = !!priv?.killerConfirmed;

  const selecting =
    (canGuard || canKiller || canDetective || canVote || isKnightChallenger) &&
    alive &&
    !actionLocked &&
    !killerConfirmed;

  useEffect(() => {
    setSelected(null);
    setCenterIdx(null);
  }, [room.phase]);

  // Keep killer seat highlight in sync with server selection
  useEffect(() => {
    if (room.phase === "NIGHT_KILLER" && priv?.myKillerTarget != null) {
      setSelected(priv.myKillerTarget);
    }
  }, [room.phase, priv?.myKillerTarget]);

  const onSeatTap = (seat: number) => {
    if (!selecting) return;

    if (canKiller) {
      if (selected === seat) {
        setSelected(null);
        send({
          type: "NIGHT_ACTION",
          payload: { action: "KILLER_SELECT", targetSeat: null },
        });
      } else {
        setSelected(seat);
        send({
          type: "NIGHT_ACTION",
          payload: { action: "KILLER_SELECT", targetSeat: seat },
        });
      }
      return;
    }

    // Toggle select for guard / detective / vote / knight
    setSelected((prev) => (prev === seat ? null : seat));
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col px-3 pb-28 pt-3 fade-in">
      {/* Top bar */}
      <header className="mb-3 flex items-center gap-2">
        <span className="rounded-lg bg-elevated px-2 py-1 text-sm font-bold">
          #{you.seat}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-mute">
          {phaseLabel(lang, phase, room.dayNumber, room.nightNumber)}
        </span>
        <PrivacyEye lang={lang} priv={priv} />
        <LangToggle
          lang={lang}
          onChange={(l) => {
            onLang(l);
            send({ type: "SET_LANG", lang: l });
          }}
        />
      </header>

      {/* Status banners */}
      {phase === "ROLE_REVEAL" && priv && (
        <RoleRevealPeek lang={lang} priv={priv} />
      )}

      {phase === "DAY_ANNOUNCE" && (
        <div className="mb-3 rounded-xl border border-white/10 bg-elevated p-3 text-sm">
          {room.lastDeaths.length === 0
            ? t(lang, "peaceful")
            : lineForCue("death_announce", lang, {
                deaths: room.lastDeaths,
                players: room.players,
              })}
        </div>
      )}

      {priv?.investigateResult && phase === "NIGHT_DETECTIVE" && (
        <div
          className={`mb-3 rounded-xl p-3 text-center text-sm font-semibold ${
            priv.investigateResult === "EVIL"
              ? "bg-crimson/15 text-crimson"
              : "bg-slateblue/15 text-slateblue"
          }`}
        >
          {priv.investigateResult === "EVIL"
            ? t(lang, "resultEvil")
            : t(lang, "resultGood")}
        </div>
      )}

      {canDoctor && (
        <div className="mb-3 rounded-xl border border-white/10 bg-elevated p-3 text-sm">
          <p>
            {t(lang, "killerTarget")}:{" "}
            {priv?.killerTargetSeat != null
              ? `#${priv.killerTargetSeat}`
              : "—"}
          </p>
          <p className="text-mute">
            {t(lang, "healLeft")}: {priv?.healCharges ?? 0}
          </p>
        </div>
      )}

      {priv?.evilTeammates && priv.evilTeammates.length > 0 && canKiller && (
        <div className="mb-3 text-xs text-crimson">
          {t(lang, "teammates")}:{" "}
          {priv.evilTeammates.map((e) => `#${e.seat}`).join(", ")}
        </div>
      )}

      {phase === "GAME_OVER" && (
        <div className="mb-4 rounded-xl border border-white/10 bg-elevated p-5 text-center">
          <p className="text-xs uppercase tracking-wider text-mute">
            {t(lang, "gameOver")}
          </p>
          <p
            className={`mt-2 text-2xl font-black ${
              room.winner === "EVIL" ? "text-crimson" : "text-slateblue"
            }`}
          >
            {room.winner === "EVIL" ? t(lang, "evilWins") : t(lang, "goodWins")}
          </p>
          {room.winReason && (
            <p className="mt-2 text-xs text-mute">
              {winReasonLabel(lang, room.winReason)}
            </p>
          )}
        </div>
      )}

      {/* Seat arena */}
      {(canKiller || canGuard || canDetective || canVote) && !actionLocked && (
        <p className="mb-2 text-center text-xs text-mute">
          {t(lang, "selectTarget")}
          {selected != null ? ` · ${t(lang, "tapAgainClear")}` : ""}
        </p>
      )}
      <SeatGrid
        lang={lang}
        players={room.players}
        playerCount={room.playerCount}
        selectedSeat={selected}
        onSelect={selecting ? onSeatTap : undefined}
        killerVotes={canKiller ? priv?.killerVotes : undefined}
        highlightSeats={room.lastDeaths}
        youSeat={you.seat}
        disabled={!selecting}
      />

      {/* Quick center cards */}
      {canQuick && (
        <div className="mt-4 rounded-xl border border-white/10 bg-elevated p-3">
          <p className="mb-2 text-xs uppercase tracking-wider text-mute">
            {t(lang, "centerCards")}
          </p>
          <div className="mb-3 flex gap-2">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => setCenterIdx(i)}
                className={`h-16 flex-1 rounded-lg border text-sm font-bold ${
                  centerIdx === i
                    ? "border-crimson bg-crimson/20"
                    : "border-white/10 bg-ink"
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
          {priv?.centerPeek && (
            <p className="mb-2 text-sm text-slateblue">
              #{priv.centerPeek.index + 1}: {roleName(lang, priv.centerPeek.role_id)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={centerIdx == null}
              className="rounded-lg bg-slateblue px-3 py-2 text-xs font-semibold disabled:opacity-40"
              onClick={() =>
                centerIdx != null &&
                send({
                  type: "QUICK_ACTION",
                  payload: { action: "PEEK_CENTER", centerIndex: centerIdx },
                })
              }
            >
              {t(lang, "peekCenter")}
            </button>
            <button
              type="button"
              disabled={centerIdx == null}
              className="rounded-lg bg-crimson px-3 py-2 text-xs font-semibold disabled:opacity-40"
              onClick={() =>
                centerIdx != null &&
                send({
                  type: "QUICK_ACTION",
                  payload: { action: "SWAP_CENTER", centerIndex: centerIdx },
                })
              }
            >
              {t(lang, "swapCenter")}
            </button>
            <button
              type="button"
              className="rounded-lg border border-white/15 px-3 py-2 text-xs"
              onClick={() =>
                send({ type: "QUICK_ACTION", payload: { action: "SKIP" } })
              }
            >
              {t(lang, "skipAction")}
            </button>
          </div>
        </div>
      )}

      {/* Action dock */}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {canGuard && (
          <button
            type="button"
            disabled={
              actionLocked ||
              selected == null ||
              selected === priv?.lastGuardSeat
            }
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-40 ${
              actionLocked
                ? "border border-slateblue/50 bg-slateblue/20 text-slateblue"
                : "bg-slateblue"
            }`}
            onClick={() =>
              selected != null &&
              send({
                type: "NIGHT_ACTION",
                payload: { action: "GUARD_PROTECT", targetSeat: selected },
              })
            }
          >
            {actionLocked ? t(lang, "confirmed") : t(lang, "protect")}
          </button>
        )}

        {canKiller && (
          <>
            {!killerConfirmed ? (
              <button
                type="button"
                disabled={selected == null}
                className="rounded-xl bg-crimson px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
                onClick={() =>
                  send({
                    type: "NIGHT_ACTION",
                    payload: { action: "KILLER_CONFIRM" },
                  })
                }
              >
                {t(lang, "confirmTarget")}
                {selected != null ? ` #${selected}` : ""}
              </button>
            ) : (
              <button
                type="button"
                className="rounded-xl border border-crimson/60 bg-crimson/15 px-4 py-2.5 text-sm font-semibold text-crimson"
                onClick={() =>
                  send({
                    type: "NIGHT_ACTION",
                    payload: { action: "KILLER_UNCONFIRM" },
                  })
                }
              >
                {t(lang, "unconfirmTarget")}
                {selected != null ? ` #${selected}` : ""}
              </button>
            )}
            {killerConfirmed && (
              <p className="w-full text-center text-xs text-mute">
                {t(lang, "waitingTeammates")}
              </p>
            )}
          </>
        )}

        {canDoctor && !actionLocked && (
          <>
            <button
              type="button"
              disabled={(priv?.healCharges ?? 0) <= 0}
              className="rounded-xl bg-slateblue px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
              onClick={() =>
                send({
                  type: "NIGHT_ACTION",
                  payload: { action: "DOCTOR_HEAL", useHeal: true },
                })
              }
            >
              {t(lang, "useHeal")}
            </button>
            <button
              type="button"
              className="rounded-xl border border-white/20 px-4 py-2.5 text-sm"
              onClick={() =>
                send({
                  type: "NIGHT_ACTION",
                  payload: { action: "DOCTOR_HEAL", useHeal: false },
                })
              }
            >
              {t(lang, "skipHeal")}
            </button>
          </>
        )}
        {canDoctor && actionLocked && (
          <span className="rounded-xl border border-slateblue/50 bg-slateblue/20 px-4 py-2.5 text-sm font-semibold text-slateblue">
            {t(lang, "confirmed")}
          </span>
        )}

        {canDetective && (
          <button
            type="button"
            disabled={
              actionLocked || selected == null || selected === you.seat
            }
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-40 ${
              actionLocked
                ? "border border-slateblue/50 bg-slateblue/20 text-slateblue"
                : "bg-slateblue"
            }`}
            onClick={() =>
              selected != null &&
              send({
                type: "NIGHT_ACTION",
                payload: { action: "DETECTIVE_INSPECT", targetSeat: selected },
              })
            }
          >
            {actionLocked
              ? t(lang, "confirmed")
              : `${t(lang, "investigate")}${selected != null ? ` #${selected}` : ""}`}
          </button>
        )}

        {canVote && (
          <>
            {!actionLocked ? (
              <>
                <button
                  type="button"
                  disabled={selected == null}
                  className="rounded-xl bg-crimson px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
                  onClick={() =>
                    selected != null &&
                    send({ type: "CAST_VOTE", targetSeat: selected })
                  }
                >
                  {t(lang, "castVote")}
                  {selected != null ? ` #${selected}` : ""}
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-white/20 px-4 py-2.5 text-sm"
                  onClick={() =>
                    send({ type: "CAST_VOTE", targetSeat: null })
                  }
                >
                  {t(lang, "skipVote")}
                </button>
              </>
            ) : (
              <span className="rounded-xl border border-crimson/50 bg-crimson/15 px-4 py-2.5 text-sm font-semibold text-crimson">
                {t(lang, "voted")}
                {selected != null ? ` #${selected}` : ""}
              </span>
            )}
          </>
        )}

        {canKnightReveal && (
          <button
            type="button"
            className="fixed bottom-24 right-4 z-20 rounded-full bg-slateblue px-4 py-3 text-sm font-bold shadow-lg shadow-slateblue/30"
            onClick={() => send({ type: "KNIGHT_REVEAL" })}
          >
            {t(lang, "revealBadge")}
          </button>
        )}

        {isKnightChallenger && (
          <button
            type="button"
            disabled={selected == null}
            className="rounded-xl bg-slateblue px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
            onClick={() =>
              selected != null &&
              send({ type: "KNIGHT_DUEL_TARGET", targetSeat: selected })
            }
          >
            {t(lang, "duelPick")}
            {selected != null ? ` #${selected}` : ""}
          </button>
        )}
      </div>

      {phase === "DAY_VOTE_RESULT" && (
        <div className="mt-3 rounded-xl border border-white/10 bg-elevated p-3 text-center text-sm">
          {room.lastEliminated != null
            ? lineForCue("vote_eliminated", lang, {
                eliminated: room.lastEliminated,
                players: room.players,
              })
            : lineForCue("vote_nobody", lang)}
        </div>
      )}

      {/* Host bottom bar */}
      {isHost && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/10 bg-ink/95 px-3 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-lg gap-2">
            <button
              type="button"
              className="flex-1 rounded-lg bg-chalk py-2.5 text-xs font-bold text-ink"
              onClick={() => send({ type: "NEXT_PHASE" })}
            >
              {t(lang, "nextPhase")} ➔
            </button>
            <button
              type="button"
              className="rounded-lg border border-crimson/50 px-3 py-2.5 text-xs font-semibold text-crimson"
              onClick={() => setConfirmEnd(true)}
            >
              {t(lang, "endGame")}
            </button>
          </div>
        </div>
      )}

      {confirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-elevated p-5 text-center">
            <p className="text-sm font-semibold">{t(lang, "endGameConfirm")}</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-white/15 py-2.5 text-xs font-semibold"
                onClick={() => setConfirmEnd(false)}
              >
                {t(lang, "endGameCancel")}
              </button>
              <button
                type="button"
                className="flex-1 rounded-lg bg-crimson py-2.5 text-xs font-bold text-white"
                onClick={() => {
                  setConfirmEnd(false);
                  send({ type: "END_GAME" });
                  onLeaveHome?.();
                }}
              >
                {t(lang, "endGameConfirmYes")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
