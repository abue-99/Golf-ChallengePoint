"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formatTestValue,
  testOf,
  testTrend,
  type Profile,
  type ProfileStats,
  type Rating,
} from "@/lib/rtk";

/** Key figures of the profile: [field, label, unit, higher is better]. */
export const STAT_ROWS: [keyof ProfileStats, string, string, boolean][] = [
  ["rounds", "Rounds entered", "", true],
  ["avgScore18", "Scoring average (18 holes)", "", false],
  ["toParPer18", "To par per 18", "", false],
  ["birdiesPer18", "Birdies per round", "", true],
  ["birdieRangePct", "Putts holed 2–4 m", "%", true],
  ["fairwayPct", "Fairways hit", "%", true],
  ["girPct", "Greens in regulation", "%", true],
  ["upDownShortPct", "Up & down within 30 m", "%", true],
  ["upDownMidPct", "Up & down 30–70 m", "%", true],
  ["upDownPct", "Up & down (all)", "%", true],
  ["puttsPer18", "Putts per round", "", false],
  ["puttsPerGir", "Putts per GIR", "", false],
  ["sandSavePct", "Sand saves", "%", true],
];

export function TrendIcon({
  trend,
  className,
}: {
  trend: Rating["trend"] | "flat";
  className?: string;
}) {
  if (trend === "up")
    return (
      <ArrowUpRight
        className={cn("h-4 w-4 text-emerald-600", className)}
        aria-label="improving"
      />
    );
  if (trend === "down")
    return (
      <ArrowDownRight
        className={cn("h-4 w-4 text-rose-600", className)}
        aria-label="declining"
      />
    );
  if (trend === "flat")
    return (
      <ArrowRight
        className={cn("h-4 w-4 text-slate-400", className)}
        aria-label="steady"
      />
    );
  return null;
}

function statTrend(
  current: number | null,
  previous: number | null,
  higherIsBetter: boolean,
) {
  if (current === null || previous === null || current === previous)
    return "flat" as const;
  return current > previous === higherIsBetter
    ? ("up" as const)
    : ("down" as const);
}

const show = (value: number | null, unit: string) =>
  value === null ? "–" : `${value}${unit}`;

/** Table: this period vs. the period before (rounds and tests). */
export function ProfileFigures({
  profile,
  print = false,
}: {
  profile: Profile;
  print?: boolean;
}) {
  const rows = STAT_ROWS.filter(
    ([key]) =>
      profile.stats.current[key] !== null ||
      profile.stats.previous[key] !== null,
  );
  const tests = Object.entries(profile.tests).filter(([key]) => testOf(key));
  const cell = print ? "py-1" : "py-1.5";
  return (
    <div className="space-y-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
            <th className="font-semibold">Rounds</th>
            <th className="w-24 text-right font-semibold">This period</th>
            <th className="w-24 text-right font-semibold">Before</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map(([key, label, unit, higher]) => (
            <tr key={key}>
              <td className={cn(cell, "text-slate-700")}>{label}</td>
              <td
                className={cn(
                  cell,
                  "text-right font-bold tabular-nums text-slate-900",
                )}
              >
                {show(profile.stats.current[key], unit)}
              </td>
              <td
                className={cn(cell, "text-right tabular-nums text-slate-500")}
              >
                {show(profile.stats.previous[key], unit)}
              </td>
              <td className={cn(cell, "pl-2")}>
                {key === "rounds" ? null : (
                  <TrendIcon
                    trend={statTrend(
                      profile.stats.current[key],
                      profile.stats.previous[key],
                      higher,
                    )}
                  />
                )}
              </td>
            </tr>
          ))}
          {rows.length <= 1 && profile.stats.current.rounds === 0 ? (
            <tr>
              <td colSpan={4} className="py-2 text-xs text-slate-500">
                No rounds entered in these periods.
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>

      {tests.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
              <th className="font-semibold">Tests</th>
              <th className="w-24 text-right font-semibold">This period</th>
              <th className="w-24 text-right font-semibold">Before</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tests.map(([key, value]) => (
              <tr key={key}>
                <td className={cn(cell, "text-slate-700")}>
                  {testOf(key)?.name}
                </td>
                <td
                  className={cn(
                    cell,
                    "text-right font-bold tabular-nums text-slate-900",
                  )}
                >
                  {formatTestValue(key, value.current)}
                </td>
                <td
                  className={cn(cell, "text-right tabular-nums text-slate-500")}
                >
                  {formatTestValue(key, value.previous)}
                </td>
                <td className={cn(cell, "pl-2")}>
                  <TrendIcon
                    trend={testTrend(key, value.current, value.previous)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

/** −3 … +3 as a small scale (read-only). */
export function RatingScale({ value }: { value: number | null }) {
  return (
    <span
      className="inline-flex gap-0.5"
      aria-label={value === null ? "not rated" : `rating ${value}`}
    >
      {[-3, -2, -1, 0, 1, 2, 3].map((step) => (
        <span
          key={step}
          className={cn(
            "h-3 w-3 rounded-sm border",
            value === step
              ? step < 0
                ? "border-rose-500 bg-rose-500"
                : step > 0
                  ? "border-emerald-500 bg-emerald-500"
                  : "border-slate-500 bg-slate-500"
              : step === 0
                ? "border-slate-300 bg-slate-100"
                : "border-slate-200 bg-white",
          )}
        />
      ))}
    </span>
  );
}
