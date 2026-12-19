"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Loader2,
  Minus,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { personName } from "@/lib/game";
import { formatDay, todayIso } from "@/lib/rounds";
import {
  formatTestValue,
  rtkApi,
  TESTS,
  testOf,
  testTrend,
  type TeamTests,
  type TestResult,
} from "@/lib/rtk";
import { Sheet } from "@/components/game/bits";

type Group = "athletics" | "golf";
type Team = { id: string; shortName: string; icon?: string | null };

const field =
  "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-500";

function Trend({ trend }: { trend: "up" | "down" | "flat" }) {
  if (trend === "up")
    return (
      <ArrowUpRight className="h-4 w-4 text-emerald-600" aria-label="better" />
    );
  if (trend === "down")
    return (
      <ArrowDownRight className="h-4 w-4 text-rose-600" aria-label="worse" />
    );
  return <Minus className="h-4 w-4 text-slate-400" aria-label="same" />;
}

/** Sheet to enter one result for one player. */
function AddResultSheet({
  playerId,
  initialTest,
  onClose,
  onSaved,
}: {
  playerId?: string;
  initialTest?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [testKey, setTestKey] = useState(initialTest ?? TESTS[0].key);
  const [value, setValue] = useState("");
  const [measuredOn, setMeasuredOn] = useState(todayIso());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const test = testOf(testKey);

  async function save() {
    setSaving(true);
    try {
      await rtkApi.addTest({
        playerId,
        testKey,
        value,
        measuredOn,
        note: note || null,
      });
      toast.success("Result saved");
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      title="Add test result"
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={!value || saving}
          onClick={() => void save()}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-40"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Save
        </button>
      }
    >
      <div className="space-y-3">
        <label className="block text-xs font-semibold text-slate-600">
          Test
          <select
            className={cn(field, "mt-1")}
            value={testKey}
            onChange={(e) => setTestKey(e.target.value)}
          >
            {(["athletics", "golf"] as const).map((group) => (
              <optgroup
                key={group}
                label={group === "athletics" ? "Athletics" : "Golf"}
              >
                {TESTS.filter((t) => t.group === group).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-semibold text-slate-600">
            Result ({test?.unit})
            <input
              className={cn(field, "mt-1")}
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="0"
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Date
            <input
              type="date"
              className={cn(field, "mt-1")}
              value={measuredOn}
              max={todayIso()}
              onChange={(e) => setMeasuredOn(e.target.value)}
            />
          </label>
        </div>
        <label className="block text-xs font-semibold text-slate-600">
          Note
          <input
            className={cn(field, "mt-1")}
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="optional"
          />
        </label>
      </div>
    </Sheet>
  );
}

/** History of one player, grouped by test with the latest value and trend. */
function PlayerTests({
  playerId,
  isCoach,
}: {
  playerId: string | null;
  isCoach: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<Awaited<
    ReturnType<typeof rtkApi.tests>
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState<Group>("athletics");
  const [adding, setAdding] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await rtkApi.tests(playerId));
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Tests could not be loaded",
      );
    }
  }, [playerId]);

  useEffect(() => {
    let active = true;
    rtkApi
      .tests(playerId)
      .then((result) => active && setData(result))
      .catch(
        (err: unknown) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Tests could not be loaded",
          ),
      );
    return () => {
      active = false;
    };
  }, [playerId]);

  const byTest = useMemo(() => {
    const map = new Map<string, TestResult[]>();
    for (const result of data?.results ?? []) {
      const list = map.get(result.testKey) ?? [];
      list.push(result);
      map.set(result.testKey, list);
    }
    return map;
  }, [data]);

  if (error && !data)
    return (
      <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </p>
    );
  if (!data)
    return <div className="h-80 animate-pulse rounded-3xl bg-slate-200" />;

  const openList = open ? (byTest.get(open) ?? []) : [];

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black text-slate-900">
            {isCoach ? `${personName(data.player)} · Tests` : "My tests"}
          </h1>
          <p className="text-xs text-slate-500">
            Athletics and golf tests over time
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setAdding(TESTS.find((t) => t.group === group)?.key ?? TESTS[0].key)
          }
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm"
        >
          <Plus className="h-4 w-4" /> Result
        </button>
      </header>

      <div className="flex rounded-2xl bg-slate-200/70 p-1">
        {(["athletics", "golf"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setGroup(key)}
            className={cn(
              "min-h-10 flex-1 rounded-xl text-sm font-semibold",
              group === key
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500",
            )}
          >
            {key === "athletics" ? "Athletics" : "Golf"}
          </button>
        ))}
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {TESTS.filter((test) => test.group === group).map((test) => {
          const list = byTest.get(test.key) ?? [];
          const latest = list[0] ?? null;
          const previous = list[1] ?? null;
          return (
            <li key={test.key}>
              <button
                type="button"
                onClick={() =>
                  list.length ? setOpen(test.key) : setAdding(test.key)
                }
                className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left shadow-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">
                    {test.name}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {latest
                      ? formatDay(latest.measuredOn)
                      : "No result yet – tap to add"}
                  </span>
                </span>
                {latest ? (
                  <span className="flex items-center gap-1.5">
                    <span className="text-base font-black tabular-nums text-slate-900">
                      {formatTestValue(test.key, latest.value)}
                    </span>
                    <Trend
                      trend={testTrend(
                        test.key,
                        latest.value,
                        previous?.value ?? null,
                      )}
                    />
                  </span>
                ) : (
                  <Plus className="h-4 w-4 text-slate-400" />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {adding ? (
        <AddResultSheet
          playerId={playerId ?? undefined}
          initialTest={adding}
          onClose={() => setAdding(null)}
          onSaved={() => {
            setAdding(null);
            void load();
          }}
        />
      ) : null}

      {open ? (
        <Sheet
          title={testOf(open)?.name ?? "Test"}
          onClose={() => setOpen(null)}
        >
          <ul className="divide-y divide-slate-100">
            {openList.map((result) => (
              <li key={result.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">
                    {formatTestValue(open, result.value)}
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    {formatDay(result.measuredOn)} ·{" "}
                    {personName(result.enteredBy)}
                    {result.note ? ` · ${result.note}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label="Delete result"
                  onClick={async () => {
                    try {
                      await rtkApi.removeTest(result.id);
                      await load();
                    } catch (err) {
                      toast.error(
                        err instanceof Error ? err.message : "Could not delete",
                      );
                    }
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-rose-500 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setAdding(open);
              setOpen(null);
            }}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700"
          >
            <Plus className="h-4 w-4" /> Add result
          </button>
        </Sheet>
      ) : null}
    </div>
  );
}

/** Coach: one test for a whole team (test day), with the latest values. */
function TeamTestDay() {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [teamId, setTeamId] = useState<string>("");
  const [testKey, setTestKey] = useState(TESTS[0].key);
  const [measuredOn, setMeasuredOn] = useState(todayIso());
  const [grid, setGrid] = useState<TeamTests | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/teams", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((data: unknown) => {
        const list = Array.isArray(data) ? (data as Team[]) : [];
        setTeams(list);
        if (list[0]) setTeamId((current) => current || list[0].id);
      })
      .catch(() => setTeams([]));
  }, []);

  useEffect(() => {
    if (!teamId) return;
    let active = true;
    rtkApi
      .teamTests(teamId)
      .then((result) => active && setGrid(result))
      .catch((err: unknown) =>
        toast.error(err instanceof Error ? err.message : "Could not load team"),
      );
    return () => {
      active = false;
    };
  }, [teamId]);

  const test = testOf(testKey);
  const filled = Object.values(values).filter((value) => value.trim()).length;

  async function save() {
    setSaving(true);
    try {
      const result = await rtkApi.addTestBatch({
        testKey,
        measuredOn,
        entries: Object.entries(values)
          .filter(([, value]) => value.trim())
          .map(([playerId, value]) => ({ playerId, value })),
      });
      toast.success(
        `${result.added} result${result.added === 1 ? "" : "s"} saved`,
      );
      setValues({});
      setGrid(await rtkApi.teamTests(teamId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  if (!teams)
    return <div className="h-80 animate-pulse rounded-3xl bg-slate-200" />;
  if (!teams.length) {
    return (
      <p className="rounded-2xl bg-white p-4 text-sm text-slate-600 shadow-sm">
        You have no team yet. Open a player (Coach home → player → Development →
        Tests) to enter results for one player.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="flex items-center gap-2 text-xl font-black text-slate-900">
          <Users className="h-5 w-5 text-emerald-700" /> Test day
        </h1>
        <p className="text-xs text-slate-500">
          Enter one test for the whole team. Results per player: open the player
          → Development → Tests.
        </p>
      </header>
      <div className="grid gap-2 rounded-2xl bg-white p-3 shadow-sm sm:grid-cols-3">
        <label className="text-xs font-semibold text-slate-600">
          Team
          <select
            className={cn(field, "mt-1")}
            value={teamId}
            onChange={(e) => {
              setTeamId(e.target.value);
              setValues({});
            }}
          >
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.icon ? `${team.icon} ` : ""}
                {team.shortName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Test
          <select
            className={cn(field, "mt-1")}
            value={testKey}
            onChange={(e) => {
              setTestKey(e.target.value);
              setValues({});
            }}
          >
            {(["athletics", "golf"] as const).map((group) => (
              <optgroup
                key={group}
                label={group === "athletics" ? "Athletics" : "Golf"}
              >
                {TESTS.filter((t) => t.group === group).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Date
          <input
            type="date"
            className={cn(field, "mt-1")}
            value={measuredOn}
            max={todayIso()}
            onChange={(e) => setMeasuredOn(e.target.value)}
          />
        </label>
      </div>

      {grid ? (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="grid grid-cols-[1fr_7rem_7rem] gap-2 border-b border-slate-100 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Player</span>
            <span className="text-right">Last</span>
            <span className="text-right">New ({test?.unit})</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {grid.players.map((player) => {
              const last = grid.latest[player.id]?.[testKey];
              return (
                <li
                  key={player.id}
                  className="grid grid-cols-[1fr_7rem_7rem] items-center gap-2 px-4 py-2"
                >
                  <a
                    href={`/tests?player=${encodeURIComponent(player.id)}`}
                    className="truncate text-sm font-semibold text-slate-800 hover:text-emerald-700"
                  >
                    {personName(player)}
                  </a>
                  <span className="text-right text-xs tabular-nums text-slate-500">
                    {last ? formatTestValue(testKey, last.value) : "–"}
                  </span>
                  <input
                    className="min-h-10 rounded-lg border border-slate-200 px-2 text-right text-sm tabular-nums outline-none focus:border-emerald-500"
                    inputMode="decimal"
                    value={values[player.id] ?? ""}
                    onChange={(e) =>
                      setValues((prev) => ({
                        ...prev,
                        [player.id]: e.target.value,
                      }))
                    }
                    aria-label={`New result for ${personName(player)}`}
                  />
                </li>
              );
            })}
          </ul>
          {grid.players.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">
              This team has no players yet.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="h-40 animate-pulse rounded-2xl bg-slate-200" />
      )}

      <button
        type="button"
        disabled={!filled || saving}
        onClick={() => void save()}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 text-sm font-bold text-white disabled:opacity-40"
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Save {filled ? `${filled} result${filled === 1 ? "" : "s"}` : "results"}
      </button>
    </div>
  );
}

/**
 * Performance tests: players see their own history (`/tests`), coaches a
 * player's (`/tests?player=<id>`) or the team test day (`/tests`).
 */
export default function TestsView({ role }: { role: "COACH" | "PLAYER" }) {
  const params = useSearchParams();
  const playerId = params.get("player");
  const isCoach = role === "COACH";
  return (
    <div className="mx-auto max-w-3xl pb-8">
      {isCoach && !playerId ? (
        <TeamTestDay />
      ) : (
        <PlayerTests playerId={playerId} isCoach={isCoach} />
      )}
    </div>
  );
}
