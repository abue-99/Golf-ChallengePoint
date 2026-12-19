"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Gauge, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABEL,
  rtkApi,
  STAGES,
  TRAINING_TYPE_INFO,
  TRAINING_TYPES,
  type Overview,
} from "@/lib/rtk";

const WEEK_OPTIONS = [4, 8, 12] as const;

/** One bar: actual (filled) against target (marker). */
function TargetBar({
  label,
  actual,
  target,
  unit,
}: {
  label: string;
  actual: number;
  target: number | null;
  unit: string;
}) {
  const max = Math.max(actual, target ?? 0, 1) * 1.15;
  const ratio = target ? actual / target : null;
  const tone =
    ratio === null
      ? "bg-sky-500"
      : ratio >= 0.85 && ratio <= 1.15
        ? "bg-emerald-500"
        : ratio > 1.15
          ? "bg-amber-500"
          : "bg-sky-400";
  return (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="tabular-nums text-slate-500">
          <span className="font-bold text-slate-900">
            {actual}
            {unit}
          </span>
          {target !== null ? ` / ${target}${unit}` : ""}
        </span>
      </div>
      <div className="relative mt-1 h-2.5 rounded-full bg-slate-100">
        <div
          className={cn("h-full rounded-full", tone)}
          style={{ width: `${Math.min(100, (actual / max) * 100)}%` }}
        />
        {target !== null ? (
          <div
            className="absolute -top-0.5 h-3.5 w-0.5 rounded bg-slate-800"
            style={{ left: `${(target / max) * 100}%` }}
            title={`Target ${target}${unit}`}
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * DGV development stage of a player with actual vs. target: hours per week
 * (golf / athletics / mental), training type shares and the share of
 * competition days. Linked coaches can change the stage.
 */
export default function DevelopmentCard({
  playerId,
  compact = false,
}: {
  /** Omit for the signed-in player. */
  playerId?: string;
  /** Hides the links to tests and profiles. */
  compact?: boolean;
}) {
  const [weeks, setWeeks] = useState<number>(4);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    rtkApi
      .overview(playerId, weeks)
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof Error ? err.message : "Could not load");
      });
    return () => {
      active = false;
    };
  }, [playerId, weeks]);

  async function changeStage(stage: string) {
    if (!data) return;
    setSaving(true);
    try {
      await rtkApi.setStage(data.player.id, stage || null);
      setData(await rtkApi.overview(playerId, weeks));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (error && !data) {
    return (
      <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{error}</p>
    );
  }
  if (!data) {
    return <div className="h-40 animate-pulse rounded-xl bg-slate-100" />;
  }

  const stage = STAGES.find((entry) => entry.key === data.stage) ?? null;
  const target = data.target;
  const query = playerId ? `?player=${encodeURIComponent(playerId)}` : "";

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-2">
        <Gauge className="h-4 w-4 text-[var(--golf-primary)]" />
        {data.canEditStage ? (
          <select
            value={data.stage ?? ""}
            disabled={saving}
            onChange={(e) => void changeStage(e.target.value)}
            className="min-h-9 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800"
            aria-label="Development stage"
          >
            <option value="">No stage set</option>
            {STAGES.map((entry) => (
              <option key={entry.key} value={entry.key}>
                {entry.key} · {entry.name} ({entry.ages})
              </option>
            ))}
          </select>
        ) : (
          <span className="flex-1 text-sm font-semibold text-slate-800">
            {stage
              ? `${stage.key} · ${stage.name}`
              : "No development stage set yet"}
          </span>
        )}
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
        ) : null}
      </div>

      <div className="flex items-center gap-1">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Last
        </span>
        {WEEK_OPTIONS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setWeeks(option)}
            aria-pressed={weeks === option}
            className={cn(
              "min-h-8 rounded-full px-3 text-xs font-semibold",
              weeks === option
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600",
            )}
          >
            {option} weeks
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Hours per week {target ? "· actual / target" : ""}
        </p>
        {(Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map(
          (key) => (
            <TargetBar
              key={key}
              label={CATEGORY_LABEL[key]}
              actual={data.actual.hours[key]}
              target={target ? target.hours[key] : null}
              unit=" h"
            />
          ),
        )}
      </div>

      {
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Training types (golf)
          </p>
          {data.actual.typedHours > 0 ? (
            <div className="grid grid-cols-5 gap-1 text-center">
              {TRAINING_TYPES.map((type) => (
                <div key={type} className="rounded-lg bg-slate-50 px-1 py-1.5">
                  <span className="flex items-center justify-center gap-1 text-[11px] font-bold text-slate-700">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        TRAINING_TYPE_INFO[type].color,
                      )}
                    />
                    {type}
                  </span>
                  <span className="block text-sm font-black tabular-nums text-slate-900">
                    {data.actual.trainingShares[type]}%
                  </span>
                  {target ? (
                    <span className="block text-[10px] tabular-nums text-slate-500">
                      target {target.trainingShares[type]}%
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No lessons with a training type in this period yet.
            </p>
          )}
          {data.actual.openHours > 0 ? (
            <p className="text-[11px] text-slate-500">
              {data.actual.openHours} h/week without a training type (team
              trainings or lessons without structure).
            </p>
          ) : null}
        </div>
      }

      <TargetBar
        label={`Competition days (${data.actual.competitionDays} of ${data.actual.trainingDays + data.actual.competitionDays})`}
        actual={data.actual.competitionShare}
        target={target ? target.competitionShare : null}
        unit="%"
      />

      {compact ? null : (
        <div className="grid grid-cols-2 gap-2">
          <Link
            href={`/tests${query}`}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[var(--golf-primary)]"
          >
            <ClipboardList className="h-4 w-4" /> Tests
          </Link>
          <Link
            href={`/profiles${query}`}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:border-[var(--golf-primary)]"
          >
            <Gauge className="h-4 w-4" /> Competence profile
          </Link>
        </div>
      )}
    </div>
  );
}
