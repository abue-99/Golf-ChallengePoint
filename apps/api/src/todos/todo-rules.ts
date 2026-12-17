/**
 * Pure rules for to-dos: checking the input, the checklist and the shape of
 * list items. No database access here, so the rules are easy to test.
 */
import { randomBytes } from 'crypto';

export const MAX_TITLE = 120;
export const MAX_NOTE = 2000;
export const MAX_DONE_NOTE = 500;
export const MAX_CHECKLIST = 20;
export const MAX_CHECK_TEXT = 200;

export const LINK_TYPES = [
  'slot',
  'team-event',
  'tournament',
  'assignment',
  'video',
] as const;
export type LinkType = (typeof LINK_TYPES)[number];

export type ChecklistItem = { id: string; text: string; done: boolean };

export class TodoInputError extends Error {}

export function cleanText(
  value: unknown,
  max: number,
  field: string,
  required = false,
): string | null {
  if (value === undefined || value === null) {
    if (required) throw new TodoInputError(`${field} is required`);
    return null;
  }
  if (typeof value !== 'string')
    throw new TodoInputError(`${field} must be text`);
  const text = value.replace(/\r\n/g, '\n').trim();
  if (!text) {
    if (required) throw new TodoInputError(`${field} is required`);
    return null;
  }
  if (text.length > max) {
    throw new TodoInputError(`${field} can have at most ${max} characters`);
  }
  return text;
}

/**
 * Due date: { dueDate: "YYYY-MM-DD" } → that day (stored at 12:00 UTC, the
 * same calendar day everywhere in Europe and the Americas), or
 * { dueAt: ISO } → that moment. Both missing → no due date.
 */
export function parseDue(input: { dueDate?: unknown; dueAt?: unknown }): {
  dueAt: Date | null;
  allDay: boolean;
} {
  if (input.dueAt !== undefined && input.dueAt !== null && input.dueAt !== '') {
    if (typeof input.dueAt !== 'string')
      throw new TodoInputError('Invalid due time');
    const date = new Date(input.dueAt);
    if (Number.isNaN(date.getTime()))
      throw new TodoInputError('Invalid due time');
    return { dueAt: date, allDay: false };
  }
  if (
    input.dueDate !== undefined &&
    input.dueDate !== null &&
    input.dueDate !== ''
  ) {
    if (
      typeof input.dueDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)
    ) {
      throw new TodoInputError('Enter the due date as YYYY-MM-DD');
    }
    const date = new Date(`${input.dueDate}T12:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== input.dueDate
    ) {
      throw new TodoInputError('The due date does not exist');
    }
    return { dueAt: date, allDay: true };
  }
  return { dueAt: null, allDay: true };
}

function newId() {
  return randomBytes(6).toString('hex');
}

/**
 * Checklist from the client. Items keep their id (so a coach's edit does not
 * reset what a player already ticked); `done` is taken from `previous`
 * unless `keepDone` is false (assignee ticking).
 */
export function parseChecklist(
  value: unknown,
  previous: ChecklistItem[] = [],
  mode: 'structure' | 'ticks' = 'structure',
): ChecklistItem[] {
  if (value === undefined || value === null) return previous;
  if (!Array.isArray(value))
    throw new TodoInputError('The checklist must be a list');
  if (mode === 'ticks') {
    // Only the done flags of existing items change.
    const done = new Map<string, boolean>();
    for (const raw of value) {
      if (
        raw &&
        typeof raw === 'object' &&
        typeof (raw as ChecklistItem).id === 'string'
      ) {
        done.set(
          (raw as ChecklistItem).id,
          Boolean((raw as ChecklistItem).done),
        );
      }
    }
    return previous.map((item) => ({
      ...item,
      done: done.get(item.id) ?? item.done,
    }));
  }
  if (value.length > MAX_CHECKLIST) {
    throw new TodoInputError(
      `A checklist can have at most ${MAX_CHECKLIST} items`,
    );
  }
  const before = new Map(previous.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const items: ChecklistItem[] = [];
  for (const raw of value) {
    const entry = (
      typeof raw === 'string' ? { text: raw } : raw
    ) as Partial<ChecklistItem> | null;
    if (!entry || typeof entry !== 'object') continue;
    const text = cleanText(entry.text, MAX_CHECK_TEXT, 'Checklist item');
    if (!text) continue;
    let id =
      typeof entry.id === 'string' && /^[a-z0-9]{4,24}$/.test(entry.id)
        ? entry.id
        : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);
    items.push({ id, text, done: before.get(id)?.done ?? Boolean(entry.done) });
  }
  return items;
}

export function readChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is ChecklistItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ChecklistItem).id === 'string' &&
        typeof (item as ChecklistItem).text === 'string',
    )
    .map((item) => ({
      id: item.id,
      text: item.text,
      done: Boolean(item.done),
    }));
}

/** Link input → { type, id, start? }, or null. */
export function parseLink(
  value: unknown,
): { type: LinkType; id: string; start: Date | null } | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object') throw new TodoInputError('Invalid link');
  const { type, id, start } = value as {
    type?: unknown;
    id?: unknown;
    start?: unknown;
  };
  if (
    typeof type !== 'string' ||
    !(LINK_TYPES as readonly string[]).includes(type)
  ) {
    throw new TodoInputError('Unknown link type');
  }
  if (typeof id !== 'string' || !id || id.length > 64)
    throw new TodoInputError('Invalid link');
  let when: Date | null = null;
  if (start !== undefined && start !== null) {
    if (typeof start !== 'string')
      throw new TodoInputError('Invalid link time');
    when = new Date(start);
    if (Number.isNaN(when.getTime()))
      throw new TodoInputError('Invalid link time');
  }
  if (type === 'slot' && !when)
    throw new TodoInputError('A training date needs its start');
  return { type: type as LinkType, id, start: when };
}

/** Kinds in the unified list. */
export type ItemKind =
  | 'todo'
  | 'training'
  | 'window'
  | 'session'
  | 'event'
  | 'mission'
  | 'question'
  | 'review';

export type ListItem = {
  key: string;
  kind: ItemKind;
  title: string;
  subtitle: string | null;
  due: string | null;
  end: string | null;
  allDay: boolean;
  done: boolean;
  doneAt: string | null;
  canToggle: boolean;
  href: string | null;
};

/** Key of a training date for ticks: stable when the date is moved. */
export function slotKey(slotId: string, seriesStartIso: string) {
  return `slot:${slotId}:${seriesStartIso}`;
}

/** Calendar activity id "slot-<slotId>-<iso>" → the series start ISO. */
export function seriesStartOf(activityId: string, slotId: string) {
  const prefix = `slot-${slotId}-`;
  return activityId.startsWith(prefix) ? activityId.slice(prefix.length) : null;
}

/** Order: open before done; due ones by time, undated last; newest done first. */
export function sortItems(items: ListItem[]) {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done && b.done) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '');
    if (a.due && b.due) return a.due.localeCompare(b.due);
    if (a.due) return -1;
    if (b.due) return 1;
    return a.title.localeCompare(b.title);
  });
}
