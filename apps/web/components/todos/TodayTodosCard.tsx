"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, ListTodo, Plus } from "lucide-react";
import { bucketOf, todosApi, type TodoItem, type TodoList } from "@/lib/todos";
import TodoRow from "./TodoRow";
import { toggleItem } from "./TodosView";

/** Home card: what is due up to tomorrow (overdue first), tickable in place. */
export default function TodayTodosCard() {
  const [data, setData] = useState<TodoList | null>(null);
  const [now, setNow] = useState(() => new Date());
  // Items ticked on this card stay visible (crossed out) until reload.
  const [ticked, setTicked] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    todosApi
      .list()
      .then((result) => {
        if (!active) return;
        setData(result);
        setNow(new Date());
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!data) return null;
  const open = data.items.filter((item) => !item.done);
  const isSoon = (item: TodoItem) =>
    ["overdue", "today", "tomorrow"].includes(
      bucketOf({ ...item, done: false }, now),
    );
  const shown = data.items
    .filter((item) => isSoon(item) && (!item.done || ticked.has(item.key)))
    .slice(0, 5);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
          <ListTodo className="h-4 w-4" /> To do · today & tomorrow
        </h2>
        <Link
          href="/todos?new=1"
          aria-label="New to-do"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-emerald-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
        </Link>
      </div>
      {shown.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
          Nothing due until tomorrow. 👍
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map((item) => (
            <li key={item.key}>
              <TodoRow
                item={item}
                now={now}
                compact
                onToggle={(entry, done) => {
                  setTicked((current) => new Set(current).add(entry.key));
                  return toggleItem(entry, done, setData);
                }}
                onOpen={(entry) =>
                  entry.todo &&
                  window.location.assign(
                    `/todos?open=${encodeURIComponent(entry.todo.id)}`,
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/todos"
        className="flex min-h-11 items-center justify-between rounded-2xl bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm"
      >
        All to-dos ({open.length} open)
        <ChevronRight className="h-4 w-4 text-slate-400" />
      </Link>
    </section>
  );
}
