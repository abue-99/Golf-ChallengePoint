"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Loader2, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/game/bits";
import {
  emptyRound,
  roundsApi,
  roundToInput,
  SCORING_FIELDS,
  todayIso,
  type CountField,
  type OpenTournament,
  type Round,
  type RoundInput,
} from "@/lib/rounds";

/** Number field with large − / + buttons for the phone. */
function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max,
  hint,
  placeholder = "–",
  start,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max: number;
  hint?: string;
  placeholder?: string;
  /** First value of − / + on an empty field. */
  start?: number;
}) {
  const step = (delta: number) => {
    const base =
      value ??
      (start !== undefined ? start - delta : delta > 0 ? min - 1 : min + 1);
    onChange(Math.max(min, Math.min(max, base + delta)));
  };
  return (
    <div className="flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-800">{label}</p>
        {hint ? <p className="text-[11px] text-slate-400">{hint}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => step(-1)}
        aria-label={`${label} minus one`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:bg-slate-200"
      >
        <Minus className="h-4 w-4" />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        value={value ?? ""}
        placeholder={placeholder}
        min={min}
        max={max}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw === "") return onChange(null);
          const number = Math.round(Number(raw));
          if (Number.isFinite(number)) onChange(number);
        }}
        className="h-11 w-16 shrink-0 rounded-xl border border-slate-200 bg-white text-center text-[16px] font-bold text-slate-900 outline-none focus:border-emerald-500"
      />
      <button
        type="button"
        onClick={() => step(1)}
        aria-label={`${label} plus one`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:bg-slate-200"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function Group({
  title,
  children,
  defaultOpen = true,
  summary,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  summary?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl border border-slate-200">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-2 px-4 text-left"
      >
        <span className="flex-1 text-sm font-bold text-slate-900">{title}</span>
        {summary && !open ? (
          <span className="text-xs text-slate-500">{summary}</span>
        ) : null}
        <ChevronDown
          className={cn(
            "h-4 w-4 text-slate-400 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      {open ? (
        <div className="divide-y divide-slate-100 px-4 pb-2">{children}</div>
      ) : null}
    </section>
  );
}

function Toggle<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex rounded-2xl bg-slate-100 p-1">
      {options.map(([key, label]) => (
        <button
          key={String(key)}
          type="button"
          onClick={() => onChange(key)}
          className={cn(
            "min-h-11 flex-1 rounded-xl text-sm font-bold",
            value === key
              ? "bg-white text-slate-900 shadow-sm"
              : "text-slate-500",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const inputClass =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] text-slate-900 outline-none focus:border-emerald-500";

/** Add or edit a round (totals per round). */
export default function RoundForm({
  playerId,
  round,
  tournaments,
  presetTournamentId,
  onClose,
  onSaved,
}: {
  /** Coach entering for a player. */
  playerId: string | null;
  round: Round | null;
  tournaments: OpenTournament[];
  presetTournamentId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const preset =
    tournaments.find((item) => item.id === presetTournamentId) ?? null;
  const [form, setForm] = useState<RoundInput>(() => {
    if (round) return roundToInput(round);
    const base = emptyRound();
    if (preset) {
      const day = new Date(preset.startTime);
      const local = new Date(day.getTime() - day.getTimezoneOffset() * 60000);
      return {
        ...base,
        kind: "TOURNAMENT",
        tournamentId: preset.id,
        playedOn: local.toISOString().slice(0, 10),
        course: preset.location,
      };
    }
    return base;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tournaments to pick: open ones plus the one already linked.
  const tournamentOptions = [
    ...(round?.tournament &&
    !tournaments.some((item) => item.id === round.tournament?.id)
      ? [{ id: round.tournament.id, title: round.tournament.title }]
      : []),
    ...tournaments.map((item) => ({ id: item.id, title: item.title })),
  ];

  const set = <K extends keyof RoundInput>(key: K, value: RoundInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const count = (key: CountField) => (value: number | null) => set(key, value);

  const holes = form.holes;
  const scoringTotal = SCORING_FIELDS.reduce(
    (sum, field) => sum + (form[field.key] ?? 0),
    0,
  );
  const scoringOver = scoringTotal > holes;

  async function save() {
    if (form.score === null) {
      setError("Enter the score");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input = { ...form, ...(playerId ? { playerId } : {}) };
      if (round) await roundsApi.update(round.id, input);
      else await roundsApi.create(input);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setSaving(false);
    }
  }

  return (
    <Sheet
      title={round ? "Edit round" : "Add round"}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error ? (
            <p className="text-sm font-medium text-rose-700">{error}</p>
          ) : null}
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || scoringOver}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-base font-bold text-white disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            {round ? "Save round" : "Save round"}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              Date
            </span>
            <input
              type="date"
              value={form.playedOn}
              max={todayIso()}
              onChange={(event) => set("playedOn", event.target.value)}
              className={inputClass}
            />
          </label>
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              Holes
            </span>
            <Toggle
              value={form.holes}
              options={[
                [18, "18"],
                [9, "9"],
              ]}
              onChange={(value) =>
                setForm((current) => ({
                  ...current,
                  holes: value,
                  par:
                    current.par === (value === 18 ? 36 : 72) ||
                    current.par === null
                      ? value === 18
                        ? 72
                        : 36
                      : current.par,
                }))
              }
            />
          </div>
        </div>

        <Toggle
          value={form.tournamentId ? "TOURNAMENT" : form.kind}
          options={[
            ["PRACTICE", "Practice round"],
            ["TOURNAMENT", "Tournament"],
          ]}
          onChange={(value) =>
            setForm((current) => ({
              ...current,
              kind: value,
              tournamentId: value === "PRACTICE" ? null : current.tournamentId,
            }))
          }
        />

        {(form.kind === "TOURNAMENT" || form.tournamentId) &&
        tournamentOptions.length > 0 ? (
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">
              Tournament from the calendar
            </span>
            <select
              value={form.tournamentId ?? ""}
              onChange={(event) =>
                set("tournamentId", event.target.value || null)
              }
              className={inputClass}
            >
              <option value="">Not in the calendar</option>
              {tournamentOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-500">
            Course
          </span>
          <input
            value={form.course ?? ""}
            maxLength={100}
            placeholder="e.g. GC Hamburg-Walddörfer"
            onChange={(event) => set("course", event.target.value || null)}
            className={inputClass}
          />
        </label>

        <div className="rounded-2xl bg-emerald-50 px-4 py-1">
          <Stepper
            label="Score"
            value={form.score}
            min={holes}
            max={holes * 12}
            placeholder={holes === 18 ? "80" : "40"}
            start={form.par ?? (holes === 18 ? 72 : 36)}
            onChange={(value) => set("score", value)}
          />
          <Stepper
            label="Par"
            value={form.par}
            min={holes * 3}
            max={holes * 5}
            onChange={(value) => set("par", value)}
          />
        </div>

        <Group title="Long game">
          <Stepper
            label="Fairways hit"
            value={form.fairwaysHit}
            max={form.fairwaysTotal ?? holes}
            onChange={count("fairwaysHit")}
          />
          <Stepper
            label="Fairway holes"
            hint="Par 4 and 5 holes"
            value={form.fairwaysTotal}
            max={holes}
            placeholder={holes === 18 ? "14" : "7"}
            onChange={count("fairwaysTotal")}
          />
          <Stepper
            label="Greens in regulation"
            hint="On the green in par − 2"
            value={form.greensInReg}
            max={holes}
            onChange={count("greensInReg")}
          />
          <Stepper
            label="Penalty strokes"
            value={form.penalties}
            max={holes}
            onChange={count("penalties")}
          />
        </Group>

        <Group title="Putting">
          <Stepper
            label="Putts"
            value={form.putts}
            max={holes * 6}
            onChange={count("putts")}
          />
          <Stepper
            label="Putts on GIR holes"
            hint="Only on greens hit in regulation"
            value={form.puttsOnGir}
            max={holes * 6}
            onChange={count("puttsOnGir")}
          />
          <Stepper
            label="One-putts"
            value={form.onePutts}
            max={holes}
            onChange={count("onePutts")}
          />
          <Stepper
            label="Three-putts"
            value={form.threePutts}
            max={holes}
            onChange={count("threePutts")}
          />
          <Stepper
            label="Putts from 2–4 m"
            hint="Birdie range – all first putts from 2–4 m"
            value={form.birdieRangePutts}
            max={holes}
            onChange={count("birdieRangePutts")}
          />
          <Stepper
            label="Holed from 2–4 m"
            value={form.birdieRangeHoled}
            max={form.birdieRangePutts ?? holes}
            onChange={count("birdieRangeHoled")}
          />
        </Group>

        <Group title="Short game" defaultOpen={false}>
          <Stepper
            label="Up & down chances"
            hint="Missed green, then chip/pitch"
            value={form.upDownAttempts}
            max={holes}
            onChange={count("upDownAttempts")}
          />
          <Stepper
            label="Up & down saved"
            value={form.upDownSaves}
            max={form.upDownAttempts ?? holes}
            onChange={count("upDownSaves")}
          />
          <Stepper
            label="Up & down chances within 30 m"
            value={form.upDownShortAttempts}
            max={holes}
            onChange={count("upDownShortAttempts")}
          />
          <Stepper
            label="Saved within 30 m"
            value={form.upDownShortSaves}
            max={form.upDownShortAttempts ?? holes}
            onChange={count("upDownShortSaves")}
          />
          <Stepper
            label="Up & down chances 30–70 m"
            value={form.upDownMidAttempts}
            max={holes}
            onChange={count("upDownMidAttempts")}
          />
          <Stepper
            label="Saved from 30–70 m"
            value={form.upDownMidSaves}
            max={form.upDownMidAttempts ?? holes}
            onChange={count("upDownMidSaves")}
          />
          <Stepper
            label="Bunker shots at the green"
            value={form.sandAttempts}
            max={holes}
            onChange={count("sandAttempts")}
          />
          <Stepper
            label="Sand saves"
            hint="Bunker shot + 1 putt"
            value={form.sandSaves}
            max={form.sandAttempts ?? holes}
            onChange={count("sandSaves")}
          />
        </Group>

        <Group
          title="Scoring"
          defaultOpen={false}
          summary={
            scoringTotal ? `${scoringTotal} of ${holes} holes` : undefined
          }
        >
          {SCORING_FIELDS.map((field) => (
            <Stepper
              key={field.key}
              label={field.label}
              value={form[field.key]}
              max={holes}
              onChange={count(field.key)}
            />
          ))}
          <p
            className={cn(
              "py-2 text-xs font-semibold",
              scoringOver ? "text-rose-700" : "text-slate-500",
            )}
          >
            {scoringTotal} of {holes} holes
            {scoringOver ? " – too many" : ""}
          </p>
        </Group>

        <Group title="Conditions & notes" defaultOpen={false}>
          <div className="space-y-2 py-2">
            <input
              value={form.conditions ?? ""}
              maxLength={60}
              placeholder="Weather, wind, course (e.g. windy, wet greens)"
              onChange={(event) =>
                set("conditions", event.target.value || null)
              }
              className={inputClass}
            />
            <Stepper
              label="Temperature °C"
              value={form.temperatureC}
              min={-20}
              max={50}
              onChange={(value) => set("temperatureC", value)}
            />
            <textarea
              value={form.notes ?? ""}
              maxLength={1000}
              rows={3}
              placeholder="What went well, what cost shots?"
              onChange={(event) => set("notes", event.target.value || null)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[16px] text-slate-900 outline-none focus:border-emerald-500"
            />
          </div>
        </Group>
      </div>
    </Sheet>
  );
}
