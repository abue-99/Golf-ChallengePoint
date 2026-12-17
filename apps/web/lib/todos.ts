import type { Person } from "@/lib/game";

export type ChecklistItem = { id: string; text: string; done: boolean };

export type TodoLink = {
  type: "slot" | "team-event" | "tournament" | "assignment" | "video";
  id: string;
  title: string | null;
  start: string | null;
};

export type Todo = {
  id: string;
  groupId: string;
  title: string;
  note: string | null;
  dueAt: string | null;
  allDay: boolean;
  link: TodoLink | null;
  checklist: ChecklistItem[];
  status: "OPEN" | "DONE";
  doneAt: string | null;
  doneNote: string | null;
  createdAt: string;
  createdBy: Person;
  assignee: Person;
  aboutPlayer: Person | null;
  team: { id: string; shortName: string; icon: string | null } | null;
  fromSomeoneElse: boolean;
  canEdit: boolean;
};

export type ItemKind =
  | "todo"
  | "training"
  | "window"
  | "session"
  | "event"
  | "mission"
  | "question"
  | "review";

export type TodoItem = {
  key: string;
  kind: ItemKind;
  title: string;
  subtitle: string | null;
  due: string | null;
  end: string | null;
  allDay: boolean;
  done: boolean;
  doneAt: string | null;
  canToggle: boolean;
  href: string | null;
  todo?: Todo;
};

export type TodoList = {
  viewerId: string;
  viewerRole: "COACH" | "PLAYER";
  items: TodoItem[];
};

export type AssignedGroup = {
  groupId: string;
  todo: Todo;
  team: Todo["team"];
  total: number;
  done: number;
  assignees: {
    todoId: string;
    person: Person;
    done: boolean;
    doneAt: string | null;
    doneNote: string | null;
    checklist: ChecklistItem[];
  }[];
};

export type Targets = {
  players: Person[];
  teams: {
    id: string;
    shortName: string;
    icon: string | null;
    memberCount: number;
  }[];
};

export type LinkOption = {
  type: TodoLink["type"];
  id: string;
  start: string | null;
  title: string;
  subtitle: string | null;
};

export type Target =
  | { type: "self" }
  | { type: "player"; id: string }
  | { type: "team"; id: string };

export type TodoInput = {
  title: string;
  note?: string | null;
  dueDate?: string | null;
  dueAt?: string | null;
  checklist?: { id?: string; text: string; done?: boolean }[];
  link?: { type: string; id: string; start?: string | null } | null;
  target?: Target;
  aboutPlayerId?: string | null;
};

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      (data && typeof data.message === "string" && data.message) ||
        `Request failed (${res.status})`,
    );
  }
  return data as T;
}

export const todosApi = {
  list: () => call<TodoList>("/api/todos"),
  assigned: () => call<{ groups: AssignedGroup[] }>("/api/todos/assigned"),
  forPlayer: (playerId: string) =>
    call<{ todos: Todo[] }>(
      `/api/todos/player/${encodeURIComponent(playerId)}`,
    ),
  targets: () => call<Targets>("/api/todos/targets"),
  linkOptions: (target: { playerId?: string; teamId?: string }) => {
    const params = new URLSearchParams();
    if (target.playerId) params.set("playerId", target.playerId);
    if (target.teamId) params.set("teamId", target.teamId);
    const query = params.toString();
    return call<{ options: LinkOption[] }>(
      `/api/todos/link-options${query ? `?${query}` : ""}`,
    );
  },
  create: (input: TodoInput) =>
    call<{ groupId: string; todos: Todo[] }>("/api/todos", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  update: (
    id: string,
    input: Partial<TodoInput> & {
      status?: "OPEN" | "DONE";
      doneNote?: string | null;
    },
  ) =>
    call<Todo>(`/api/todos/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    }),
  remove: (id: string, scope: "group" | "one" = "group") =>
    call<{ ok: true }>(`/api/todos/${encodeURIComponent(id)}?scope=${scope}`, {
      method: "DELETE",
    }),
  check: (key: string, done: boolean) =>
    call<unknown>("/api/todos/check", {
      method: "POST",
      body: JSON.stringify({ key, done }),
    }),
};

export const KIND_META: Record<
  ItemKind,
  { emoji: string; label: string; tint: string }
> = {
  todo: { emoji: "📝", label: "To-do", tint: "bg-amber-50 text-amber-800" },
  training: {
    emoji: "👥",
    label: "Team training",
    tint: "bg-emerald-50 text-emerald-800",
  },
  window: {
    emoji: "🏌️",
    label: "Training window",
    tint: "bg-green-50 text-green-800",
  },
  session: { emoji: "📋", label: "Session", tint: "bg-blue-50 text-blue-800" },
  event: { emoji: "📣", label: "Event", tint: "bg-cyan-50 text-cyan-800" },
  mission: {
    emoji: "🎯",
    label: "Mission",
    tint: "bg-violet-50 text-violet-800",
  },
  question: {
    emoji: "❓",
    label: "Question",
    tint: "bg-orange-50 text-orange-800",
  },
  review: {
    emoji: "⭐",
    label: "Feedback",
    tint: "bg-yellow-50 text-yellow-800",
  },
};

export type Bucket =
  | "overdue"
  | "today"
  | "tomorrow"
  | "week"
  | "later"
  | "undated"
  | "done";

export const BUCKET_LABEL: Record<Bucket, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "Next 7 days",
  later: "Later",
  undated: "No date",
  done: "Done",
};

/** YYYY-MM-DD of a date in the browser's time zone. */
export function dayKey(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

/** The calendar day of a due value ("all day" items are stored at 12:00 UTC). */
export function dueDay(item: { due: string | null; allDay: boolean }) {
  if (!item.due) return null;
  return item.allDay ? item.due.slice(0, 10) : dayKey(new Date(item.due));
}

export function bucketOf(item: TodoItem, now: Date): Bucket {
  if (item.done) return "done";
  const day = dueDay(item);
  if (!day) return "undated";
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000));
  const week = dayKey(new Date(now.getTime() + 7 * 86_400_000));
  if (day < today) return "overdue";
  // Timed items earlier today that already ended count as overdue too.
  if (
    day === today &&
    !item.allDay &&
    item.kind === "todo" &&
    new Date(item.due as string) < now
  ) {
    return "overdue";
  }
  if (day === today) return "today";
  if (day === tomorrow) return "tomorrow";
  if (day <= week) return "week";
  return "later";
}

export function dueLabel(
  item: { due: string | null; allDay: boolean; end?: string | null },
  now: Date,
) {
  if (!item.due) return null;
  const day = dueDay(item) as string;
  const today = dayKey(now);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000));
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000));
  const date = new Date(item.allDay ? `${day}T12:00:00` : item.due);
  const dayText =
    day === today
      ? "Today"
      : day === tomorrow
        ? "Tomorrow"
        : day === yesterday
          ? "Yesterday"
          : date.toLocaleDateString(undefined, {
              weekday: "short",
              day: "numeric",
              month: "short",
            });
  if (item.allDay) return dayText;
  const time = (value: string) =>
    new Date(value).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  return `${dayText} · ${time(item.due)}${item.end ? `–${time(item.end)}` : ""}`;
}

export function linkHref(
  link: TodoLink,
  viewerIsCoach: boolean,
  playerId?: string | null,
) {
  switch (link.type) {
    case "video":
      return viewerIsCoach && playerId
        ? `/videos?player=${encodeURIComponent(playerId)}&open=${encodeURIComponent(link.id)}`
        : `/videos?open=${encodeURIComponent(link.id)}`;
    case "assignment":
      return viewerIsCoach
        ? null
        : `/dashboard?play=${encodeURIComponent(link.id)}`;
    default:
      return "/calendar";
  }
}

export const LINK_EMOJI: Record<TodoLink["type"], string> = {
  slot: "👥",
  "team-event": "📣",
  tournament: "🏆",
  assignment: "🎯",
  video: "🎬",
};
