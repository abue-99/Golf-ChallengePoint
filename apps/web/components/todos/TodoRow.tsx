"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { bucketOf, dueLabel, KIND_META, type TodoItem } from "@/lib/todos";

/** Round tick button (44 px touch target). */
export function TickButton({
  done,
  busy,
  disabled,
  onClick,
  label,
}: {
  done: boolean;
  busy?: boolean;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      disabled={disabled || busy}
      aria-pressed={done}
      aria-label={label}
      className="flex h-11 w-11 shrink-0 items-center justify-center"
    >
      <span
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors",
          done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-slate-300 bg-white",
          disabled && !done ? "border-dashed" : "",
        )}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
        ) : done ? (
          <Check className="h-4 w-4" strokeWidth={3} />
        ) : null}
      </span>
    </button>
  );
}

/**
 * One line of the to-do list: tick (if the item can be ticked here), kind,
 * title, subtitle and due time. Tapping opens the to-do or the linked page.
 */
export default function TodoRow({
  item,
  now,
  onToggle,
  onOpen,
  compact = false,
}: {
  item: TodoItem;
  now: Date;
  onToggle: (item: TodoItem, done: boolean) => Promise<void>;
  onOpen?: (item: TodoItem) => void;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const meta = KIND_META[item.kind];
  const overdue = bucketOf(item, now) === "overdue";
  const due = dueLabel(item, now);

  const body = (
    <>
      <span className="min-w-0 flex-1 py-2.5">
        <span
          className={cn(
            "block truncate text-[15px] font-semibold leading-snug md:text-sm",
            item.done ? "text-slate-400 line-through" : "text-slate-900",
          )}
        >
          <span className="mr-1.5" aria-hidden>
            {meta.emoji}
          </span>
          {item.title}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
          {due ? (
            <span
              className={cn(
                "font-semibold",
                overdue ? "text-rose-600" : "text-slate-500",
              )}
            >
              {due}
            </span>
          ) : null}
          {item.subtitle && !compact ? (
            <span className="truncate text-slate-500">{item.subtitle}</span>
          ) : null}
        </span>
      </span>
      {item.href || onOpen ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
      ) : null}
    </>
  );

  const toggle = async () => {
    setBusy(true);
    try {
      await onToggle(item, !item.done);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={cn(
        "flex min-h-14 items-center gap-1 rounded-2xl bg-white pr-3 shadow-sm",
        item.done && "opacity-80",
      )}
    >
      {item.canToggle ? (
        <TickButton
          done={item.done}
          busy={busy}
          onClick={() => void toggle()}
          label={
            item.done
              ? `Mark "${item.title}" as not done`
              : `Mark "${item.title}" as done`
          }
        />
      ) : (
        <span className="flex h-11 min-w-11 shrink-0 items-center justify-center">
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
              meta.tint,
            )}
          >
            {meta.label.split(" ")[0]}
          </span>
        </span>
      )}
      {item.kind === "todo" && onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {body}
        </button>
      ) : item.href ? (
        <Link
          href={item.href}
          className="flex min-w-0 flex-1 items-center gap-2"
        >
          {body}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-2">{body}</div>
      )}
    </div>
  );
}
