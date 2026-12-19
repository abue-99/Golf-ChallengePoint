"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MODULE_KEYS,
  MODULE_LABEL,
  PRESSURE_KEYS,
  PRESSURE_LABEL,
  TRAINING_TYPE_INFO,
  TRAINING_TYPES,
  type LessonSection,
  type LessonVariant,
  type TrainingType,
} from "@/lib/rtk";

export type LessonStructureValue = {
  trainingType: TrainingType | "";
  sections: LessonSection[];
  variants: LessonVariant[];
  moduleTags: string[];
  pressureTags: string[];
};

const input =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-200 bg-white";

let counter = 0;
function newId() {
  counter += 1;
  return `p${counter}${Math.round(performance.now())}`;
}

/** Bar with the share of each training type in the lesson parts. */
export function TrainingTypeBar({
  sections,
  className,
}: {
  sections: Pick<LessonSection, "type" | "minutes">[];
  className?: string;
}) {
  const total = sections.reduce((sum, s) => sum + (s.minutes || 0), 0);
  if (!total) return null;
  return (
    <div
      className={cn(
        "flex h-2.5 overflow-hidden rounded-full bg-slate-100",
        className,
      )}
    >
      {sections.map((section, index) =>
        section.minutes ? (
          <div
            key={index}
            title={`${section.type ?? "–"} · ${section.minutes} min`}
            className={cn(
              "h-full border-r border-white last:border-0",
              section.type
                ? TRAINING_TYPE_INFO[section.type].color
                : "bg-slate-300",
            )}
            style={{ width: `${(section.minutes / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}

function Chips({
  keys,
  labels,
  selected,
  onChange,
}: {
  keys: readonly string[];
  labels: Record<string, string>;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map((key) => {
        const on = selected.includes(key);
        return (
          <button
            key={key}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on ? selected.filter((k) => k !== key) : [...selected, key],
              )
            }
            className={cn(
              "min-h-9 rounded-full border px-3 text-xs font-semibold transition",
              on
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-gray-200 bg-white text-slate-600 hover:border-blue-300",
            )}
          >
            {labels[key] ?? key}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Lesson builder along the DGV framework: main training type, parts with
 * minutes / goal / content, easier and harder variants, building blocks
 * and pressure conditions.
 */
export default function LessonStructure({
  value,
  onChange,
}: {
  value: LessonStructureValue;
  onChange: (next: LessonStructureValue) => void;
}) {
  const set = <K extends keyof LessonStructureValue>(
    key: K,
    next: LessonStructureValue[K],
  ) => onChange({ ...value, [key]: next });
  const setSection = (index: number, patch: Partial<LessonSection>) =>
    set(
      "sections",
      value.sections.map((section, i) =>
        i === index ? { ...section, ...patch } : section,
      ),
    );
  const move = (index: number, delta: number) => {
    const next = [...value.sections];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    set("sections", next);
  };
  const total = value.sections.reduce((sum, s) => sum + (s.minutes || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-1 text-sm font-medium text-slate-700">
          Main training type
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {TRAINING_TYPES.map((type) => {
            const info = TRAINING_TYPE_INFO[type];
            const on = value.trainingType === type;
            return (
              <button
                key={type}
                type="button"
                aria-pressed={on}
                onClick={() => set("trainingType", on ? "" : type)}
                className={cn(
                  "rounded-xl border p-2 text-left transition",
                  on
                    ? "border-blue-600 bg-blue-50"
                    : "border-gray-200 bg-white hover:border-blue-300",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <span
                    className={cn("h-2.5 w-2.5 rounded-full", info.color)}
                  />
                  {type}
                </span>
                <span className="block text-[11px] leading-tight text-slate-500">
                  {info.short}
                </span>
              </button>
            );
          })}
        </div>
        {value.trainingType ? (
          <p className="mt-1.5 text-xs text-slate-500">
            {TRAINING_TYPE_INFO[value.trainingType].label}:{" "}
            {TRAINING_TYPE_INFO[value.trainingType].text}
          </p>
        ) : null}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">
            Parts of the lesson
            {total ? (
              <span className="ml-2 text-xs font-normal text-slate-500">
                {total} min
              </span>
            ) : null}
          </p>
          <button
            type="button"
            disabled={value.sections.length >= 12}
            onClick={() =>
              set("sections", [
                ...value.sections,
                {
                  id: newId(),
                  type: value.trainingType || null,
                  minutes: 15,
                  title: "",
                  goal: null,
                  content: null,
                },
              ])
            }
            className="flex min-h-9 items-center gap-1 rounded-full bg-blue-600 px-3 text-xs font-bold text-white disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> Add part
          </button>
        </div>
        <TrainingTypeBar sections={value.sections} className="mb-3" />
        {value.sections.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-200 p-3 text-xs text-slate-500">
            Optional: split the lesson into parts (e.g. warm-up, technique,
            competition). Each part becomes a checklist item in the mission and
            shows its content to the player.
          </p>
        ) : null}
        <ol className="space-y-3">
          {value.sections.map((section, index) => (
            <li
              key={section.id}
              className="rounded-xl border border-gray-200 bg-slate-50/60 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-400">
                  {index + 1}
                </span>
                <input
                  className={cn(input, "min-w-40 flex-1")}
                  value={section.title}
                  onChange={(e) => setSection(index, { title: e.target.value })}
                  placeholder="Title, e.g. Technique"
                  aria-label={`Part ${index + 1} title`}
                />
                <select
                  className={cn(input, "w-24")}
                  value={section.type ?? ""}
                  onChange={(e) =>
                    setSection(index, {
                      type: (e.target.value || null) as TrainingType | null,
                    })
                  }
                  aria-label={`Part ${index + 1} training type`}
                >
                  <option value="">Type</option>
                  {TRAINING_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1 text-xs text-slate-500">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={240}
                    className={cn(input, "w-20")}
                    value={section.minutes}
                    onChange={(e) =>
                      setSection(index, {
                        minutes: Math.max(
                          0,
                          Math.min(240, Number(e.target.value) || 0),
                        ),
                      })
                    }
                    aria-label={`Part ${index + 1} minutes`}
                  />
                  min
                </label>
                <div className="ml-auto flex gap-1">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={index === value.sections.length - 1}
                    onClick={() => move(index, 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-white disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remove part"
                    onClick={() =>
                      set(
                        "sections",
                        value.sections.filter((_, i) => i !== index),
                      )
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-full text-rose-500 hover:bg-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <input
                className={cn(input, "mt-2")}
                value={section.goal ?? ""}
                onChange={(e) =>
                  setSection(index, { goal: e.target.value || null })
                }
                placeholder="Goal of this part"
                aria-label={`Part ${index + 1} goal`}
              />
              <textarea
                rows={3}
                className={cn(input, "mt-2 resize-y")}
                value={section.content ?? ""}
                onChange={(e) =>
                  setSection(index, { content: e.target.value || null })
                }
                placeholder="What to do: setup, repetitions, rules, scoring …"
                aria-label={`Part ${index + 1} content`}
              />
            </li>
          ))}
        </ol>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-700">
            Variants (easier / harder)
          </p>
          <div className="flex gap-1.5">
            {(["easier", "harder"] as const).map((level) => (
              <button
                key={level}
                type="button"
                disabled={value.variants.length >= 6}
                onClick={() =>
                  set("variants", [...value.variants, { level, text: "" }])
                }
                className="flex min-h-9 items-center gap-1 rounded-full border border-gray-200 bg-white px-3 text-xs font-semibold text-slate-600 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />{" "}
                {level === "easier" ? "Easier" : "Harder"}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {value.variants.map((variant, index) => (
            <div key={index} className="flex items-start gap-2">
              <span
                className={cn(
                  "mt-1.5 shrink-0 rounded-full px-2 py-1 text-[11px] font-bold",
                  variant.level === "easier"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-rose-100 text-rose-700",
                )}
              >
                {variant.level === "easier" ? "Easier" : "Harder"}
              </span>
              <input
                className={input}
                value={variant.text}
                onChange={(e) =>
                  set(
                    "variants",
                    value.variants.map((v, i) =>
                      i === index ? { ...v, text: e.target.value } : v,
                    ),
                  )
                }
                placeholder={
                  variant.level === "easier"
                    ? "e.g. bigger target, fewer balls"
                    : "e.g. smaller target, time limit"
                }
                aria-label={`${variant.level} variant`}
              />
              <button
                type="button"
                aria-label="Remove variant"
                onClick={() =>
                  set(
                    "variants",
                    value.variants.filter((_, i) => i !== index),
                  )
                }
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-rose-500 hover:bg-slate-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">
          Pressure conditions
        </p>
        <Chips
          keys={PRESSURE_KEYS}
          labels={PRESSURE_LABEL}
          selected={value.pressureTags}
          onChange={(next) => set("pressureTags", next)}
        />
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">
          Technique &amp; tactics building blocks
        </p>
        <Chips
          keys={MODULE_KEYS}
          labels={MODULE_LABEL}
          selected={value.moduleTags}
          onChange={(next) => set("moduleTags", next)}
        />
      </div>
    </div>
  );
}
