"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { personName } from "@/lib/game";
import { formatDay } from "@/lib/rounds";
import {
  CRITERIA_GROUPS,
  PROFILE_CRITERIA,
  rtkApi,
  STAGES,
  type Profile,
} from "@/lib/rtk";
import { ProfileFigures, RatingScale, TrendIcon } from "./profile-parts";

/**
 * Print layout of a competence profile (A4). "Save as PDF" in the print
 * dialog gives the PDF for parents, federation or club.
 */
export default function ProfilePrint({ id }: { id: string }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    rtkApi
      .profile(id)
      .then((result) => {
        if (!active) return;
        setProfile(result);
        // Let the browser lay out the page before the dialog opens.
        window.setTimeout(() => window.print(), 400);
      })
      .catch(
        (err: unknown) =>
          active &&
          setError(err instanceof Error ? err.message : "Could not load"),
      );
    return () => {
      active = false;
    };
  }, [id]);

  if (error) return <p className="p-8 text-sm text-rose-700">{error}</p>;
  if (!profile) return <p className="p-8 text-sm text-slate-500">Loading …</p>;

  const stage = STAGES.find(
    (entry) => entry.key === profile.player.developmentStage,
  );

  return (
    <div className="mx-auto max-w-[190mm] bg-white p-6 text-slate-900 print:p-0">
      <style>{`@page { size: A4; margin: 14mm; } @media print { .no-print { display: none !important; } section { break-inside: avoid; } }`}</style>
      <div className="no-print mb-4 flex justify-end">
        <button
          type="button"
          onClick={() => window.print()}
          className="flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white"
        >
          <Printer className="h-4 w-4" /> Print / save as PDF
        </button>
      </div>

      <header className="mb-4 border-b-2 border-emerald-700 pb-3">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700">
          Competence profile · Golf ChallengePoint
        </p>
        <h1 className="text-2xl font-black">{personName(profile.player)}</h1>
        <p className="text-sm text-slate-600">
          {profile.title} · {formatDay(profile.periodFrom)} –{" "}
          {formatDay(profile.periodTo)}
          {stage ? ` · Stage ${stage.key} ${stage.name}` : ""} · Coach{" "}
          {personName(profile.coach)}
        </p>
      </header>

      <section className="mb-4">
        <h2 className="mb-1 text-sm font-bold">Development</h2>
        <p className="mb-2 text-[11px] text-slate-500">
          Compared with {formatDay(profile.previousPeriod.from)} –{" "}
          {formatDay(profile.previousPeriod.to)}
        </p>
        <ProfileFigures profile={profile} print />
      </section>

      <div className="grid grid-cols-2 gap-x-6">
        {CRITERIA_GROUPS.map((group) => (
          <section key={group} className="mb-3">
            <h2 className="mb-1 border-b border-slate-200 text-sm font-bold">
              {group}
            </h2>
            <table className="w-full text-[12px]">
              <tbody>
                {PROFILE_CRITERIA.filter((c) => c.group === group).map(
                  (criterion) => {
                    const rating = profile.ratings[criterion.key];
                    return (
                      <tr key={criterion.key}>
                        <td className="py-0.5 pr-2">{criterion.label}</td>
                        <td className="w-24 py-0.5">
                          <RatingScale value={rating?.value ?? null} />
                        </td>
                        <td className="w-6 py-0.5 text-right font-bold tabular-nums">
                          {rating?.value === null || rating?.value === undefined
                            ? "–"
                            : rating.value > 0
                              ? `+${rating.value}`
                              : rating.value}
                        </td>
                        <td className="w-5 py-0.5">
                          <TrendIcon
                            trend={rating?.trend ?? null}
                            className="h-3.5 w-3.5"
                          />
                        </td>
                      </tr>
                    );
                  },
                )}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <section className="mb-3">
        <h2 className="text-sm font-bold">Overall impression</h2>
        <p className="whitespace-pre-wrap text-[13px]">
          {profile.summary || "–"}
        </p>
      </section>
      <section className="mb-3">
        <h2 className="text-sm font-bold">Focus for the next period</h2>
        <p className="whitespace-pre-wrap text-[13px]">
          {profile.focus || "–"}
        </p>
      </section>
      <p className="text-[13px]">
        <span className="font-bold">Training goal reached: </span>
        {profile.trainingGoalReached === null
          ? "open"
          : profile.trainingGoalReached
            ? "yes"
            : "no"}
      </p>
      <p className="mt-6 text-[10px] text-slate-400">
        Scale −3 (clearly below expectation) to +3 (clearly above). Arrows:
        trend in this period.
      </p>
    </div>
  );
}
