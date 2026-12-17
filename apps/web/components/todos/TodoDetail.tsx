"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, Loader2, Pencil, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { Sheet } from "@/components/game/bits";
import {
  dueLabel,
  LINK_EMOJI,
  linkHref,
  todosApi,
  type ChecklistItem,
  type Todo,
} from "@/lib/todos";
import { TickButton } from "./TodoRow";

/**
 * A to-do in a sheet. The assignee ticks the checklist, adds a note and marks
 * it done; the creator edits or deletes it.
 */
export default function TodoDetail({
  todo,
  viewerId,
  viewerIsCoach,
  now,
  onClose,
  onChanged,
  onEdit,
}: {
  todo: Todo;
  viewerId: string;
  viewerIsCoach: boolean;
  now: Date;
  onClose: () => void;
  onChanged: (todo: Todo | null) => void;
  onEdit: () => void;
}) {
  const [current, setCurrent] = useState(todo);
  const [doneNote, setDoneNote] = useState(todo.doneNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isAssignee = current.assignee.id === viewerId;
  const done = current.status === "DONE";
  const due = dueLabel({ due: current.dueAt, allDay: current.allDay }, now);
  const href = current.link
    ? linkHref(current.link, viewerIsCoach, current.assignee.id)
    : null;

  async function save(patch: Parameters<typeof todosApi.update>[1]) {
    setBusy(true);
    setError(null);
    try {
      const updated = await todosApi.update(current.id, patch);
      setCurrent(updated);
      onChanged(updated);
      return updated;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function tick(item: ChecklistItem) {
    const checklist = current.checklist.map((entry) =>
      entry.id === item.id ? { ...entry, done: !entry.done } : entry,
    );
    setCurrent({ ...current, checklist });
    await save({ checklist });
  }

  async function remove() {
    setBusy(true);
    try {
      await todosApi.remove(current.id, "group");
      onChanged(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
      setBusy(false);
    }
  }

  const footer = isAssignee ? (
    <div className="space-y-2">
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {!done && current.fromSomeoneElse ? (
        <input
          value={doneNote}
          maxLength={500}
          onChange={(event) => setDoneNote(event.target.value)}
          placeholder={`Note for ${current.createdBy.firstName ?? "your coach"} (optional)`}
          className="h-11 w-full rounded-xl border border-slate-200 px-3 text-[16px] outline-none focus:border-emerald-500 md:text-sm"
        />
      ) : null}
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void save(
            done
              ? { status: "OPEN" }
              : {
                  status: "DONE",
                  ...(doneNote.trim() ? { doneNote: doneNote.trim() } : {}),
                },
          ).then((updated) => {
            if (updated?.status === "DONE") onClose();
          })
        }
        className={cn(
          "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold",
          done ? "bg-slate-100 text-slate-700" : "bg-emerald-600 text-white",
        )}
      >
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
        {done ? "Mark as not done" : "Mark as done"}
      </button>
    </div>
  ) : error ? (
    <p className="text-sm text-rose-700">{error}</p>
  ) : null;

  return (
    <Sheet
      title={
        <span className="flex items-center gap-2">
          <span className={cn(done && "text-slate-400 line-through")}>
            {current.title}
          </span>
        </span>
      }
      onClose={onClose}
      footer={footer}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          {current.fromSomeoneElse ? (
            <span className="rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
              From {personName(current.createdBy)}
            </span>
          ) : null}
          {current.team ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
              <Users className="h-3 w-3" /> {current.team.icon}{" "}
              {current.team.shortName}
            </span>
          ) : null}
          {current.aboutPlayer ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
              About {personName(current.aboutPlayer)}
            </span>
          ) : null}
          {due ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
              <CalendarClock className="h-3 w-3" /> {due}
            </span>
          ) : null}
        </div>

        {current.link ? (
          href ? (
            <Link
              href={href}
              className="flex min-h-12 items-center gap-3 rounded-2xl border border-slate-200 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span className="text-lg">{LINK_EMOJI[current.link.type]}</span>
              <span className="min-w-0 flex-1 truncate">
                {current.link.title}
                {current.link.start ? (
                  <span className="block text-xs font-normal text-slate-500">
                    {dueLabel({ due: current.link.start, allDay: false }, now)}
                  </span>
                ) : null}
              </span>
            </Link>
          ) : (
            <p className="flex min-h-12 items-center gap-3 rounded-2xl border border-slate-200 px-3 text-sm font-semibold text-slate-800">
              <span className="text-lg">{LINK_EMOJI[current.link.type]}</span>
              {current.link.title}
            </p>
          )
        ) : null}

        {current.note ? (
          <p className="whitespace-pre-wrap rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">
            {current.note}
          </p>
        ) : null}

        {current.checklist.length ? (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {current.checklist.map((item) => (
              <li key={item.id} className="flex items-center gap-1 pr-3">
                {isAssignee ? (
                  <TickButton
                    done={item.done}
                    disabled={busy}
                    onClick={() => void tick(item)}
                    label={item.text}
                  />
                ) : (
                  <span className="flex h-11 w-11 items-center justify-center text-slate-300">
                    •
                  </span>
                )}
                <span
                  className={cn(
                    "py-2 text-sm",
                    item.done
                      ? "text-slate-400 line-through"
                      : "text-slate-800",
                  )}
                >
                  {item.text}
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        {done && current.doneNote ? (
          <p className="rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900">
            ✓ {current.doneNote}
          </p>
        ) : null}

        {current.canEdit ? (
          confirmDelete ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-11 flex-1 rounded-2xl bg-slate-100 text-sm font-bold text-slate-700"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => void remove()}
                className="min-h-11 flex-1 rounded-2xl bg-rose-600 text-sm font-bold text-white"
              >
                Delete{current.team ? " for the whole team" : ""}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onEdit}
                className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 text-sm font-bold text-slate-700"
              >
                <Pencil className="h-4 w-4" /> Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold text-rose-700"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </div>
          )
        ) : null}
      </div>
    </Sheet>
  );
}
