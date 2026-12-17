import {
  parseChecklist,
  parseDue,
  parseLink,
  readChecklist,
  seriesStartOf,
  slotKey,
  sortItems,
  TodoInputError,
  type ListItem,
} from './todo-rules';

describe('parseDue', () => {
  it('stores a day at noon UTC', () => {
    expect(parseDue({ dueDate: '2026-12-20' })).toEqual({
      dueAt: new Date('2026-12-20T12:00:00.000Z'),
      allDay: true,
    });
  });
  it('keeps a moment as it is', () => {
    expect(parseDue({ dueAt: '2026-12-20T08:30:00.000Z' })).toEqual({
      dueAt: new Date('2026-12-20T08:30:00.000Z'),
      allDay: false,
    });
  });
  it('allows no due date', () => {
    expect(parseDue({})).toEqual({ dueAt: null, allDay: true });
  });
  it.each([
    { dueDate: '20.12.2026' },
    { dueDate: '2026-02-31' },
    { dueAt: 'tomorrow' },
  ])('rejects %j', (input) => {
    expect(() => parseDue(input)).toThrow(TodoInputError);
  });
});

describe('parseChecklist', () => {
  it('cleans items and gives them ids', () => {
    const items = parseChecklist([
      '  Book range  ',
      '',
      { text: 'Pack balls' },
    ]);
    expect(items.map((item) => item.text)).toEqual([
      'Book range',
      'Pack balls',
    ]);
    expect(items.every((item) => /^[a-z0-9]{4,24}$/.test(item.id))).toBe(true);
    expect(items.every((item) => !item.done)).toBe(true);
  });

  it('keeps ticks when the creator edits the texts', () => {
    const previous = [
      { id: 'aaaa1', text: 'Book range', done: true },
      { id: 'bbbb2', text: 'Pack balls', done: false },
    ];
    const next = parseChecklist(
      [{ id: 'aaaa1', text: 'Book the range' }, { text: 'Water bottle' }],
      previous,
    );
    expect(next[0]).toEqual({
      id: 'aaaa1',
      text: 'Book the range',
      done: true,
    });
    expect(next[1].text).toBe('Water bottle');
    expect(next).toHaveLength(2);
  });

  it('lets the assignee only tick existing items', () => {
    const previous = [{ id: 'aaaa1', text: 'Book range', done: false }];
    expect(
      parseChecklist(
        [
          { id: 'aaaa1', text: 'changed', done: true },
          { id: 'zzzz9', text: 'new', done: true },
        ],
        previous,
        'ticks',
      ),
    ).toEqual([{ id: 'aaaa1', text: 'Book range', done: true }]);
  });

  it('limits the size', () => {
    expect(() =>
      parseChecklist(Array.from({ length: 21 }, (_, i) => `item ${i}`)),
    ).toThrow('at most 20');
  });

  it('reads stored JSON defensively', () => {
    expect(readChecklist(null)).toEqual([]);
    expect(
      readChecklist([{ id: 'a', text: 'x', done: 1 }, { foo: 1 }]),
    ).toEqual([{ id: 'a', text: 'x', done: true }]);
  });
});

describe('links and keys', () => {
  it('requires a start for training dates', () => {
    expect(() => parseLink({ type: 'slot', id: 's1' })).toThrow('start');
    expect(
      parseLink({ type: 'slot', id: 's1', start: '2026-12-20T09:00:00Z' })
        ?.start,
    ).toEqual(new Date('2026-12-20T09:00:00Z'));
    expect(() => parseLink({ type: 'nope', id: 'x' })).toThrow('Unknown');
    expect(parseLink(null)).toBeNull();
  });

  it('reads the series start from a calendar id', () => {
    expect(seriesStartOf('slot-abc-2026-12-20T09:00:00.000Z', 'abc')).toBe(
      '2026-12-20T09:00:00.000Z',
    );
    expect(seriesStartOf('task-abc', 'abc')).toBeNull();
    expect(slotKey('abc', '2026-12-20T09:00:00.000Z')).toBe(
      'slot:abc:2026-12-20T09:00:00.000Z',
    );
  });
});

describe('sortItems', () => {
  const item = (partial: Partial<ListItem>): ListItem => ({
    key: partial.key ?? 'k',
    kind: 'todo',
    title: partial.title ?? 'x',
    subtitle: null,
    due: null,
    end: null,
    allDay: true,
    done: false,
    doneAt: null,
    canToggle: true,
    href: null,
    ...partial,
  });
  it('puts open dated first, then undated, then done (newest first)', () => {
    const sorted = sortItems([
      item({ key: 'done-old', done: true, doneAt: '2026-12-01' }),
      item({ key: 'undated', title: 'b' }),
      item({ key: 'later', due: '2026-12-22' }),
      item({ key: 'done-new', done: true, doneAt: '2026-12-10' }),
      item({ key: 'soon', due: '2026-12-18' }),
    ]);
    expect(sorted.map((entry) => entry.key)).toEqual([
      'soon',
      'later',
      'undated',
      'done-new',
      'done-old',
    ]);
  });
});
