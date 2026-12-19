"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  activityToEventInput,
  getActivityLabel,
} from "@/lib/calendar-activity";
import type { CalendarActivity, CalendarActivityType } from "@/types/calendar";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_MS = 86_400_000;

const TYPE_LABEL: Record<CalendarActivityType, string> = {
  "practice-slot": "Practice",
  "team-practice": "Team practice",
  "coach-assignment": "Lesson",
  "lesson-mission": "Lesson",
  "availability-block": "Unavailable",
  "team-event": "Team event",
  tournament: "Tournament",
  milestone: "Milestone",
  todo: "To-do",
};

/** YYYY-MM-DD of an instant in the given time zone. */
function dayKey(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function keyToUtc(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToKey(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** All days an activity touches (all-day items live on UTC dates). */
function daysOf(activity: CalendarActivity, timeZone: string) {
  const start = new Date(activity.start);
  const rawEnd = new Date(activity.end);
  if (Number.isNaN(start.getTime())) return [];
  const end =
    Number.isNaN(rawEnd.getTime()) || rawEnd <= start
      ? start
      : new Date(rawEnd.getTime() - 1);
  const zone = activity.allDay ? "UTC" : timeZone;
  const first = keyToUtc(dayKey(start, zone));
  const last = keyToUtc(dayKey(end, zone));
  const days: string[] = [];
  for (let ms = first; ms <= last && days.length < 62; ms += DAY_MS) {
    days.push(utcToKey(ms));
  }
  return days;
}

function dotColor(activity: CalendarActivity) {
  const event = activityToEventInput(activity);
  return String(event.borderColor ?? event.backgroundColor ?? "#64748b");
}

function isDone(activity: CalendarActivity) {
  return activity.status === "COMPLETED" || activity.status === "DONE";
}

function timeLabel(activity: CalendarActivity, key: string, timeZone: string) {
  if (activity.allDay) return "All day";
  const fmt = (value: string) =>
    new Intl.DateTimeFormat(undefined, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(value));
  const startKey = dayKey(new Date(activity.start), timeZone);
  const endKey = dayKey(new Date(new Date(activity.end).getTime() - 1), timeZone);
  if (startKey !== key && endKey !== key) return "All day";
  if (activity.type === "todo") return startKey === key ? fmt(activity.start) : "";
  if (startKey !== key) return `until ${fmt(activity.end)}`;
  if (endKey !== key) return `from ${fmt(activity.start)}`;
  return `${fmt(activity.start)}–${fmt(activity.end)}`;
}

/**
 * Small month grid with dots; tapping a day lists what is planned for it
 * (to-dos, lessons, trainings, events) right below.
 */
export default function MonthWithDay({
  activities,
  timeZone,
  onOpen,
  onAddSlot,
}: {
  activities: CalendarActivity[];
  timeZone: string;
  onOpen: (activity: CalendarActivity) => void;
  onAddSlot?: (day: string) => void;
}) {
  const [today] = useState(() => dayKey(new Date(), timeZone));
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(() => today.slice(0, 7));

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarActivity[]>();
    for (const activity of activities) {
      for (const key of daysOf(activity, timeZone)) {
        const list = map.get(key);
        if (list) list.push(activity);
        else map.set(key, [activity]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if (Boolean(a.allDay) !== Boolean(b.allDay)) return a.allDay ? -1 : 1;
        return a.start.localeCompare(b.start);
      });
    }
    return map;
  }, [activities, timeZone]);

  const cells = useMemo(() => {
    const first = keyToUtc(`${month}-01`);
    const weekday = new Date(first).getUTCDay();
    const gridStart = first - weekday * DAY_MS;
    const [y, m] = month.split("-").map(Number);
    const nextMonth = Date.UTC(y, m, 1);
    const weeks = Math.ceil((weekday + (nextMonth - first) / DAY_MS) / 7);
    return Array.from({ length: weeks * 7 }, (_, index) =>
      utcToKey(gridStart + index * DAY_MS),
    );
  }, [month]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    setMonth(utcToKey(Date.UTC(y, m - 1 + delta, 1)).slice(0, 7));
  };

  const monthTitle = new Date(keyToUtc(`${month}-01`)).toLocaleDateString(
    undefined,
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
  const dayTitle = new Date(keyToUtc(selected)).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const dayItems = byDay.get(selected) ?? [];

  return (
    <div>
      <div className="p-3">
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
            className="flex h-9 w-9 items-center justify-center rounded-md bg-green-600 text-white active:bg-green-800"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shiftMonth(1)}
            className="flex h-9 w-9 items-center justify-center rounded-md bg-green-600 text-white active:bg-green-800"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <p className="flex-1 text-center text-base font-semibold text-slate-900">
            {monthTitle}
          </p>
          <button
            type="button"
            onClick={() => {
              setMonth(today.slice(0, 7));
              setSelected(today);
            }}
            disabled={month === today.slice(0, 7) && selected === today}
            className="h-9 rounded-md border border-green-600 px-3 text-sm font-medium text-green-700 disabled:opacity-40"
          >
            Today
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-slate-400">
          {WEEKDAYS.map((day, index) => (
            <span key={index} className="py-1">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((key) => {
            const inMonth = key.startsWith(month);
            const items = byDay.get(key) ?? [];
            const colors = [...new Set(items.map(dotColor))].slice(0, 3);
            const isSelected = key === selected;
            const isToday = key === today;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelected(key);
                  if (!inMonth) setMonth(key.slice(0, 7));
                }}
                aria-pressed={isSelected}
                aria-label={`${key}${items.length ? `, ${items.length} items` : ""}`}
                className="flex h-11 flex-col items-center justify-center gap-0.5"
              >
                <span
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full text-sm",
                    !inMonth && "text-slate-300",
                    inMonth && "text-slate-800",
                    isToday && !isSelected && "font-bold text-green-700 ring-1 ring-green-600",
                    isSelected && "bg-green-600 font-bold text-white",
                  )}
                >
                  {Number(key.slice(8))}
                </span>
                <span className="flex h-1.5 gap-0.5">
                  {colors.map((color) => (
                    <span
                      key={color}
                      className={cn("h-1.5 w-1.5 rounded-full", !inMonth && "opacity-40")}
                      style={{ background: color }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t bg-slate-50 p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-800">{dayTitle}</p>
          {onAddSlot ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => onAddSlot(selected)}
            >
              <Plus className="mr-1 h-4 w-4" /> Practice
            </Button>
          ) : null}
        </div>
        {dayItems.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-white px-4 py-5 text-center text-sm text-slate-400">
            Nothing planned for this day.
          </p>
        ) : (
          <ul className="space-y-2">
            {dayItems.map((activity) => {
              const done = isDone(activity);
              const cancelled = activity.occurrenceStatus === "cancelled";
              return (
                <li key={`${activity.id}-${selected}`}>
                  <button
                    type="button"
                    onClick={() => onOpen(activity)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-xl bg-white px-3 py-2 text-left shadow-sm"
                  >
                    <span
                      className="h-9 w-1 shrink-0 rounded-full"
                      style={{ background: dotColor(activity) }}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm font-semibold text-slate-900",
                          (done || cancelled) && "text-slate-400 line-through",
                        )}
                      >
                        {getActivityLabel(activity)}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {[
                          TYPE_LABEL[activity.type] ?? activity.type,
                          timeLabel(activity, selected, timeZone),
                          activity.type === "todo" && activity.createdByName
                            ? `from ${activity.createdByName}`
                            : activity.teamName,
                          cancelled ? "cancelled" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    {done ? (
                      <span className="text-xs font-semibold text-green-700">Done</span>
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
