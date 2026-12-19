"use client";

import { useState } from "react";
import { ChevronDown, Lock, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { focusMeta, gameApi, useGameData, type Mission } from "@/lib/game";
import { SectionTitle, Stars } from "./bits";
import { openMission } from "./MissionPlayer";
import { InboxCard } from "./PlayerHome";
import { JourneyMap } from "./PathView";

/** Lessons first by due or planned date, undated ones last. */
function byDate(a: Mission, b: Mission) {
  const at = a.scheduledAt ?? a.dueDate;
  const bt = b.scheduledAt ?? b.dueDate;
  if (at && bt) return at.localeCompare(bt);
  if (at) return -1;
  if (bt) return 1;
  return a.createdAt.localeCompare(b.createdAt);
}

function shortDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/**
 * Lessons and journeys on one screen: on top the lessons the player can play
 * now (single ones and those of their journeys), below the journey maps.
 */
export default function LessonsView() {
  const { data, loading, error, reload } = useGameData(gameApi.path);
  const [showDone, setShowDone] = useState(false);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-lg space-y-3">
        <div className="h-16 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-16 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }
  if (!data) {
    return (
      <p className="mx-auto max-w-lg rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">
        {error ?? "Lessons could not be loaded."}{" "}
        <button className="underline" onClick={() => void reload()}>
          Try again
        </button>
      </p>
    );
  }

  const all: Mission[] = [
    ...data.side,
    ...data.journeys.flatMap((journey) =>
      journey.blocks.flatMap((block) =>
        block.missions.map((mission) => ({
          ...mission,
          journeyName: mission.journeyName ?? journey.name,
        })),
      ),
    ),
  ];
  const open = all
    .filter((mission) => mission.status !== "COMPLETED" && !mission.locked)
    .sort(byDate);
  const done = all
    .filter((mission) => mission.status === "COMPLETED")
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const nothing =
    all.length === 0 &&
    data.inbox.journeys.length + data.inbox.missions.length === 0;

  return (
    <div className="mx-auto max-w-lg space-y-6 pb-6">
      <header className="px-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Lessons
        </h1>
        <p className="text-sm text-slate-500">
          Your lessons and journeys. Every lesson earns XP.
        </p>
      </header>

      <InboxCard path={data} />

      {nothing ? (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
          <p className="text-4xl">⛳</p>
          <p className="mt-2 font-bold text-slate-800">No lessons yet</p>
          <p className="mt-1 text-sm text-slate-500">
            As soon as your coach sends you a lesson or a journey, it shows
            up here.
          </p>
        </div>
      ) : null}

      {open.length > 0 ? (
        <section>
          <SectionTitle>Lessons to play ({open.length})</SectionTitle>
          <ul className="space-y-2">
            {open.map((mission) => (
              <LessonRow key={mission.id} mission={mission} />
            ))}
          </ul>
        </section>
      ) : null}

      {done.length > 0 ? (
        <section>
          <button
            type="button"
            onClick={() => setShowDone((value) => !value)}
            className="mb-2 flex min-h-11 w-full items-center justify-between px-1 text-xs font-bold uppercase tracking-wider text-slate-500"
          >
            Completed lessons ({done.length})
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform",
                showDone ? "rotate-180" : "",
              )}
            />
          </button>
          {showDone ? (
            <ul className="space-y-2">
              {done.map((mission) => (
                <LessonRow key={mission.id} mission={mission} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {data.journeys.length > 0 ? (
        <section className="space-y-4">
          <SectionTitle>Journeys ({data.journeys.length})</SectionTitle>
          {data.journeys.map((journey) => (
            <JourneyMap key={journey.planId} journey={journey} />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function LessonRow({ mission }: { mission: Mission }) {
  const meta = focusMeta(mission.lesson.focusArea);
  const done = mission.status === "COMPLETED";
  const when = mission.scheduledAt ?? mission.dueDate;
  const details = [
    `${meta.label} · ${mission.lesson.durationMinutes} min`,
    when && !done
      ? `${mission.scheduledAt ? "planned" : "due"} ${shortDate(when)}`
      : null,
    mission.journeyName
      ? mission.journeyName
      : mission.isTeam && mission.team
        ? mission.team.shortName
        : null,
  ].filter(Boolean);

  return (
    <li>
      <button
        type="button"
        disabled={mission.locked}
        onClick={() => openMission(mission.id)}
        className={cn(
          "flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-sm",
          mission.locked && "opacity-60",
        )}
      >
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
          style={{ background: `${meta.color}22` }}
        >
          {meta.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate font-semibold",
              done ? "text-slate-500" : "text-slate-900",
            )}
          >
            {mission.lesson.name}
          </p>
          <p className="truncate text-xs text-slate-500">
            {details.join(" · ")}
          </p>
        </div>
        {done ? (
          <Stars value={mission.stars ?? 1} size={14} />
        ) : mission.locked ? (
          <Lock className="h-4 w-4 text-slate-400" />
        ) : mission.status === "ACTIVE" ? (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">
            In play
          </span>
        ) : (
          <Play className="h-5 w-5 fill-emerald-600 text-emerald-600" />
        )}
      </button>
    </li>
  );
}
