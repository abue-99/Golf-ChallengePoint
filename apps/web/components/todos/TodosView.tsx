"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ListTodo, Plus } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { PersonAvatar } from "@/components/game/bits";
import {
  BUCKET_LABEL,
  bucketOf,
  dueLabel,
  todosApi,
  type AssignedGroup,
  type Bucket,
  type Target,
  type Todo,
  type TodoItem,
  type TodoList,
} from "@/lib/todos";
import TodoRow from "./TodoRow";
import TodoDetail from "./TodoDetail";
import TodoComposer from "./TodoComposer";

const ORDER: Bucket[] = [
  "overdue",
  "today",
  "tomorrow",
  "week",
  "later",
  "undated",
  "done",
];
type Filter = "all" | "todos" | "training" | "other";

/** Ticks an item and updates the list optimistically. */
export async function toggleItem(
  item: TodoItem,
  done: boolean,
  setData: (update: (current: TodoList | null) => TodoList | null) => void,
) {
  const apply = (value: boolean) =>
    setData((current) =>
      current
        ? {
            ...current,
            items: current.items.map((entry) =>
              entry.key === item.key
                ? {
                    ...entry,
                    done: value,
                    doneAt: value ? new Date().toISOString() : null,
                    ...(entry.todo
                      ? {
                          todo: {
                            ...entry.todo,
                            status: value ? "DONE" : "OPEN",
                          } as Todo,
                        }
                      : {}),
                  }
                : entry,
            ),
          }
        : current,
    );
  apply(done);
  try {
    await todosApi.check(item.key, done);
    if (done) {
      toast.success(`Done: ${item.title}`, {
        action: {
          label: "Undo",
          onClick: () => void toggleItem(item, false, setData),
        },
      });
    }
  } catch (err) {
    apply(!done);
    toast.error(err instanceof Error ? err.message : "Could not save");
  }
}

/**
 * The to-do list of players and coaches: own to-dos, to-dos from coaches,
 * trainings and windows, missions with a due date and things waiting for an
 * answer. Coaches also see what they gave to players ("Assigned").
 * `?open=<todoId>` opens a to-do, `?new=1&player=<id>|team=<id>` the composer.
 */
export default function TodosView() {
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("open");
  const [data, setData] = useState<TodoList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"mine" | "assigned">(
    params.get("tab") === "assigned" ? "assigned" : "mine",
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [showDone, setShowDone] = useState(false);
  const [composer, setComposer] = useState<{
    target?: Target;
    editing?: Todo | null;
  } | null>(() => {
    if (params.get("new") !== "1") return null;
    const player = params.get("player");
    const team = params.get("team");
    return {
      target: player
        ? { type: "player", id: player }
        : team
          ? { type: "team", id: team }
          : undefined,
    };
  });
  const [open, setOpen] = useState<Todo | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [assignedKey, setAssignedKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await todosApi.list());
      setNow(new Date());
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "To-dos could not be loaded",
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    todosApi
      .list()
      .then((result) => {
        if (!active) return;
        setData(result);
        if (openId) {
          const found = result.items.find(
            (item) => item.todo?.id === openId,
          )?.todo;
          if (found) setOpen(found);
        }
      })
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "To-dos could not be loaded",
          ),
      );
    const timer = setInterval(() => {
      if (!document.hidden) {
        todosApi
          .list()
          .then((result) => active && setData(result))
          .catch(() => undefined);
      }
    }, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [openId]);

  const isCoach = data?.viewerRole === "COACH";

  const grouped = useMemo(() => {
    const map = new Map<Bucket, TodoItem[]>();
    for (const item of data?.items ?? []) {
      if (filter === "todos" && item.kind !== "todo") continue;
      if (
        filter === "training" &&
        !["training", "window", "session"].includes(item.kind)
      )
        continue;
      if (
        filter === "other" &&
        ["todo", "training", "window", "session"].includes(item.kind)
      )
        continue;
      const bucket = bucketOf(item, now);
      const list = map.get(bucket) ?? [];
      list.push(item);
      map.set(bucket, list);
    }
    return map;
  }, [data, filter, now]);

  const openCount = (data?.items ?? []).filter((item) => !item.done).length;

  const closeDetail = () => {
    setOpen(null);
    if (openId) router.replace("/todos", { scroll: false });
  };

  if (error && !data) {
    return (
      <p className="mx-auto max-w-lg rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8">
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <ListTodo className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-black text-slate-900">To-dos</h1>
          <p className="text-xs text-slate-500">
            {data ? `${openCount} open` : "Loading…"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposer({})}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> New
        </button>
      </header>

      {isCoach ? (
        <div className="flex rounded-2xl bg-slate-200/70 p-1">
          {(
            [
              ["mine", "My list"],
              ["assigned", "Given to players"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                "min-h-11 flex-1 rounded-xl text-sm font-bold",
                tab === key
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "assigned" && isCoach ? (
        <AssignedView
          key={assignedKey}
          now={now}
          openId={openId}
          onEdit={(todo) => setComposer({ editing: todo })}
        />
      ) : !data ? (
        <div className="h-64 animate-pulse rounded-3xl bg-slate-200" />
      ) : (
        <>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {(
              [
                ["all", "All"],
                ["todos", "📝 To-dos"],
                ["training", "👥 Trainings"],
                ["other", isCoach ? "⭐ Feedback" : "🎯 Missions & questions"],
              ] as [Filter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  "min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold",
                  filter === key
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-700 shadow-sm",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {openCount === 0 && filter === "all" ? (
            <section className="rounded-3xl bg-white p-6 text-center shadow-sm">
              <p className="text-4xl">🎉</p>
              <p className="mt-2 font-bold text-slate-900">All done</p>
              <p className="mt-1 text-sm text-slate-500">
                {isCoach
                  ? "Give your players a to-do – for one player or the whole team."
                  : "Nothing open right now. Add your own to-dos to stay on track."}
              </p>
            </section>
          ) : null}

          {ORDER.map((bucket) => {
            const items = grouped.get(bucket);
            if (!items?.length) return null;
            if (bucket === "done") {
              return (
                <section key={bucket} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowDone((value) => !value)}
                    className="flex min-h-11 w-full items-center gap-2 px-1 text-left text-xs font-bold uppercase tracking-wider text-slate-500"
                    aria-expanded={showDone}
                  >
                    {BUCKET_LABEL[bucket]} ({items.length})
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 transition-transform",
                        showDone && "rotate-180",
                      )}
                    />
                  </button>
                  {showDone ? (
                    <ul className="space-y-2">
                      {items.map((item) => (
                        <li key={item.key}>
                          <TodoRow
                            item={item}
                            now={now}
                            onToggle={(entry, done) =>
                              toggleItem(entry, done, setData)
                            }
                            onOpen={(entry) =>
                              entry.todo && setOpen(entry.todo)
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              );
            }
            return (
              <section key={bucket} className="space-y-2">
                <h2
                  className={cn(
                    "px-1 text-xs font-bold uppercase tracking-wider",
                    bucket === "overdue" ? "text-rose-600" : "text-slate-500",
                  )}
                >
                  {BUCKET_LABEL[bucket]} · {items.length}
                </h2>
                <ul className="space-y-2">
                  {items.map((item) => (
                    <li key={item.key}>
                      <TodoRow
                        item={item}
                        now={now}
                        onToggle={(entry, done) =>
                          toggleItem(entry, done, setData)
                        }
                        onOpen={(entry) => entry.todo && setOpen(entry.todo)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}

      {open && data ? (
        <TodoDetail
          key={open.id}
          todo={open}
          viewerId={data.viewerId}
          viewerIsCoach={isCoach}
          now={now}
          onClose={closeDetail}
          onChanged={() => void load()}
          onEdit={() => {
            setComposer({ editing: open });
            setOpen(null);
          }}
        />
      ) : null}
      {composer ? (
        <TodoComposer
          isCoach={isCoach}
          now={now}
          initialTarget={composer.target}
          editing={composer.editing}
          onClose={() => setComposer(null)}
          onSaved={() => {
            const target = composer.target;
            setComposer(null);
            void load();
            setAssignedKey((value) => value + 1);
            if (isCoach && target && target.type !== "self") setTab("assigned");
            toast.success(composer.editing ? "To-do saved" : "To-do added");
          }}
        />
      ) : null}
    </div>
  );
}

/** Coach: to-dos given to players and teams with who is done. */
function AssignedView({
  now,
  openId,
  onEdit,
}: {
  now: Date;
  openId: string | null;
  onEdit: (todo: Todo) => void;
}) {
  const [groups, setGroups] = useState<AssignedGroup[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(() => {
    todosApi
      .assigned()
      .then((data) => {
        setGroups(data.groups);
        if (openId) {
          const group = data.groups.find((entry) =>
            entry.assignees.some((a) => a.todoId === openId),
          );
          if (group) setExpanded(group.groupId);
        }
      })
      .catch(() => setGroups([]));
  }, [openId]);

  useEffect(() => {
    load();
  }, [load]);

  if (!groups)
    return <div className="h-64 animate-pulse rounded-3xl bg-slate-200" />;
  if (!groups.length) {
    return (
      <p className="rounded-3xl bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        You have not given any to-dos yet. Tap “New” and choose a player or a
        team.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {groups.map((group) => {
        const isOpen = expanded === group.groupId;
        const due = dueLabel(
          { due: group.todo.dueAt, allDay: group.todo.allDay },
          now,
        );
        const allDone = group.done === group.total;
        return (
          <li
            key={group.groupId}
            className="overflow-hidden rounded-2xl bg-white shadow-sm"
          >
            <button
              type="button"
              onClick={() => setExpanded(isOpen ? null : group.groupId)}
              aria-expanded={isOpen}
              className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left"
            >
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "truncate text-sm font-bold",
                    allDone ? "text-slate-400 line-through" : "text-slate-900",
                  )}
                >
                  {group.todo.title}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[
                    group.team
                      ? `${group.team.icon ?? "👥"} ${group.team.shortName}`
                      : personName(group.assignees[0]?.person),
                    due,
                    group.todo.link?.title,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${(group.done / group.total) * 100}%` }}
                  />
                </div>
              </div>
              <span
                className={cn(
                  "shrink-0 text-sm font-black",
                  allDone ? "text-emerald-600" : "text-slate-700",
                )}
              >
                {group.done}/{group.total}
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-slate-400 transition-transform",
                  isOpen && "rotate-180",
                )}
              />
            </button>
            {isOpen ? (
              <div className="space-y-2 border-t border-slate-100 px-4 py-3">
                {group.todo.note ? (
                  <p className="whitespace-pre-wrap text-sm text-slate-600">
                    {group.todo.note}
                  </p>
                ) : null}
                <ul className="divide-y divide-slate-100">
                  {group.assignees.map((entry) => (
                    <li
                      key={entry.todoId}
                      className="flex items-center gap-3 py-2"
                    >
                      <PersonAvatar person={entry.person} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {personName(entry.person)}
                        </p>
                        {entry.doneNote ? (
                          <p className="truncate text-xs text-emerald-700">
                            “{entry.doneNote}”
                          </p>
                        ) : entry.checklist.length ? (
                          <p className="text-xs text-slate-500">
                            {entry.checklist.filter((item) => item.done).length}
                            /{entry.checklist.length} ticked
                          </p>
                        ) : null}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-xs font-bold",
                          entry.done
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500",
                        )}
                      >
                        {entry.done ? "✓ Done" : "Open"}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEdit(group.todo)}
                    className="min-h-11 flex-1 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (deleting === group.groupId) {
                        void todosApi.remove(group.todo.id, "group").then(load);
                        setDeleting(null);
                      } else {
                        setDeleting(group.groupId);
                      }
                    }}
                    className={cn(
                      "min-h-11 rounded-2xl px-4 text-sm font-bold",
                      deleting === group.groupId
                        ? "bg-rose-600 text-white"
                        : "text-rose-700",
                    )}
                  >
                    {deleting === group.groupId
                      ? "Tap again to delete"
                      : "Delete"}
                  </button>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
