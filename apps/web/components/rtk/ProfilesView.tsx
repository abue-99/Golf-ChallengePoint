"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, Gauge, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { formatDay, todayIso } from "@/lib/rounds";
import { rtkApi } from "@/lib/rtk";
import { Sheet } from "@/components/game/bits";

type Data = Awaited<ReturnType<typeof rtkApi.profiles>>;

const field =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500";

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return todayIso(date);
}

/**
 * Competence profiles of a player: coaches see all and create new ones
 * (`/profiles?player=<id>`), players see the shared ones (`/profiles`).
 */
export default function ProfilesView({ role }: { role: "COACH" | "PLAYER" }) {
  const router = useRouter();
  const params = useSearchParams();
  const playerId = params.get("player");
  const isCoach = role === "COACH";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [periodFrom, setPeriodFrom] = useState(() => daysAgo(90));
  const [periodTo, setPeriodTo] = useState(() => todayIso());
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isCoach && !playerId) return;
    let active = true;
    rtkApi
      .profiles(playerId)
      .then((result) => active && setData(result))
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Profiles could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [isCoach, playerId]);

  async function create() {
    if (!playerId) return;
    setSaving(true);
    try {
      const { id } = await rtkApi.createProfile({
        playerId,
        periodFrom,
        periodTo,
        title: title.trim() || undefined,
      });
      router.push(`/profiles/${id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create");
      setSaving(false);
    }
  }

  if (isCoach && !playerId) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl bg-white p-4 text-sm text-slate-600 shadow-sm">
        Competence profiles belong to a player. Open a player on Coach home and
        choose
        <span className="font-semibold"> Development → Competence profile</span>
        .
      </div>
    );
  }
  if (error && !data) {
    return (
      <p className="mx-auto max-w-lg rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  }
  if (!data)
    return (
      <div className="mx-auto h-80 max-w-3xl animate-pulse rounded-3xl bg-slate-200" />
    );

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8">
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
            {isCoach
              ? `${personName(data.player)} · Profiles`
              : "My competence profile"}
          </h1>
          <p className="text-xs text-slate-500">
            Assessment of skills, game and athletics per period (−3 to +3)
          </p>
        </div>
        {data.canCreate ? (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" /> New
          </button>
        ) : null}
      </header>

      {data.profiles.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center shadow-sm">
          <Gauge className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm text-slate-600">
            {isCoach
              ? "No profile yet. Create one for the current season or the last months."
              : "Your coach has not shared a competence profile yet."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {data.profiles.map((profile) => (
            <li key={profile.id}>
              <Link
                href={`/profiles/${profile.id}`}
                className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">
                    {profile.title}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {formatDay(profile.periodFrom)} –{" "}
                    {formatDay(profile.periodTo)} · {personName(profile.coach)}
                  </span>
                </span>
                {isCoach ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-bold",
                      profile.status === "SHARED"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-600",
                    )}
                  >
                    {profile.status === "SHARED" ? "Shared" : "Draft"}
                  </span>
                ) : null}
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating ? (
        <Sheet
          title="New competence profile"
          onClose={() => setCreating(false)}
          footer={
            <button
              type="button"
              disabled={saving}
              onClick={() => void create()}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-40"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{" "}
              Create
            </button>
          }
        >
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-600">
              Title
              <input
                className={cn(field, "mt-1")}
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Season 2026"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-600">
                From
                <input
                  type="date"
                  className={cn(field, "mt-1")}
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                To
                <input
                  type="date"
                  className={cn(field, "mt-1")}
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                />
              </label>
            </div>
            <p className="text-xs text-slate-500">
              Ratings start from the last profile, so you only change what
              moved. Round stats and tests of this period are compared with the
              period before.
            </p>
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
