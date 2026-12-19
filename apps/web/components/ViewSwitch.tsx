"use client";

import { useState } from "react";
import { ClipboardList, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export type AppView = "COACH" | "PLAYER";

const OPTIONS: { view: AppView; label: string; icon: typeof Flag }[] = [
  { view: "COACH", label: "Coach", icon: ClipboardList },
  { view: "PLAYER", label: "Player", icon: Flag },
];

/**
 * Coach ↔ player view in the header (coaches and club admins only).
 * The player view is the coach's own player app: own missions, rounds,
 * videos, to-dos and XP. Switching reloads the app in the new view.
 */
export default function ViewSwitch({ view }: { view: AppView }) {
  const [pending, setPending] = useState<AppView | null>(null);

  async function choose(next: AppView) {
    if (next === view || pending) return;
    setPending(next);
    try {
      const res = await fetch("/api/auth/view", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ view: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message ?? "Could not switch the view");
      }
      // Full reload: layout, navigation and all data follow the new role.
      window.location.assign("/dashboard");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not switch the view",
      );
      setPending(null);
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label="View"
      className="flex items-center rounded-full bg-black/20 p-0.5"
    >
      {OPTIONS.map(({ view: option, label, icon: Icon }) => {
        const active = option === view;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${label} view`}
            title={`${label} view`}
            disabled={pending !== null}
            onClick={() => void choose(option)}
            className={cn(
              "flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition sm:px-3",
              active
                ? "bg-white text-green-800 shadow-sm"
                : "text-white/85 hover:bg-white/15",
            )}
          >
            {pending === option ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Icon className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
