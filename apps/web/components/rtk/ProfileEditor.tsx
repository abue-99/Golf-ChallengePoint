"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Printer, Send, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { formatDay } from "@/lib/rounds";
import {
  CRITERIA_GROUPS,
  PROFILE_CRITERIA,
  rtkApi,
  STAGES,
  type Profile,
  type Rating,
} from "@/lib/rtk";
import { ProfileFigures, RatingScale, TrendIcon } from "./profile-parts";

const area =
  "w-full resize-y rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-emerald-500";

const TRENDS: { value: NonNullable<Rating["trend"]>; label: string }[] = [
  { value: "up", label: "improving" },
  { value: "flat", label: "steady" },
  { value: "down", label: "declining" },
];

function RatingInput({
  rating,
  onChange,
}: {
  rating: Rating;
  onChange: (next: Rating) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex overflow-hidden rounded-lg border border-slate-200">
        {[-3, -2, -1, 0, 1, 2, 3].map((step) => {
          const on = rating.value === step;
          return (
            <button
              key={step}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ ...rating, value: on ? null : step })}
              className={cn(
                "h-9 w-9 border-r border-slate-100 text-xs font-bold tabular-nums last:border-0",
                on
                  ? step < 0
                    ? "bg-rose-500 text-white"
                    : step > 0
                      ? "bg-emerald-500 text-white"
                      : "bg-slate-600 text-white"
                  : "bg-white text-slate-500 hover:bg-slate-50",
              )}
            >
              {step > 0 ? `+${step}` : step}
            </button>
          );
        })}
      </div>
      <div className="flex gap-1">
        {TRENDS.map((trend) => {
          const on = rating.trend === trend.value;
          return (
            <button
              key={trend.value}
              type="button"
              aria-label={trend.label}
              aria-pressed={on}
              onClick={() =>
                onChange({ ...rating, trend: on ? null : trend.value })
              }
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-lg border",
                on
                  ? "border-slate-800 bg-slate-100"
                  : "border-slate-200 bg-white",
              )}
            >
              <TrendIcon trend={trend.value} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Competence profile of a player for one period: key figures (rounds and
 * tests compared with the period before), ratings −3…+3 with trend,
 * overall impression and focus. The author edits and shares it; the player
 * sees shared profiles. Print view: /profiles/<id>/print.
 */
export default function ProfileEditor({ id }: { id: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Pick<
    Profile,
    "title" | "ratings" | "summary" | "focus" | "trainingGoalReached"
  > | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    rtkApi
      .profile(id)
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setDraft({
          title: result.title,
          ratings: result.ratings ?? {},
          summary: result.summary,
          focus: result.focus,
          trainingGoalReached: result.trainingGoalReached,
        });
      })
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Profile could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [id]);

  function patch(next: Partial<NonNullable<typeof draft>>) {
    setDraft((prev) => (prev ? { ...prev, ...next } : prev));
    setDirty(true);
  }

  async function save(status?: "DRAFT" | "SHARED") {
    if (!draft || !profile) return;
    setSaving(true);
    try {
      await rtkApi.updateProfile(id, {
        ...draft,
        ...(status ? { status } : {}),
      });
      setProfile({ ...profile, ...draft, ...(status ? { status } : {}) });
      setDirty(false);
      toast.success(
        status === "SHARED"
          ? "Shared with the player"
          : status === "DRAFT"
            ? "Back to draft"
            : "Saved",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (error && !profile) {
    return (
      <p className="mx-auto max-w-lg rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  }
  if (!profile || !draft) {
    return (
      <div className="mx-auto h-96 max-w-3xl animate-pulse rounded-3xl bg-slate-200" />
    );
  }

  const stage = STAGES.find(
    (entry) => entry.key === profile.player.developmentStage,
  );
  const edit = profile.canEdit;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-24">
      <header className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          {edit ? (
            <input
              value={draft.title}
              maxLength={80}
              onChange={(e) => patch({ title: e.target.value })}
              className="w-full rounded-lg bg-transparent text-xl font-black text-slate-900 outline-none focus:bg-white"
              aria-label="Title"
            />
          ) : (
            <h1 className="text-xl font-black text-slate-900">
              {profile.title}
            </h1>
          )}
          <p className="text-xs text-slate-500">
            {personName(profile.player)}
            {stage ? ` · ${stage.key} ${stage.name}` : ""} ·{" "}
            {formatDay(profile.periodFrom)} – {formatDay(profile.periodTo)} · by{" "}
            {personName(profile.coach)}
          </p>
        </div>
        <a
          href={`/profiles/${profile.id}/print`}
          target="_blank"
          rel="noreferrer"
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm"
        >
          <Printer className="h-4 w-4" /> PDF
        </a>
      </header>

      {edit ? (
        <div
          className={cn(
            "rounded-2xl px-4 py-2 text-xs font-semibold",
            profile.status === "SHARED"
              ? "bg-emerald-50 text-emerald-800"
              : "bg-amber-50 text-amber-800",
          )}
        >
          {profile.status === "SHARED"
            ? "Shared – the player can see this profile."
            : "Draft – only coaches can see it until you share it."}
        </div>
      ) : null}

      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="mb-1 text-sm font-bold text-slate-900">Development</h2>
        <p className="mb-3 text-[11px] text-slate-500">
          This period compared with {formatDay(profile.previousPeriod.from)} –{" "}
          {formatDay(profile.previousPeriod.to)}
        </p>
        <ProfileFigures profile={profile} />
      </section>

      {CRITERIA_GROUPS.map((group) => (
        <section key={group} className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-slate-900">{group}</h2>
          <ul className="divide-y divide-slate-100">
            {PROFILE_CRITERIA.filter(
              (criterion) => criterion.group === group,
            ).map((criterion) => {
              const rating = draft.ratings[criterion.key] ?? {
                value: null,
                trend: null,
              };
              return (
                <li
                  key={criterion.key}
                  className={cn(
                    "flex flex-wrap items-center gap-2 py-2",
                    edit ? "" : "justify-between",
                  )}
                >
                  <span className="min-w-36 flex-1 text-sm text-slate-700">
                    {criterion.label}
                  </span>
                  {edit ? (
                    <RatingInput
                      rating={rating}
                      onChange={(next) =>
                        patch({
                          ratings: { ...draft.ratings, [criterion.key]: next },
                        })
                      }
                    />
                  ) : (
                    <span className="flex items-center gap-2">
                      <RatingScale value={rating.value} />
                      <span className="w-6 text-right text-xs font-bold tabular-nums text-slate-700">
                        {rating.value === null
                          ? "–"
                          : rating.value > 0
                            ? `+${rating.value}`
                            : rating.value}
                      </span>
                      <span className="w-4">
                        <TrendIcon trend={rating.trend} />
                      </span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">Overall impression</h2>
        {edit ? (
          <textarea
            rows={4}
            className={area}
            value={draft.summary ?? ""}
            maxLength={3000}
            onChange={(e) => patch({ summary: e.target.value || null })}
            placeholder="Strengths, development, what stood out in this period"
          />
        ) : (
          <p className="whitespace-pre-wrap text-sm text-slate-700">
            {profile.summary || "–"}
          </p>
        )}
        <h2 className="text-sm font-bold text-slate-900">
          Focus for the next period
        </h2>
        {edit ? (
          <textarea
            rows={3}
            className={area}
            value={draft.focus ?? ""}
            maxLength={1500}
            onChange={(e) => patch({ focus: e.target.value || null })}
            placeholder="2–3 priorities for training"
          />
        ) : (
          <p className="whitespace-pre-wrap text-sm text-slate-700">
            {profile.focus || "–"}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-700">Training goal reached</span>
          {edit ? (
            <div className="flex gap-1">
              {(
                [
                  [true, "Yes"],
                  [false, "No"],
                  [null, "Open"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={draft.trainingGoalReached === value}
                  onClick={() => patch({ trainingGoalReached: value })}
                  className={cn(
                    "min-h-9 rounded-full px-3 text-xs font-semibold",
                    draft.trainingGoalReached === value
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <span className="text-sm font-semibold text-slate-900">
              {profile.trainingGoalReached === null
                ? "Open"
                : profile.trainingGoalReached
                  ? "Yes"
                  : "No"}
            </span>
          )}
        </div>
      </section>

      {edit ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <button
              type="button"
              aria-label="Delete profile"
              onClick={async () => {
                if (!window.confirm("Delete this profile?")) return;
                try {
                  await rtkApi.removeProfile(profile.id);
                  router.replace(
                    `/profiles?player=${encodeURIComponent(profile.playerId)}`,
                  );
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : "Could not delete",
                  );
                }
              }}
              className="flex h-11 w-11 items-center justify-center rounded-full text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <div className="flex-1" />
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={() => void save()}
              className="flex min-h-11 items-center gap-2 rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700 disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{" "}
              Save
            </button>
            {profile.status === "SHARED" ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void save("DRAFT")}
                className="flex min-h-11 items-center gap-2 rounded-full bg-slate-100 px-4 text-sm font-semibold text-slate-700"
              >
                <Undo2 className="h-4 w-4" /> Unshare
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void save("SHARED")}
                className="flex min-h-11 items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white"
              >
                <Send className="h-4 w-4" /> Share with player
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
