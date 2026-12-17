"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { dueLabel, todosApi, type Todo } from "@/lib/todos";

/** Coach's player panel: to-dos the player got from coaches, with status. */
export default function PlayerTodosSection({ playerId }: { playerId: string }) {
  const [todos, setTodos] = useState<Todo[] | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let active = true;
    todosApi
      .forPlayer(playerId)
      .then((data) => active && setTodos(data.todos))
      .catch(() => active && setTodos([]));
    return () => {
      active = false;
    };
  }, [playerId]);

  const open = (todos ?? []).filter((todo) => todo.status === "OPEN");
  const done = (todos ?? [])
    .filter((todo) => todo.status === "DONE")
    .slice(0, 3);

  return (
    <div className="space-y-2">
      {todos === null ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : open.length === 0 && done.length === 0 ? (
        <p className="text-sm text-slate-500">No to-dos from coaches yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {[...open, ...done].map((todo) => {
            const due = dueLabel({ due: todo.dueAt, allDay: todo.allDay }, now);
            const overdue =
              todo.status === "OPEN" &&
              todo.dueAt &&
              new Date(todo.dueAt) < now &&
              !todo.allDay;
            return (
              <li key={todo.id}>
                <Link
                  href={`/todos?tab=assigned&open=${encodeURIComponent(todo.id)}`}
                  className="flex min-h-12 items-center gap-2 px-3 py-2 hover:bg-slate-50"
                >
                  <span
                    className={cn(
                      "text-base",
                      todo.status === "DONE"
                        ? "text-emerald-600"
                        : "text-slate-300",
                    )}
                  >
                    {todo.status === "DONE" ? "✔" : "○"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-sm font-medium",
                        todo.status === "DONE"
                          ? "text-slate-400 line-through"
                          : "text-slate-800",
                      )}
                    >
                      {todo.title}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {[
                        due ? (overdue ? `Overdue · ${due}` : due) : null,
                        todo.team ? todo.team.shortName : null,
                        todo.canEdit
                          ? null
                          : `by ${personName(todo.createdBy)}`,
                        todo.doneNote ? `“${todo.doneNote}”` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link
        href={`/todos?new=1&player=${encodeURIComponent(playerId)}`}
        className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-700 hover:border-[var(--golf-primary)] hover:text-[var(--golf-primary)]"
      >
        <Plus className="h-4 w-4" /> Give a to-do
      </Link>
    </div>
  );
}
