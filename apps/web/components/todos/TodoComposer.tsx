"use client";

import { useEffect, useState } from "react";
import { Link2, Loader2, Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { Sheet } from "@/components/game/bits";
import {
  dayKey,
  dueLabel,
  LINK_EMOJI,
  todosApi,
  type LinkOption,
  type Target,
  type Targets,
  type Todo,
  type TodoInput,
} from "@/lib/todos";

type DueMode = "none" | "today" | "tomorrow" | "weekend" | "pick";

function weekendDay(now: Date) {
  const day = now.getDay(); // 0 = Sunday
  const toSaturday = day === 6 ? 7 : (6 - day + 7) % 7 || 7;
  return dayKey(new Date(now.getTime() + toSaturday * 86_400_000));
}

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] text-slate-900 outline-none focus:border-emerald-500 md:text-sm";

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold",
        active ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Create or edit a to-do. Coaches choose who gets it (themselves, a player
 * or a whole team); players always write for themselves.
 */
export default function TodoComposer({
  isCoach,
  now,
  initialTarget,
  editing,
  onClose,
  onSaved,
}: {
  isCoach: boolean;
  now: Date;
  initialTarget?: Target;
  /** Edit an existing to-do (creator only). */
  editing?: Todo | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  const [target, setTarget] = useState<Target>(
    editing
      ? editing.team
        ? { type: "team", id: editing.team.id }
        : editing.fromSomeoneElse
          ? { type: "player", id: editing.assignee.id }
          : { type: "self" }
      : (initialTarget ?? { type: "self" }),
  );
  const [aboutPlayerId, setAboutPlayerId] = useState<string>(
    editing?.aboutPlayer?.id ?? "",
  );
  const initialDay = editing?.dueAt
    ? editing.allDay
      ? editing.dueAt.slice(0, 10)
      : dayKey(new Date(editing.dueAt))
    : "";
  const [dueMode, setDueMode] = useState<DueMode>(
    editing?.dueAt ? "pick" : "none",
  );
  const [pickDay, setPickDay] = useState(initialDay || dayKey(now));
  const [time, setTime] = useState(
    editing?.dueAt && !editing.allDay
      ? new Date(editing.dueAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : "",
  );
  const [checklist, setChecklist] = useState(
    (editing?.checklist ?? []).map((item) => ({
      id: item.id as string | undefined,
      text: item.text,
    })),
  );
  const [newItem, setNewItem] = useState("");
  const [link, setLink] = useState<LinkOption | null>(
    editing?.link
      ? {
          type: editing.link.type,
          id: editing.link.id,
          start: editing.link.start,
          title: editing.link.title ?? "",
          subtitle: null,
        }
      : null,
  );
  const [linkPicking, setLinkPicking] = useState(false);
  const [targets, setTargets] = useState<Targets | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isCoach) return;
    let active = true;
    todosApi
      .targets()
      .then((data) => active && setTargets(data))
      .catch(() => active && setTargets({ players: [], teams: [] }));
    return () => {
      active = false;
    };
  }, [isCoach]);

  const day =
    dueMode === "today"
      ? dayKey(now)
      : dueMode === "tomorrow"
        ? dayKey(new Date(now.getTime() + 86_400_000))
        : dueMode === "weekend"
          ? weekendDay(now)
          : dueMode === "pick"
            ? pickDay
            : null;

  async function save() {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Give the to-do a title");
      return;
    }
    const items = [
      ...checklist,
      ...(newItem.trim() ? [{ id: undefined, text: newItem.trim() }] : []),
    ]
      .filter((item) => item.text.trim())
      .map((item) =>
        item.id ? { id: item.id, text: item.text } : { text: item.text },
      );
    const due: Pick<TodoInput, "dueDate" | "dueAt"> = !day
      ? { dueDate: null, dueAt: null }
      : time
        ? { dueAt: new Date(`${day}T${time}:00`).toISOString(), dueDate: null }
        : { dueDate: day, dueAt: null };
    const input: TodoInput = {
      title: cleanTitle,
      note: note.trim() || null,
      ...due,
      checklist: items,
      link: link ? { type: link.type, id: link.id, start: link.start } : null,
    };
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await todosApi.update(editing.id, input);
      } else {
        await todosApi.create({
          ...input,
          target,
          aboutPlayerId:
            target.type === "self" && aboutPlayerId ? aboutPlayerId : null,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setSaving(false);
    }
  }

  return (
    <Sheet
      title={editing ? "Edit to-do" : "New to-do"}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error ? (
            <p className="text-sm font-medium text-rose-700">{error}</p>
          ) : null}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-bold text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            {editing
              ? "Save"
              : target.type === "team"
                ? `Give to ${targets?.teams.find((team) => team.id === target.id)?.memberCount ?? ""} players`
                : target.type === "player"
                  ? "Give to player"
                  : "Add to my list"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <input
          autoFocus
          value={title}
          maxLength={120}
          placeholder={
            isCoach
              ? "e.g. Bring your rangefinder"
              : "e.g. 30 min putting drill"
          }
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save();
          }}
          className={cn(inputClass, "text-lg font-semibold")}
        />

        {isCoach && !editing ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              For
            </p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              <Chip
                active={target.type === "self"}
                onClick={() => setTarget({ type: "self" })}
              >
                Me
              </Chip>
              {targets?.teams.map((team) => (
                <Chip
                  key={team.id}
                  active={target.type === "team" && target.id === team.id}
                  onClick={() => {
                    setTarget({ type: "team", id: team.id });
                    setLink(null);
                  }}
                >
                  {team.icon ?? "👥"} {team.shortName}
                </Chip>
              ))}
            </div>
            <select
              value={target.type === "player" ? target.id : ""}
              onChange={(event) => {
                setTarget(
                  event.target.value
                    ? { type: "player", id: event.target.value }
                    : { type: "self" },
                );
                setLink(null);
              }}
              className={inputClass}
              aria-label="Player"
            >
              <option value="">… or one player</option>
              {targets?.players.map((player) => (
                <option key={player.id} value={player.id}>
                  {personName(player)}
                </option>
              ))}
            </select>
            {target.type === "self" ? (
              <select
                value={aboutPlayerId}
                onChange={(event) => setAboutPlayerId(event.target.value)}
                className={inputClass}
                aria-label="About a player"
              >
                <option value="">Not about a player</option>
                {targets?.players.map((player) => (
                  <option key={player.id} value={player.id}>
                    About {personName(player)}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Due
          </p>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {(
              [
                ["none", "No date"],
                ["today", "Today"],
                ["tomorrow", "Tomorrow"],
                ["weekend", "Weekend"],
                ["pick", "Pick a day"],
              ] as [DueMode, string][]
            ).map(([mode, label]) => (
              <Chip
                key={mode}
                active={dueMode === mode}
                onClick={() => setDueMode(mode)}
              >
                {label}
              </Chip>
            ))}
          </div>
          {dueMode !== "none" ? (
            <div className="grid grid-cols-2 gap-2">
              {dueMode === "pick" ? (
                <input
                  type="date"
                  value={pickDay}
                  onChange={(event) => setPickDay(event.target.value)}
                  className={inputClass}
                  aria-label="Due day"
                />
              ) : (
                <p className="flex h-12 items-center rounded-xl bg-slate-50 px-3 text-sm text-slate-600">
                  {day
                    ? dueLabel(
                        { due: `${day}T12:00:00.000Z`, allDay: true },
                        now,
                      )
                    : ""}
                </p>
              )}
              <input
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                className={inputClass}
                aria-label="Time (optional)"
              />
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Linked to
          </p>
          {link ? (
            <div className="flex min-h-12 items-center gap-3 rounded-2xl border border-slate-200 px-3">
              <span className="text-lg">{LINK_EMOJI[link.type]}</span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block truncate font-semibold text-slate-800">
                  {link.title}
                </span>
                {link.start ? (
                  <span className="block text-xs text-slate-500">
                    {dueLabel({ due: link.start, allDay: false }, now)}
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => setLink(null)}
                aria-label="Remove link"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLinkPicking(true)}
              className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-dashed border-slate-300 px-3 text-sm font-semibold text-slate-600"
            >
              <Link2 className="h-4 w-4" /> Training, event, tournament, mission
              or video
            </button>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Checklist
          </p>
          {checklist.map((item, index) => (
            <div
              key={item.id ?? `new-${index}`}
              className="flex items-center gap-2"
            >
              <input
                value={item.text}
                maxLength={200}
                onChange={(event) =>
                  setChecklist((list) =>
                    list.map((entry, i) =>
                      i === index
                        ? { ...entry, text: event.target.value }
                        : entry,
                    ),
                  )
                }
                className={inputClass}
                aria-label={`Checklist item ${index + 1}`}
              />
              <button
                type="button"
                onClick={() =>
                  setChecklist((list) => list.filter((_, i) => i !== index))
                }
                aria-label="Remove item"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          {checklist.length < 20 ? (
            <div className="flex items-center gap-2">
              <input
                value={newItem}
                maxLength={200}
                placeholder="Add an item"
                onChange={(event) => setNewItem(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && newItem.trim()) {
                    event.preventDefault();
                    setChecklist((list) => [
                      ...list,
                      { id: undefined, text: newItem.trim() },
                    ]);
                    setNewItem("");
                  }
                }}
                className={inputClass}
                aria-label="New checklist item"
              />
              <button
                type="button"
                disabled={!newItem.trim()}
                onClick={() => {
                  setChecklist((list) => [
                    ...list,
                    { id: undefined, text: newItem.trim() },
                  ]);
                  setNewItem("");
                }}
                aria-label="Add item"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>

        <textarea
          value={note}
          maxLength={2000}
          rows={3}
          placeholder="Note (optional)"
          onChange={(event) => setNote(event.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[16px] outline-none focus:border-emerald-500 md:text-sm"
        />
      </div>

      {linkPicking ? (
        <LinkPicker
          target={
            target.type === "team"
              ? { teamId: target.id }
              : target.type === "player"
                ? { playerId: target.id }
                : {}
          }
          now={now}
          onClose={() => setLinkPicking(false)}
          onPick={(option) => {
            setLink(option);
            setLinkPicking(false);
            // A training date also sets the due time, unless one was chosen.
            if (option.start && dueMode === "none" && option.type !== "video") {
              setDueMode("pick");
              setPickDay(dayKey(new Date(option.start)));
            }
          }}
        />
      ) : null}
    </Sheet>
  );
}

function LinkPicker({
  target,
  now,
  onClose,
  onPick,
}: {
  target: { playerId?: string; teamId?: string };
  now: Date;
  onClose: () => void;
  onPick: (option: LinkOption) => void;
}) {
  const [options, setOptions] = useState<LinkOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${target.playerId ?? ""}|${target.teamId ?? ""}`;
  useEffect(() => {
    let active = true;
    const [playerId, teamId] = key.split("|");
    todosApi
      .linkOptions({
        playerId: playerId || undefined,
        teamId: teamId || undefined,
      })
      .then((data) => active && setOptions(data.options))
      .catch((err: unknown) => {
        if (!active) return;
        setOptions([]);
        setError(err instanceof Error ? err.message : "Could not load");
      });
    return () => {
      active = false;
    };
  }, [key]);
  return (
    <Sheet title="Link to…" onClose={onClose}>
      {error ? <p className="mb-2 text-sm text-rose-700">{error}</p> : null}
      {!options ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : options.length === 0 ? (
        <p className="text-sm text-slate-500">
          Nothing to link in the next weeks.
        </p>
      ) : (
        <ul className="space-y-1">
          {options.map((option) => (
            <li key={`${option.type}-${option.id}-${option.start ?? ""}`}>
              <button
                type="button"
                onClick={() => onPick(option)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-slate-50"
              >
                <span className="text-lg">{LINK_EMOJI[option.type]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    {option.title}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {[
                      option.subtitle,
                      option.start && option.type !== "video"
                        ? dueLabel({ due: option.start, allDay: false }, now)
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
