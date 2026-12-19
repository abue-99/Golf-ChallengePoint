"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin, { DateClickArg } from "@fullcalendar/interaction";
import type { DatesSetArg, EventClickArg, EventInput } from "@fullcalendar/core";
import Link from "next/link";
import { ArrowDown, ArrowUp, Flame, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  activityToEventInput,
  formatCalendarDateTime,
  splitChecklist,
  VIEW_TO_FULLCALENDAR,
} from "@/lib/calendar-activity";
import {
  loadCalendarViewPreference,
  saveCalendarViewPreference,
  type CalendarView,
} from "@/lib/calendar-view-preference";
import {
  classifyOutsideVisibleHours,
  VISIBLE_DAY_END_TIME,
  VISIBLE_DAY_START_TIME,
  type VisibleRange,
} from "@/lib/calendar-visible-hours";
import { formatDateInTimeZone, resolveCalendarTimeZone } from "@/lib/timezone";
import { api } from "@/lib/api";
import type {
  AvailabilityBlockType,
  CalendarActivity,
  CalendarEventExtendedProps,
} from "@/types/calendar";
import AttendanceButtons from "./AttendanceButtons";
import MonthWithDay from "./player-calendar/MonthWithDay";
import {
  OccurrenceChangeBadge,
  OccurrenceChangeNote,
} from "./OccurrenceChangeNote";
import { ATTENDANCE_LABEL, canAnswer } from "@/lib/attendance";
import PracticeSlotDialog, {
  type PracticeSlotFormData,
} from "./PracticeSlotDialog";
import AvailabilityBlockDialog, {
  type AvailabilityBlockFormData,
} from "./AvailabilityBlockDialog";

type SlotData = {
  id: string;
  title: string;
  recurrence: string;
  recurrenceEndDate: string | null;
  occurrences: { start: string; end: string }[];
};

type AvailabilityBlock = {
  id: string;
  title: string;
  type: AvailabilityBlockType;
  startTime: string;
  endTime: string;
  recurrence: string;
  recurrenceEndDate: string | null;
  notes?: string | null;
};

type EditTarget = {
  slot: SlotData;
  occurrenceStart: string;
  occurrenceEnd: string;
};

type Props = {
  userId: string;
  country: string | null;
  editable?: boolean;
  timeZone?: string | null;
  role?: string;
  /** Open a new practice slot for today right away. */
  startPractice?: boolean;
};

type PlayerOption = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
};

type CalendarPayload = {
  activities: CalendarActivity[];
  slots: SlotData[];
  summary?: { weeklyCompletion?: { completed: number; total: number } };
};

type OptionalVisibleRange = VisibleRange | null;

function formatRange(start: string, end: string, timeZone: string) {
  return `${formatCalendarDateTime(start, timeZone)} → ${formatDateInTimeZone(end, timeZone, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
}

function availabilityBadge(type: AvailabilityBlockType) {
  switch (type) {
    case "SCHOOL":
      return "🎒 School";
    case "WORK":
      return "💼 Work";
    case "HOLIDAY":
      return "🌴 Holiday";
    case "TRAVEL":
      return "✈️ Travel";
    default:
      return "🚫 Other";
  }
}

function formatAgendaDate(value: string, timeZone: string) {
  return formatDateInTimeZone(value, timeZone, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** The viewer's own answer on a team session, or a nudge to answer. */
function AttendanceBadge({
  activity,
  canRespond,
}: {
  activity: CalendarActivity;
  canRespond: boolean;
}) {
  if (activity.occurrenceStatus) {
    return <OccurrenceChangeBadge activity={activity} />;
  }
  if (activity.attendance) {
    const tone =
      activity.attendance.status === "GOING"
        ? "bg-emerald-50 text-emerald-700"
        : activity.attendance.status === "MAYBE"
          ? "bg-amber-50 text-amber-700"
          : "bg-rose-50 text-rose-700";
    return (
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
        {ATTENDANCE_LABEL[activity.attendance.status]}
      </span>
    );
  }
  if (!canRespond || !canAnswer(activity)) return null;
  return (
    <span className="rounded-full border border-dashed border-emerald-300 px-2 py-0.5 text-xs font-medium text-emerald-700">
      Answer needed
    </span>
  );
}

function ActivityDialog({
  activity,
  open,
  onClose,
  onToggleTask,
  timeZone,
  canRespond = false,
  onAttendanceSaved,
}: {
  activity: CalendarActivity | null;
  open: boolean;
  onClose: () => void;
  onToggleTask?: (activity: CalendarActivity) => Promise<void>;
  timeZone: string;
  /** The viewer is the player and may answer for team sessions. */
  canRespond?: boolean;
  onAttendanceSaved?: (
    activity: CalendarActivity,
    answer: NonNullable<CalendarActivity["attendance"]>,
  ) => void;
}) {
  // Fixed when the dialog mounts (render stays pure).
  const [now] = useState(() => Date.now());
  if (!activity) return null;

  const checklist = splitChecklist(activity.lesson?.plannedExercises);
  const canToggleTask = activity.type === "coach-assignment" && onToggleTask;
  const isCompleted = activity.status === "COMPLETED";

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{activity.title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm text-slate-600">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 uppercase tracking-wide">
              {activity.type.replace(/-/g, " ")}
            </span>
            {activity.teamName ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                {activity.teamName}
              </span>
            ) : null}
            {activity.priority ? (
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">
                {activity.priority.replace("PRIORITY_", "P")}
              </span>
            ) : null}
            {activity.availabilityType ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1">
                {availabilityBadge(activity.availabilityType)}
              </span>
            ) : null}
          </div>

          <OccurrenceChangeNote activity={activity} timeZone={timeZone} />

          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <p
              className={
                activity.occurrenceStatus === "cancelled"
                  ? "font-medium text-slate-500 line-through"
                  : "font-medium text-slate-800"
              }
            >
              {formatRange(activity.start, activity.end, timeZone)}
            </p>
            {activity.location ? (
              <p className="mt-1 text-xs text-slate-500">{activity.location}</p>
            ) : null}
          </div>

          {activity.type === "lesson-mission" ||
          activity.type === "coach-assignment" ? (
            <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50/50 p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-600">
                  Lesson
                </p>
                <h3 className="mt-1 text-base font-semibold text-slate-900">
                  {activity.lesson?.trainingObjective || activity.title}
                </h3>
              </div>

              {checklist.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Exercises
                  </p>
                  <div className="space-y-2">
                    {checklist.map((item, index) => (
                      <div
                        key={`${item}-${index}`}
                        className="flex items-start gap-2 rounded-xl bg-white px-3 py-2"
                      >
                        <span className="mt-0.5 text-emerald-600">☐</span>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {activity.lesson?.successCriteria ? (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Success criteria
                  </p>
                  <div className="rounded-xl bg-white px-3 py-2 text-slate-700">
                    {activity.lesson.successCriteria}
                  </div>
                </div>
              ) : null}

              {activity.type === "lesson-mission" ? (
                <Link
                  href="/player"
                  className="inline-flex rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
                >
                  Open lesson
                </Link>
              ) : null}
            </div>
          ) : null}

          {activity.type === "todo" ? (
            <Link
              href={`/todos?open=${encodeURIComponent(activity.sourceId)}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 font-semibold text-amber-950 hover:bg-amber-500"
            >
              {activity.status === "DONE" ? "☑" : "☐"} Open to-do
              {activity.createdByName ? ` · from ${activity.createdByName}` : ""}
            </Link>
          ) : null}

          {canRespond &&
          activity.type === "tournament" &&
          activity.sourceId &&
          new Date(activity.start).getTime() <= now ? (
            <Link
              href={`/rounds?tournament=${encodeURIComponent(activity.sourceId)}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 font-semibold text-white hover:bg-amber-600"
            >
              🏆 Enter your round stats
            </Link>
          ) : null}

          {canRespond && canAnswer(activity) ? (
            <div className="space-y-2 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Are you coming?
              </p>
              <AttendanceButtons
                key={activity.id}
                activity={activity}
                onSaved={(answer) => onAttendanceSaved?.(activity, answer)}
              />
            </div>
          ) : null}

          {activity.description ? <p>{activity.description}</p> : null}
          {activity.notes ? <p>{activity.notes}</p> : null}
          {activity.planName ? (
            <p className="text-xs text-slate-500">
              Plan: {activity.planName}
              {activity.blockName ? ` · ${activity.blockName}` : ""}
            </p>
          ) : null}

          {canToggleTask ? (
            <div className="flex justify-end">
              <Button onClick={() => onToggleTask(activity)}>
                {isCompleted ? "Mark as planned" : "Mark session complete"}
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function PlayerCalendarView({
  userId,
  country,
  editable = true,
  timeZone,
  role,
  startPractice = false,
}: Props) {
  const resolvedTimeZone = resolveCalendarTimeZone(timeZone);
  const isCoach = role === "COACH";
  const [calendarData, setCalendarData] = useState<CalendarPayload>({
    activities: [],
    slots: [],
  });
  const [availabilityBlocks, setAvailabilityBlocks] = useState<
    AvailabilityBlock[]
  >([]);
  const [loading, setLoading] = useState(true);
  // ?practice=1 (quick action on Home): open a new practice slot for today.
  const [dialogOpen, setDialogOpen] = useState(startPractice && editable);
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(() =>
    startPractice && editable
      ? new Intl.DateTimeFormat("en-CA", {
          timeZone: resolvedTimeZone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date())
      : undefined,
  );

  useEffect(() => {
    if (startPractice) window.history.replaceState(null, "", "/calendar");
  }, [startPractice]);
  const [availabilityOpen, setAvailabilityOpen] = useState(false);
  const [selectedAvailability, setSelectedAvailability] =
    useState<AvailabilityBlock | null>(null);
  const [selectedActivity, setSelectedActivity] =
    useState<CalendarActivity | null>(null);
  const [agendaExpanded, setAgendaExpanded] = useState(false);
  const [activeView, setActiveView] =
    useState<CalendarView>(() => loadCalendarViewPreference() ?? "week");
  const [visibleRange, setVisibleRange] = useState<OptionalVisibleRange>(null);
  const calendarRef = useRef<FullCalendar>(null);

  // Coach player comparison
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [playerSearch, setPlayerSearch] = useState("");
  const [comparePlayerId, setComparePlayerId] = useState<string | null>(null);
  const [compareActivities, setCompareActivities] = useState<CalendarActivity[]>([]);
  const [comparePlayerName, setComparePlayerName] = useState<string>("");

  const loadCalendar = useCallback(async () => {
    try {
      const [calendar, blocks] = await Promise.all([
        api.getPlayerCalendar(userId),
        api.listAvailabilityBlocks(userId),
      ]);
      setCalendarData({
        activities: Array.isArray(calendar?.activities)
          ? calendar.activities
          : [],
        slots: Array.isArray(calendar?.slots) ? calendar.slots : [],
        summary: calendar?.summary,
      });
      setAvailabilityBlocks(Array.isArray(blocks) ? blocks : []);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load calendar",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  // Load players list for coach comparison
  useEffect(() => {
    if (!isCoach) return;
    fetch("/api/players/my")
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => setPlayers(Array.isArray(data) ? data : []))
      .catch(() => setPlayers([]));
  }, [isCoach]);

  // Load compare player's calendar
  useEffect(() => {
    if (!comparePlayerId) {
      setCompareActivities([]);
      return;
    }
    fetch(`/api/calendar/player/${comparePlayerId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        setCompareActivities(
          Array.isArray(data?.activities) ? data.activities : [],
        );
      })
      .catch(() => setCompareActivities([]));
  }, [comparePlayerId]);

  useEffect(() => {
    const apiInstance = calendarRef.current?.getApi();
    if (apiInstance) {
      apiInstance.changeView(VIEW_TO_FULLCALENDAR[activeView]);
    }
  }, [activeView]);

  const handleViewChange = useCallback((value: string) => {
    const nextView = value as CalendarView;
    setActiveView(nextView);
    saveCalendarViewPreference(nextView);
  }, []);

  const events = useMemo<EventInput[]>(() => {
    const myEvents = calendarData.activities.map((activity) =>
      activityToEventInput(activity),
    );
    if (!comparePlayerId || compareActivities.length === 0) return myEvents;

    const overlayEvents = compareActivities.map((activity) => {
      const base = activityToEventInput(activity);
      return {
        ...base,
        id: `compare-${activity.id}`,
        title: `◐ ${activity.title}`,
        opacity: 0.6,
        classNames: ["fc-compare-overlay"],
      };
    });
    return [...myEvents, ...overlayEvents];
  }, [calendarData.activities, compareActivities, comparePlayerId]);

  const weeklyCompletion = calendarData.summary?.weeklyCompletion ?? {
    completed: 0,
    total: 0,
  };
  const upcomingActivities = useMemo(() => {
    const now = Date.now();
    return [...calendarData.activities]
      .filter((activity) => new Date(activity.end).getTime() >= now)
      .sort(
        (a, b) =>
          new Date(a.start).getTime() - new Date(b.start).getTime(),
      );
  }, [calendarData.activities]);
  const agendaItems = useMemo(
    () => (agendaExpanded ? upcomingActivities : upcomingActivities.slice(0, 5)),
    [agendaExpanded, upcomingActivities],
  );
  const isTimeGridView = activeView === "day" || activeView === "week";
  const outOfRangeActivities = useMemo(() => {
    if (!visibleRange || !isTimeGridView) return { before: [], after: [] } as {
      before: CalendarActivity[];
      after: CalendarActivity[];
    };

    const before: CalendarActivity[] = [];
    const after: CalendarActivity[] = [];

    for (const activity of calendarData.activities) {
      const start = new Date(activity.start);
      const end = new Date(activity.end);
      if (end <= visibleRange.start || start >= visibleRange.end) continue;

      const outside = classifyOutsideVisibleHours(start, end, visibleRange);
      if (outside.before) before.push(activity);
      if (outside.after) after.push(activity);
    }

    return { before, after };
  }, [calendarData.activities, isTimeGridView, visibleRange]);

  const showOutOfRangeItems = useCallback(
    (position: "before" | "after") => {
      const items = outOfRangeActivities[position];
      if (items.length === 0) return;

      toast.info(
        <div className="space-y-1">
          <p className="font-semibold">
            {position === "before" ? "Before 06:00" : "After 22:00"}
          </p>
          {items.slice(0, 6).map((item) => (
            <p key={`${position}-${item.id}`} className="text-sm">
              {item.title} ·{" "}
              {formatRange(item.start, item.end, resolvedTimeZone)}
            </p>
          ))}
          {items.length > 6 ? (
            <p className="text-xs text-slate-500">+{items.length - 6} more</p>
          ) : null}
        </div>,
        { duration: 7000 },
      );
    },
    [outOfRangeActivities, resolvedTimeZone],
  );

  const handleDateClick = useCallback(
    (arg: DateClickArg) => {
      if (!editable) return;
      setEditTarget(null);
      setSelectedDate(arg.dateStr.slice(0, 10));
      setDialogOpen(true);
    },
    [editable],
  );

  const openActivity = useCallback(
    (activity: CalendarEventExtendedProps) => {
      if (activity.type === "practice-slot" && editable) {
        const slot = calendarData.slots.find(
          (item) => item.id === activity.sourceId,
        );
        if (!slot) return;
        setEditTarget({
          slot,
          occurrenceStart: activity.start,
          occurrenceEnd: activity.end,
        });
        setSelectedDate(undefined);
        setDialogOpen(true);
        return;
      }

      if (activity.type === "todo") {
        window.location.assign(`/todos?open=${encodeURIComponent(activity.sourceId)}`);
        return;
      }

      if (activity.type === "availability-block" && editable) {
        const block = availabilityBlocks.find(
          (item) => item.id === activity.sourceId,
        );
        if (!block) return;
        setSelectedAvailability(block);
        setAvailabilityOpen(true);
        return;
      }

      setSelectedActivity(activity);
    },
    [availabilityBlocks, calendarData.slots, editable],
  );

  const handleEventClick = useCallback(
    (arg: EventClickArg) =>
      openActivity(arg.event.extendedProps as CalendarEventExtendedProps),
    [openActivity],
  );

  const handleAddSlotForDay = useCallback((day: string) => {
    setEditTarget(null);
    setSelectedDate(day);
    setDialogOpen(true);
  }, []);

  const handleSlotSubmit = useCallback(
    async (data: PracticeSlotFormData) => {
      try {
        if (editTarget) {
          await api.updatePracticeSlot(editTarget.slot.id, data);
          toast.success("Practice slot updated");
        } else {
          await api.createPracticeSlot(data);
          toast.success("Practice slot created");
        }
        await loadCalendar();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Failed to save practice slot",
        );
        throw error;
      }
    },
    [editTarget, loadCalendar],
  );

  const handleSlotDelete = useCallback(async () => {
    if (!editTarget) return;
    try {
      await api.deletePracticeSlot(editTarget.slot.id);
      toast.success("Practice slot deleted");
      await loadCalendar();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to delete practice slot",
      );
      throw error;
    }
  }, [editTarget, loadCalendar]);

  const handleAvailabilitySubmit = useCallback(
    async (data: AvailabilityBlockFormData) => {
      try {
        if (selectedAvailability) {
          await api.updateAvailabilityBlock(selectedAvailability.id, data);
          toast.success("Unavailable time updated");
        } else {
          await api.createAvailabilityBlock(data);
          toast.success("Unavailable time added");
        }
        await loadCalendar();
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Failed to save unavailable time",
        );
        throw error;
      }
    },
    [loadCalendar, selectedAvailability],
  );

  const handleAvailabilityDelete = useCallback(async () => {
    if (!selectedAvailability) return;
    try {
      await api.deleteAvailabilityBlock(selectedAvailability.id);
      toast.success("Unavailable time deleted");
      await loadCalendar();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to delete unavailable time",
      );
      throw error;
    }
  }, [loadCalendar, selectedAvailability]);

  const handleTaskToggle = useCallback(
    async (activity: CalendarActivity) => {
      const nextStatus =
        activity.status === "COMPLETED" ? "PLANNED" : "COMPLETED";
      try {
        await api.updateTask(activity.sourceId, { status: nextStatus });
        if (nextStatus === "COMPLETED") {
          await api.recordGamificationActivity(userId).catch(() => null);
        }
        toast.success(
          nextStatus === "COMPLETED" ? "Session completed" : "Session reopened",
        );
        setSelectedActivity(null);
        await loadCalendar();
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Failed to update session",
        );
      }
    },
    [loadCalendar, userId],
  );

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Loading calendar…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Coach player comparison toolbar */}
      {isCoach ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-white px-4 py-3 shadow-sm">
          <span className="text-sm font-semibold text-slate-700">
            🗓 My Calendar
          </span>
          <span className="hidden text-slate-300 sm:block">|</span>
          {comparePlayerId ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-600">
                Comparing with:{" "}
                <span className="font-semibold text-green-700">
                  {comparePlayerName}
                </span>
              </span>
              <button
                type="button"
                aria-label="Clear player comparison"
                className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-slate-500 hover:bg-slate-300"
                onClick={() => {
                  setComparePlayerId(null);
                  setComparePlayerName("");
                  setPlayerSearch("");
                }}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="player-compare-search" className="text-sm text-slate-500">
                Compare Player:
              </label>
              <div className="relative">
                <input
                  id="player-compare-search"
                  type="text"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Search player…"
                  className="h-8 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                {playerSearch.length > 0 ? (
                  <div className="absolute left-0 top-9 z-50 max-h-48 w-64 overflow-y-auto rounded-md border bg-white shadow-lg">
                    {players
                      .filter((p) => {
                        const name = `${p.firstName ?? ""} ${p.lastName ?? ""}`.toLowerCase();
                        return name.includes(playerSearch.toLowerCase());
                      })
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100"
                          onClick={() => {
                            setComparePlayerId(p.id);
                            setComparePlayerName(
                              `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() || p.id,
                            );
                            setPlayerSearch("");
                          }}
                        >
                          {`${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() || p.id}
                        </button>
                      ))}
                    {players.filter((p) => {
                      const name = `${p.firstName ?? ""} ${p.lastName ?? ""}`.toLowerCase();
                      return name.includes(playerSearch.toLowerCase());
                    }).length === 0 ? (
                      <p className="px-3 py-2 text-sm text-slate-400">No players found</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          )}
          {comparePlayerId ? (
            <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-green-500" />
                My Calendar
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-blue-400 opacity-60" />
                {comparePlayerName}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">
                    Unified Calendar
                  </p>
                  <p className="hidden text-sm text-slate-500 sm:block">
                    Views for sessions, events, and so on.
                  </p>
                </div>
                <Tabs value={activeView} onValueChange={handleViewChange}>
                  <TabsList>
                    <TabsTrigger value="agenda" className="data-[state=active]:bg-green-600 data-[state=active]:text-white data-[state=active]:font-medium">Agenda</TabsTrigger>
                    <TabsTrigger value="day" className="data-[state=active]:bg-green-600 data-[state=active]:text-white data-[state=active]:font-medium">Day</TabsTrigger>
                    <TabsTrigger value="week" className="data-[state=active]:bg-green-600 data-[state=active]:text-white data-[state=active]:font-medium">Week</TabsTrigger>
                    <TabsTrigger value="month" className="data-[state=active]:bg-green-600 data-[state=active]:text-white data-[state=active]:font-medium">Month</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {editable ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setSelectedAvailability(null);
                      setAvailabilityOpen(true);
                    }}
                  >
                    <Plus className="mr-1 h-4 w-4" /> Add Unavailability
                  </Button>
                ) : null}
              </div>
            </div>

            {country ? (
              <div className="border-b border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                Calendar region: <span className="font-semibold">{country}</span>.
                Add player-specific unavailable periods below when local school
                or travel calendars differ.
              </div>
            ) : null}

            {activeView === "agenda" ? (
              <div className="p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-800">Upcoming</p>
                  {upcomingActivities.length > 5 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAgendaExpanded((current) => !current)}
                    >
                      {agendaExpanded ? "Show Less" : "Show More"}
                    </Button>
                  ) : null}
                </div>
                <div className="space-y-3">
                  {agendaItems.length === 0 ? (
                    <div className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-slate-400">
                      No upcoming calendar items.
                    </div>
                  ) : (
                    agendaItems.map((activity) => (
                      <div
                        key={activity.id}
                        className="rounded-2xl border bg-slate-50 px-4 py-3"
                      >
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          {formatAgendaDate(activity.start, resolvedTimeZone)}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-slate-800">
                          <span
                            className={
                              activity.occurrenceStatus === "cancelled"
                                ? "text-slate-500 line-through"
                                : undefined
                            }
                          >
                            {activity.title}
                          </span>
                          <AttendanceBadge activity={activity} canRespond={role === "PLAYER"} />
                        </p>
                        <p className="mt-1 text-sm text-slate-600">
                          {formatRange(
                            activity.start,
                            activity.end,
                            resolvedTimeZone,
                          )}
                        </p>
                        <div className="mt-3 flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedActivity(activity)}
                          >
                            Open Event
                          </Button>
                          {editable && activity.type === "availability-block" ? (
                            <Button
                              size="sm"
                              onClick={() => {
                                const block = availabilityBlocks.find(
                                  (item) => item.id === activity.sourceId,
                                );
                                if (!block) return;
                                setSelectedAvailability(block);
                                setAvailabilityOpen(true);
                              }}
                            >
                              Edit Unavailability
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : activeView === "month" ? (
              <MonthWithDay
                activities={calendarData.activities}
                timeZone={resolvedTimeZone}
                onOpen={openActivity}
                onAddSlot={editable ? handleAddSlotForDay : undefined}
              />
            ) : (
              <div className="p-3 [&_.fc-button]:!h-9 [&_.fc-button]:!rounded-md [&_.fc-button]:!px-3 [&_.fc-button]:!text-sm [&_.fc-button-primary]:!bg-green-600 [&_.fc-button-primary]:!border-green-700 [&_.fc-button-primary.fc-button-active]:!bg-green-800">
                {isTimeGridView ? (
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    {outOfRangeActivities.before.length > 0 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => showOutOfRangeItems("before")}
                      >
                        <ArrowUp className="mr-1 h-4 w-4" />
                        {outOfRangeActivities.before.length} before 06:00
                      </Button>
                    ) : null}
                    {outOfRangeActivities.after.length > 0 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => showOutOfRangeItems("after")}
                      >
                        <ArrowDown className="mr-1 h-4 w-4" />
                        {outOfRangeActivities.after.length} after 22:00
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                <FullCalendar
                  ref={calendarRef}
                  plugins={[
                    dayGridPlugin,
                    timeGridPlugin,
                    interactionPlugin,
                    listPlugin,
                  ]}
                  initialView={VIEW_TO_FULLCALENDAR[activeView]}
                  headerToolbar={{
                    left: "prev,next today",
                    center: "title",
                    right: "",
                  }}
                  events={events}
                  editable={false}
                  selectable={false}
                  dateClick={handleDateClick}
                  eventClick={handleEventClick}
                  eventTimeFormat={{
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                  }}
                  timeZone={resolvedTimeZone}
                  datesSet={(arg: DatesSetArg) =>
                    setVisibleRange({ start: arg.start, end: arg.end })
                  }
                  slotMinTime={VISIBLE_DAY_START_TIME}
                  slotMaxTime={VISIBLE_DAY_END_TIME}
                  allDaySlot
                  height="auto"
                  nowIndicator
                />
              </div>
            )}
          </div>

          {editable ? (
            <p className="text-xs text-muted-foreground">
              {activeView === "month"
                ? "Tap a day to see its to-dos and lessons. Use Practice to plan a slot on that day."
                : "Click any empty date to create a practice slot."}{" "}
              Click an
              unavailable item to edit school, work, holiday, or travel
              conflicts.
            </p>
          ) : null}
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  This week
                </p>
                <p className="mt-1 text-3xl font-bold text-slate-900">
                  {weeklyCompletion.completed} / {weeklyCompletion.total}
                </p>
                <p className="text-sm text-slate-500">
                  scheduled sessions completed
                </p>
              </div>
              <div className="rounded-full bg-amber-50 p-3 text-amber-600">
                <Flame className="h-5 w-5" />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-white p-4 shadow-sm">
            <p className="text-sm font-semibold text-slate-800">Legend</p>
            <div className="mt-3 space-y-2 text-sm text-slate-600">
              <Legend
                color="bg-green-200 border-green-500"
                label="Practice slots"
              />
              <Legend
                color="bg-emerald-100 border-emerald-500"
                label="Team practice"
              />
              <Legend
                color="bg-blue-100 border-blue-600"
                label="Lessons and coach assignments"
              />
              <Legend color="bg-cyan-100 border-cyan-600" label="Team events" />
              <Legend
                color="bg-red-100 border-red-600"
                label="Tournaments priority 1"
              />
              <Legend
                color="bg-orange-100 border-orange-600"
                label="Tournaments priority 2"
              />
              <Legend
                color="bg-yellow-100 border-yellow-600"
                label="Tournaments priority 3"
              />
              <Legend
                color="bg-violet-100 border-violet-600"
                label="Milestones"
              />
              <Legend
                color="bg-red-100 border-red-600"
                label="Unavailable"
              />
            </div>
          </div>
        </aside>
      </div>

      <PracticeSlotDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditTarget(null);
        }}
        onSubmit={handleSlotSubmit}
        onDelete={editTarget ? handleSlotDelete : undefined}
        timeZone={resolvedTimeZone}
        defaultValues={
          editTarget
            ? {
                title: editTarget.slot.title,
                startTime:
                  editTarget.slot.occurrences[0]?.start ??
                  editTarget.occurrenceStart,
                endTime:
                  editTarget.slot.occurrences[0]?.end ??
                  editTarget.occurrenceEnd,
                recurrence: editTarget.slot.recurrence,
                recurrenceEndDate: editTarget.slot.recurrenceEndDate,
              }
            : undefined
        }
        mode={editTarget ? "edit" : "create"}
        selectedDate={selectedDate}
      />

      <AvailabilityBlockDialog
        open={availabilityOpen}
        onClose={() => {
          setAvailabilityOpen(false);
          setSelectedAvailability(null);
        }}
        onSubmit={handleAvailabilitySubmit}
        onDelete={selectedAvailability ? handleAvailabilityDelete : undefined}
        timeZone={resolvedTimeZone}
        defaultValues={
          selectedAvailability
            ? {
                title: selectedAvailability.title,
                type: selectedAvailability.type,
                startTime: selectedAvailability.startTime,
                endTime: selectedAvailability.endTime,
                recurrence: selectedAvailability.recurrence,
                recurrenceEndDate: selectedAvailability.recurrenceEndDate,
                notes: selectedAvailability.notes,
              }
            : undefined
        }
        mode={selectedAvailability ? "edit" : "create"}
        selectedDate={selectedDate}
      />

      <ActivityDialog
        activity={selectedActivity}
        open={Boolean(selectedActivity)}
        onClose={() => setSelectedActivity(null)}
        onToggleTask={editable ? handleTaskToggle : undefined}
        timeZone={resolvedTimeZone}
        canRespond={role === "PLAYER"}
        onAttendanceSaved={(activity, answer) => {
          // Keep the calendar in sync without reloading everything.
          setCalendarData((prev) => ({
            ...prev,
            activities: prev.activities.map((item) =>
              item.occurrenceKey && item.occurrenceKey === activity.occurrenceKey
                ? { ...item, attendance: answer }
                : item,
            ),
          }));
          setSelectedActivity((prev) =>
            prev && prev.id === activity.id ? { ...prev, attendance: answer } : prev,
          );
        }}
      />
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block h-3 w-3 rounded-sm border ${color}`} />
      <span>{label}</span>
    </div>
  );
}
