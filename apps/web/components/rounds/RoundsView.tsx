"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Flag, Loader2, Plus, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import {
  formatDay,
  roundsApi,
  SCORING_FIELDS,
  toParLabel,
  type Round,
  type RoundsData,
  type RoundSummary,
} from "@/lib/rounds";
import { Sheet } from "@/components/game/bits";
import RoundForm from "./RoundForm";

type Range = "last5" | "last20" | "all";

/**
 * Round statistics of a player. Players see their own (`/rounds`), coaches a
 * player's (`/rounds?player=<id>`); linked coaches may also enter rounds.
 */
export default function RoundsView() {
  const router = useRouter();
  const params = useSearchParams();
  const playerId = params.get("player");
  const newFor = params.get("tournament");
  const newRound = params.get("new") === "1";
  const [data, setData] = useState<RoundsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<Range>("last5");
  const [editing, setEditing] = useState<Round | "new" | null>(null);
  const [tournamentId, setTournamentId] = useState<string | null>(newFor);
  const [open, setOpen] = useState<Round | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await roundsApi.list(playerId));
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Rounds could not be loaded",
      );
    }
  }, [playerId]);

  useEffect(() => {
    let active = true;
    roundsApi
      .list(playerId)
      .then((result) => {
        if (!active) return;
        setData(result);
        // ?tournament=<id> (or ?new=1) opens the form once.
        if ((newFor || newRound) && result.canEdit) {
          if (newFor) setTournamentId(newFor);
          setEditing("new");
          const next = new URLSearchParams(window.location.search);
          next.delete("tournament");
          next.delete("new");
          router.replace(`/rounds${next.toString() ? `?${next}` : ""}`, {
            scroll: false,
          });
        }
      })
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Rounds could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [playerId, newFor, newRound, router]);

  const isCoach = data?.viewerRole === "COACH";

  if (error && !data) {
    return (
      <div className="mx-auto max-w-lg space-y-3">
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </p>
        {!playerId ? null : (
          <Link
            href="/coach"
            className="text-sm font-semibold text-emerald-700"
          >
            ← Back to Coach home
          </Link>
        )}
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto h-[420px] max-w-lg animate-pulse rounded-3xl bg-slate-200" />
    );
  }

  const summary = data.summary[range];

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black text-slate-900">
            {isCoach ? `${personName(data.player)} · Rounds` : "My rounds"}
          </h1>
          <p className="text-xs text-slate-500">
            {data.rounds.length} round{data.rounds.length === 1 ? "" : "s"}{" "}
            entered
          </p>
        </div>
        {data.canEdit ? (
          <button
            type="button"
            onClick={() => {
              setTournamentId(null);
              setEditing("new");
            }}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add round
          </button>
        ) : null}
      </header>

      {data.canEdit && data.openTournaments.length > 0 ? (
        <section className="space-y-2 rounded-3xl bg-amber-50 p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Trophy className="h-4 w-4" /> Enter your tournament result
          </p>
          <div className="flex flex-wrap gap-2">
            {data.openTournaments.map((tournament) => (
              <button
                key={tournament.id}
                type="button"
                onClick={() => {
                  setTournamentId(tournament.id);
                  setEditing("new");
                }}
                className="min-h-11 rounded-full bg-white px-4 text-left text-sm font-semibold text-amber-900 shadow-sm"
              >
                {tournament.title}
                <span className="ml-1.5 text-xs font-normal text-amber-700">
                  {new Date(tournament.startTime).toLocaleDateString(
                    undefined,
                    {
                      day: "numeric",
                      month: "short",
                    },
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {data.rounds.length === 0 ? (
        <section className="rounded-3xl bg-white p-6 text-center shadow-sm">
          <Flag className="mx-auto h-10 w-10 text-emerald-600" />
          <p className="mt-2 font-bold text-slate-900">No rounds yet</p>
          <p className="mt-1 text-sm text-slate-500">
            {isCoach
              ? "When rounds are entered, averages and trends show up here."
              : "Enter your score, fairways, greens and putts after a round – your coach sees where you lose shots."}
          </p>
        </section>
      ) : (
        <>
          <div className="flex rounded-2xl bg-slate-200/70 p-1">
            {(
              [
                ["last5", "Last 5"],
                ["last20", "Last 20"],
                ["all", "All"],
              ] as [Range, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRange(key)}
                className={cn(
                  "min-h-11 flex-1 rounded-xl text-sm font-bold",
                  range === key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <SummaryGrid summary={summary} />
          <TrendChart rounds={data.rounds} />
          <section className="space-y-2">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              Rounds
            </h2>
            <ul className="space-y-2">
              {data.rounds.map((round) => (
                <li key={round.id}>
                  <RoundRow round={round} onOpen={() => setOpen(round)} />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {editing ? (
        <RoundForm
          playerId={isCoach ? data.player.id : null}
          round={editing === "new" ? null : editing}
          tournaments={data.openTournaments}
          presetTournamentId={editing === "new" ? tournamentId : null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setOpen(null);
            void load();
          }}
        />
      ) : null}
      {open ? (
        <RoundDetail
          round={open}
          canEdit={data.canEdit}
          onClose={() => setOpen(null)}
          onEdit={() => {
            setEditing(open);
          }}
          onDeleted={() => {
            setOpen(null);
            void load();
          }}
        />
      ) : null}
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number | null;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl bg-white p-3 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-0.5 text-xl font-black text-slate-900">{value ?? "–"}</p>
      {hint ? <p className="text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

function signed(value: number | null) {
  if (value === null) return null;
  return value > 0 ? `+${value}` : String(value);
}

function SummaryGrid({ summary }: { summary: RoundSummary }) {
  const pct = (value: number | null) => (value === null ? null : `${value}%`);
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Tile
        label="Avg score"
        value={summary.avgScore18 ?? summary.avgScore9}
        hint={
          summary.avgScore18 !== null
            ? "18 holes"
            : summary.avgScore9 !== null
              ? "9 holes"
              : undefined
        }
      />
      <Tile
        label="To par"
        value={signed(summary.toParPer18)}
        hint="per 18 holes"
      />
      <Tile label="Best 18" value={summary.bestScore18} />
      <Tile label="Fairways" value={pct(summary.fairwayPct)} />
      <Tile label="Greens (GIR)" value={pct(summary.girPct)} />
      <Tile label="Putts" value={summary.puttsPer18} hint="per 18 holes" />
      <Tile label="Putts / GIR" value={summary.puttsPerGir} />
      <Tile label="Up & down" value={pct(summary.upDownPct)} />
      <Tile label="Sand saves" value={pct(summary.sandSavePct)} />
      <Tile label="Up & down <30 m" value={pct(summary.upDownShortPct)} />
      <Tile label="Up & down 30–70 m" value={pct(summary.upDownMidPct)} />
      <Tile
        label="Holed 2–4 m"
        value={pct(summary.birdieRangePct)}
        hint="birdie range"
      />
      <Tile label="Birdies" value={summary.birdiesPer18} hint="per 18 holes" />
      <Tile label="Doubles+" value={summary.doublesPer18} hint="per 18 holes" />
      <Tile
        label="3-putts"
        value={summary.threePuttsPer18}
        hint="per 18 holes"
      />
    </div>
  );
}

/** Score to par per round (oldest left), up to 20 rounds. */
function TrendChart({ rounds }: { rounds: Round[] }) {
  const points = useMemo(
    () =>
      rounds
        .filter((round) => round.par !== null)
        .slice(0, 20)
        .reverse()
        .map((round) => ({
          id: round.id,
          value: ((round.score - (round.par ?? 0)) * 18) / round.holes,
          label: toParLabel(round.score, round.par) ?? "",
          day: round.playedOn,
        })),
    [rounds],
  );
  if (points.length < 2) return null;
  const width = 600;
  const height = 160;
  const pad = 24;
  const values = points.map((point) => point.value);
  const min = Math.min(0, ...values);
  const max = Math.max(...values, 1);
  const x = (index: number) =>
    pad + (index * (width - 2 * pad)) / (points.length - 1);
  const y = (value: number) =>
    pad + ((max - value) * (height - 2 * pad)) / (max - min || 1);
  const path = points
    .map((point, index) => `${index ? "L" : "M"}${x(index)},${y(point.value)}`)
    .join(" ");
  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
        Score to par (per 18 holes)
      </p>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 h-40 w-full"
        role="img"
        aria-label="Score to par trend"
      >
        <line
          x1={pad}
          x2={width - pad}
          y1={y(0)}
          y2={y(0)}
          stroke="#cbd5e1"
          strokeDasharray="4 4"
        />
        <text x={4} y={y(0) + 4} fontSize="11" fill="#94a3b8">
          E
        </text>
        <path
          d={path}
          fill="none"
          stroke="#059669"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {points.map((point, index) => (
          <g key={point.id}>
            <circle cx={x(index)} cy={y(point.value)} r={5} fill="#059669" />
            {points.length <= 12 ? (
              <text
                x={x(index)}
                y={y(point.value) - 9}
                fontSize="11"
                textAnchor="middle"
                fill="#334155"
              >
                {point.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </section>
  );
}

function RoundRow({ round, onOpen }: { round: Round; onOpen: () => void }) {
  const toPar = toParLabel(round.score, round.par);
  const bits = [
    round.fairwaysHit !== null && round.fairwaysTotal
      ? `FW ${round.fairwaysHit}/${round.fairwaysTotal}`
      : null,
    round.greensInReg !== null ? `GIR ${round.greensInReg}` : null,
    round.putts !== null ? `${round.putts} putts` : null,
  ].filter(Boolean);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-sm"
    >
      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-emerald-50">
        <span className="text-lg font-black leading-none text-emerald-800">
          {round.score}
        </span>
        {toPar ? (
          <span className="text-[11px] font-bold text-emerald-700">
            {toPar}
          </span>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-bold text-slate-900">
          {round.kind === "TOURNAMENT" ? (
            <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          ) : null}
          <span className="truncate">
            {round.tournament?.title ??
              round.course ??
              (round.kind === "TOURNAMENT" ? "Tournament" : "Round")}
          </span>
        </p>
        <p className="truncate text-xs text-slate-500">
          {formatDay(round.playedOn)} · {round.holes} holes
          {bits.length ? ` · ${bits.join(" · ")}` : ""}
        </p>
      </div>
    </button>
  );
}

function Line({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-900">{value}</span>
    </div>
  );
}

function RoundDetail({
  round,
  canEdit,
  onClose,
  onEdit,
  onDeleted,
}: {
  round: Round;
  canEdit: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toPar = toParLabel(round.score, round.par);
  const of = (part: number | null, whole: number | null) =>
    part === null
      ? null
      : whole
        ? `${part} / ${whole} (${Math.round((part / whole) * 100)}%)`
        : String(part);
  const scoring = SCORING_FIELDS.filter((field) => round[field.key] !== null);
  const scoringTotal = scoring.reduce(
    (sum, field) => sum + (round[field.key] ?? 0),
    0,
  );

  async function remove() {
    setDeleting(true);
    try {
      await roundsApi.remove(round.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
      setDeleting(false);
    }
  }

  return (
    <Sheet
      title={round.tournament?.title ?? round.course ?? "Round"}
      onClose={onClose}
      footer={
        canEdit ? (
          confirm ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirm(false)}
                className="min-h-12 flex-1 rounded-2xl bg-slate-100 font-bold text-slate-700"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => void remove()}
                disabled={deleting}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-600 font-bold text-white"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{" "}
                Delete round
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirm(true)}
                className="min-h-12 rounded-2xl px-4 font-bold text-rose-700"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={onEdit}
                className="min-h-12 flex-1 rounded-2xl bg-emerald-600 font-bold text-white"
              >
                Edit round
              </button>
            </div>
          )
        ) : null
      }
    >
      <div className="flex items-center gap-4 pb-3">
        <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-emerald-600 text-white">
          <span className="text-3xl font-black leading-none">
            {round.score}
          </span>
          {toPar ? <span className="text-sm font-bold">{toPar}</span> : null}
        </div>
        <div className="text-sm text-slate-600">
          <p className="font-semibold text-slate-900">
            {formatDay(round.playedOn)}
          </p>
          <p>
            {round.holes} holes{round.par ? ` · Par ${round.par}` : ""}
          </p>
          {round.course && round.tournament ? <p>{round.course}</p> : null}
          <p className="text-xs text-slate-400">
            Entered by {personName(round.enteredBy)}
          </p>
        </div>
      </div>
      {scoring.length ? (
        <div className="mb-3">
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
            {scoring.map((field) => (
              <div
                key={field.key}
                className={field.color}
                style={{
                  width: `${((round[field.key] ?? 0) / round.holes) * 100}%`,
                }}
              />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
            {scoring.map((field) => (
              <span key={field.key} className="flex items-center gap-1">
                <span className={cn("h-2 w-2 rounded-full", field.color)} />
                {round[field.key]} {field.short}
              </span>
            ))}
            {scoringTotal < round.holes ? (
              <span className="text-slate-400">
                ({round.holes - scoringTotal} not counted)
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="divide-y divide-slate-100">
        <Line
          label="Fairways hit"
          value={of(round.fairwaysHit, round.fairwaysTotal)}
        />
        <Line
          label="Greens in regulation"
          value={of(round.greensInReg, round.holes)}
        />
        <Line label="Putts" value={round.putts} />
        <Line label="Putts on GIR holes" value={round.puttsOnGir} />
        <Line label="One-putts" value={round.onePutts} />
        <Line label="Three-putts" value={round.threePutts} />
        <Line
          label="Up & down"
          value={of(round.upDownSaves, round.upDownAttempts)}
        />
        <Line
          label="Up & down within 30 m"
          value={of(round.upDownShortSaves, round.upDownShortAttempts)}
        />
        <Line
          label="Up & down 30–70 m"
          value={of(round.upDownMidSaves, round.upDownMidAttempts)}
        />
        <Line
          label="Sand saves"
          value={of(round.sandSaves, round.sandAttempts)}
        />
        <Line
          label="Holed from 2–4 m"
          value={of(round.birdieRangeHoled, round.birdieRangePutts)}
        />
        <Line label="Penalty strokes" value={round.penalties} />
        <Line label="Conditions" value={round.conditions} />
        <Line
          label="Temperature"
          value={
            round.temperatureC !== null ? `${round.temperatureC} °C` : null
          }
        />
      </div>
      {round.notes ? (
        <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
          {round.notes}
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-rose-700">{error}</p> : null}
    </Sheet>
  );
}
