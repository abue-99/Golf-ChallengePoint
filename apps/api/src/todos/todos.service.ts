import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { AssignmentStatus, AssignmentTargetType } from '@challengepoint/db';
import { GAME_HOOKS, type GameHooks } from '../game/game-hooks';
import { PrismaService } from '../prisma/prisma.service';
import { CalendarService } from '../calendar/calendar.service';
import { CoachCalendarService } from '../calendar/coach-calendar.service';
import {
  assertTeamAccess,
  coachCanSeePlayer,
  coachTeamsWhere,
} from '../teams/team-access';
import {
  cleanText,
  MAX_DONE_NOTE,
  MAX_NOTE,
  MAX_TITLE,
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

const DAY = 86_400_000;
/** Derived items (trainings, missions) from this far back … */
const PAST_DAYS = 7;
/** … up to this far ahead. */
const FUTURE_DAYS = 14;
/** Done to-dos stay in the list this long. */
const DONE_DAYS = 14;

const PERSON = {
  select: { id: true, firstName: true, lastName: true, profileImage: true },
} as const;

function isCoach(role: string) {
  return role === 'COACH' || role === 'ADMIN';
}

function fullName(
  person:
    | { firstName: string | null; lastName: string | null }
    | null
    | undefined,
) {
  return person
    ? [person.firstName, person.lastName].filter(Boolean).join(' ')
    : '';
}

function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof TodoInputError)
      throw new BadRequestException(err.message);
    throw err;
  }
}

type Activity = Record<string, unknown> & {
  id: string;
  sourceId?: string;
  type: string;
  title: string;
  start: string;
  end: string;
};

type TodoRow = Awaited<ReturnType<TodosService['loadRows']>>[number];

/**
 * To-dos of players and coaches plus the things that are "to do" anyway:
 * trainings, training windows, missions with a due date, coach questions
 * (player) and missions waiting for feedback (coach).
 */
@Injectable()
export class TodosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calendar: CalendarService,
    private readonly coachCalendar: CoachCalendarService,
    @Optional() @Inject(GAME_HOOKS) private readonly game?: GameHooks,
  ) {}

  // ── Access helpers ──────────────────────────────────────────────────

  private async canSeePlayer(userId: string, role: string, playerId: string) {
    if (userId === playerId) return true;
    if (role === 'ADMIN') return true;
    if (isCoach(role)) return coachCanSeePlayer(this.prisma, userId, playerId);
    return false;
  }

  private async canSeeTeam(userId: string, role: string, teamId: string) {
    if (isCoach(role)) {
      const team = await this.prisma.team.findFirst({
        where: {
          id: teamId,
          ...(role === 'ADMIN' ? {} : coachTeamsWhere(userId)),
        },
        select: { id: true },
      });
      return Boolean(team);
    }
    const member = await this.prisma.teamMember.findFirst({
      where: { teamId, userId },
      select: { id: true },
    });
    return Boolean(member);
  }

  // ── Rows ────────────────────────────────────────────────────────────

  private loadRows(where: Record<string, unknown>) {
    return this.prisma.todo.findMany({
      where,
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
      include: {
        createdBy: PERSON,
        assignee: PERSON,
        aboutPlayer: PERSON,
        team: { select: { id: true, shortName: true, icon: true } },
      },
      take: 500,
    });
  }

  private present(row: TodoRow, userId: string) {
    return {
      id: row.id,
      groupId: row.groupId,
      title: row.title,
      note: row.note,
      dueAt: row.dueAt?.toISOString() ?? null,
      allDay: row.allDay,
      link: row.linkType
        ? {
            type: row.linkType,
            id: row.linkId,
            title: row.linkTitle,
            start: row.linkStart?.toISOString() ?? null,
          }
        : null,
      checklist: readChecklist(row.checklist),
      status: row.status,
      doneAt: row.doneAt?.toISOString() ?? null,
      doneNote: row.doneNote,
      createdAt: row.createdAt.toISOString(),
      createdBy: row.createdBy,
      assignee: row.assignee,
      aboutPlayer: row.aboutPlayer,
      team: row.team,
      fromSomeoneElse: row.createdById !== row.assigneeId,
      canEdit: row.createdById === userId,
    };
  }

  private todoItem(
    row: TodoRow,
    userId: string,
  ): ListItem & { todo: ReturnType<TodosService['present']> } {
    const from =
      row.createdById !== row.assigneeId
        ? `From ${fullName(row.createdBy)}`
        : null;
    const about = row.aboutPlayer ? `About ${fullName(row.aboutPlayer)}` : null;
    const checklist = readChecklist(row.checklist);
    const progress = checklist.length
      ? `${checklist.filter((item) => item.done).length}/${checklist.length}`
      : null;
    return {
      key: `todo:${row.id}`,
      kind: 'todo',
      title: row.title,
      subtitle:
        [from ?? about, row.team?.shortName, row.linkTitle, progress]
          .filter(Boolean)
          .join(' · ') || null,
      due: row.dueAt?.toISOString() ?? null,
      end: null,
      allDay: row.allDay,
      done: row.status === 'DONE',
      doneAt: row.doneAt?.toISOString() ?? null,
      canToggle: row.assigneeId === userId,
      href: null,
      todo: this.present(row, userId),
    };
  }

  // ── List ────────────────────────────────────────────────────────────

  /** GET /todos – everything the user has to do. */
  async list(userId: string, role: string) {
    const now = Date.now();
    const from = new Date(now - PAST_DAYS * DAY);
    const to = new Date(now + FUTURE_DAYS * DAY);
    const [rows, checkRows] = await Promise.all([
      this.loadRows({
        assigneeId: userId,
        OR: [
          { status: 'OPEN' },
          { doneAt: { gte: new Date(now - DONE_DAYS * DAY) } },
        ],
      }),
      this.prisma.todoCheck.findMany({
        where: { userId, doneAt: { gte: new Date(now - 60 * DAY) } },
        select: { itemKey: true, doneAt: true },
      }),
    ]);
    const items: ListItem[] = rows.map((row) => this.todoItem(row, userId));
    const checks = new Set(checkRows.map((check) => check.itemKey));
    const checkTimes = new Map(
      checkRows.map((check) => [check.itemKey, check.doneAt.toISOString()]),
    );

    if (isCoach(role)) {
      items.push(
        ...(await this.coachDerived(
          userId,
          role,
          from,
          to,
          checks,
          checkTimes,
        )),
      );
    } else {
      items.push(
        ...(await this.playerDerived(
          userId,
          role,
          from,
          to,
          checks,
          checkTimes,
        )),
      );
    }
    return {
      viewerId: userId,
      viewerRole: isCoach(role) ? 'COACH' : 'PLAYER',
      range: { from: from.toISOString(), to: to.toISOString() },
      items: sortItems(items),
    };
  }

  private async playerDerived(
    userId: string,
    role: string,
    from: Date,
    to: Date,
    checks: Set<string>,
    checkTimes: Map<string, string>,
  ): Promise<ListItem[]> {
    const items: ListItem[] = [];
    const [calendar, conversations] = await Promise.all([
      this.calendar.getPlayerCalendar(userId, role, userId),
      this.prisma.conversation.findMany({
        where: { playerId: userId },
        select: {
          id: true,
          coachId: true,
          coach: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);
    for (const activity of calendar.activities as Activity[]) {
      const start = new Date(activity.start);
      if (start < from || start > to) continue;
      if (activity.occurrenceStatus === 'cancelled') continue;
      if (
        activity.type === 'practice-slot' ||
        activity.type === 'team-practice'
      ) {
        const series = seriesStartOf(activity.id, String(activity.sourceId));
        if (!series) continue;
        const key = slotKey(String(activity.sourceId), series);
        const teamName = activity.teamName ? String(activity.teamName) : null;
        const attendance = activity.attendance as
          | { status?: string }
          | null
          | undefined;
        if (attendance?.status === 'NOT_GOING') continue;
        items.push({
          key,
          kind: activity.type === 'team-practice' ? 'training' : 'window',
          title: activity.title,
          subtitle:
            activity.type === 'team-practice'
              ? `Team training${teamName ? ` · ${teamName}` : ''}`
              : 'Training window',
          due: activity.start,
          end: activity.end,
          allDay: false,
          done: checks.has(key),
          doneAt: checkTimes.get(key) ?? null,
          canToggle: true,
          href: '/calendar',
        });
      } else if (activity.type === 'coach-assignment') {
        const done = activity.status === 'COMPLETED';
        items.push({
          key: `task:${activity.sourceId}`,
          kind: 'session',
          title: activity.title,
          subtitle: `Session${activity.teamName ? ` · ${String(activity.teamName)}` : ''}`,
          due: activity.start,
          end: activity.end,
          allDay: false,
          done,
          doneAt:
            done && activity.completedAt ? String(activity.completedAt) : null,
          canToggle: true,
          href: '/calendar',
        });
      } else if (activity.type === 'lesson-mission') {
        const status = String(activity.status);
        const done = status === 'COMPLETED' || status === 'ARCHIVED';
        items.push({
          key: `mission:${activity.sourceId}`,
          kind: 'mission',
          title: activity.title,
          subtitle: 'Mission',
          due: activity.start,
          end: null,
          allDay: false,
          done,
          doneAt: null,
          canToggle: false,
          href: `/dashboard?play=${encodeURIComponent(String(activity.sourceId))}`,
        });
      }
    }

    // Open coach questions (latest question without a player message after it).
    const ids = conversations.map((conversation) => conversation.id);
    const [questions, answers] = ids.length
      ? await Promise.all([
          this.prisma.message.findMany({
            where: { conversationId: { in: ids }, isQuestion: true },
            orderBy: { createdAt: 'desc' },
            distinct: ['conversationId'],
            select: { id: true, conversationId: true, body: true, createdAt: true },
          }),
          this.prisma.message.findMany({
            where: { conversationId: { in: ids }, senderId: userId },
            orderBy: { createdAt: 'desc' },
            distinct: ['conversationId'],
            select: { conversationId: true, createdAt: true },
          }),
        ])
      : [[], []];
    const lastAnswer = new Map(
      answers.map((answer) => [answer.conversationId, answer.createdAt]),
    );
    for (const question of questions) {
      const answer = lastAnswer.get(question.conversationId);
      if (answer && answer > question.createdAt) continue;
      const conversation = conversations.find(
        (entry) => entry.id === question.conversationId,
      );
      if (!conversation) continue;
      items.push({
        key: `question:${question.id}`,
        kind: 'question',
        title: question.body.slice(0, 140),
        subtitle: `Question from ${fullName(conversation.coach)}`,
        due: null,
        end: null,
        allDay: true,
        done: false,
        doneAt: null,
        canToggle: false,
        href: `/messages?with=${encodeURIComponent(conversation.coachId)}`,
      });
    }
    return items;
  }

  private async coachDerived(
    userId: string,
    role: string,
    from: Date,
    to: Date,
    checks: Set<string>,
    checkTimes: Map<string, string>,
  ): Promise<ListItem[]> {
    const items: ListItem[] = [];
    // Started first, so it runs while the calendar loads.
    const waitingQuery = this.prisma.lessonAssignment.findMany({
      where: {
        coachId: userId,
        targetType: AssignmentTargetType.PLAYER,
        status: AssignmentStatus.COMPLETED,
        completedAt: { not: null },
        coachReviewedAt: null,
        coachRating: null,
      },
      orderBy: { completedAt: 'desc' },
      take: 30,
      select: {
        id: true,
        completedAt: true,
        player: { select: { id: true, firstName: true, lastName: true } },
        lesson: { select: { name: true } },
      },
    });
    const calendar = await this.coachCalendar.getCalendar(userId, role, {
      from: from.toISOString(),
      to: to.toISOString(),
    });
    for (const activity of calendar.activities as unknown as Activity[]) {
      if (activity.occurrenceStatus === 'cancelled') continue;
      if (activity.type === 'team-practice') {
        const series = seriesStartOf(activity.id, String(activity.sourceId));
        if (!series) continue;
        const key = slotKey(String(activity.sourceId), series);
        items.push({
          key,
          kind: 'training',
          title: activity.title,
          subtitle: `Team training${activity.teamName ? ` · ${String(activity.teamName)}` : ''}`,
          due: activity.start,
          end: activity.end,
          allDay: false,
          done: checks.has(key),
          doneAt: checkTimes.get(key) ?? null,
          canToggle: true,
          href: '/calendar',
        });
      } else if (
        activity.type === 'coach-assignment' &&
        activity.createdById === userId
      ) {
        const done = activity.status === 'COMPLETED';
        items.push({
          key: `task:${activity.sourceId}`,
          kind: 'session',
          title: activity.title,
          subtitle: [
            'Session',
            activity.playerName ? String(activity.playerName) : null,
            activity.teamName ? String(activity.teamName) : null,
          ]
            .filter(Boolean)
            .join(' · '),
          due: activity.start,
          end: activity.end,
          allDay: false,
          done,
          doneAt: null,
          canToggle: true,
          href: '/calendar',
        });
      }
    }

    // Missions finished by players that still wait for the coach's feedback.
    const waiting = await waitingQuery;
    for (const assignment of waiting) {
      items.push({
        key: `review:${assignment.id}`,
        kind: 'review',
        title: `Review ${assignment.lesson.name}`,
        subtitle: `${fullName(assignment.player)} finished it`,
        due: null,
        end: null,
        allDay: true,
        done: false,
        doneAt: null,
        canToggle: false,
        href: assignment.player
          ? `/dashboard?player=${encodeURIComponent(assignment.player.id)}`
          : '/dashboard',
      });
    }
    return items;
  }

  /** GET /todos/assigned – to-dos the coach gave to players and teams. */
  async assigned(userId: string, role: string) {
    if (!isCoach(role))
      throw new ForbiddenException('Only coaches assign to-dos');
    const since = new Date(Date.now() - 60 * DAY);
    const rows = await this.loadRows({
      createdById: userId,
      assigneeId: { not: userId },
      OR: [{ status: 'OPEN' }, { createdAt: { gte: since } }],
    });
    const groups = new Map<string, TodoRow[]>();
    for (const row of rows) {
      const list = groups.get(row.groupId) ?? [];
      list.push(row);
      groups.set(row.groupId, list);
    }
    // A group with an open row keeps all its rows (also older done ones).
    const openGroupIds = [...groups.keys()];
    const allRows = openGroupIds.length
      ? await this.loadRows({ groupId: { in: openGroupIds } })
      : [];
    const byGroup = new Map<string, TodoRow[]>();
    for (const row of allRows) {
      const list = byGroup.get(row.groupId) ?? [];
      list.push(row);
      byGroup.set(row.groupId, list);
    }
    const result = [...byGroup.values()].map((list) => {
      const first = list[0];
      return {
        groupId: first.groupId,
        todo: this.present(first, userId),
        team: first.team,
        total: list.length,
        done: list.filter((row) => row.status === 'DONE').length,
        assignees: list
          .map((row) => ({
            todoId: row.id,
            person: row.assignee,
            done: row.status === 'DONE',
            doneAt: row.doneAt?.toISOString() ?? null,
            doneNote: row.doneNote,
            checklist: readChecklist(row.checklist),
          }))
          .sort((a, b) => fullName(a.person).localeCompare(fullName(b.person))),
      };
    });
    result.sort((a, b) => {
      const aOpen = a.done < a.total;
      const bOpen = b.done < b.total;
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      return (a.todo.dueAt ?? '9999').localeCompare(b.todo.dueAt ?? '9999');
    });
    return { groups: result };
  }

  /** GET /todos/player/:playerId – what coaches gave the player (coach view). */
  async forPlayer(userId: string, role: string, playerId: string) {
    if (!isCoach(role) || !(await this.canSeePlayer(userId, role, playerId))) {
      throw new ForbiddenException('You do not work with this player');
    }
    const rows = await this.loadRows({
      assigneeId: playerId,
      createdById: { not: playerId },
      OR: [
        { status: 'OPEN' },
        { doneAt: { gte: new Date(Date.now() - 30 * DAY) } },
      ],
    });
    return { todos: rows.map((row) => this.present(row, userId)) };
  }

  /** GET /todos/targets – the coach's players and teams for "Give to…". */
  async targets(userId: string, role: string) {
    if (!isCoach(role)) return { players: [], teams: [] };
    const [links, teams] = await Promise.all([
      this.prisma.coachPlayerLink.findMany({
        where: { coachId: userId },
        select: { player: PERSON },
      }),
      this.prisma.team.findMany({
        where: coachTeamsWhere(userId),
        select: {
          id: true,
          shortName: true,
          icon: true,
          members: {
            select: { user: { select: { ...PERSON.select, role: true } } },
          },
        },
        orderBy: { shortName: 'asc' },
      }),
    ]);
    const players = new Map<
      string,
      {
        id: string;
        firstName: string | null;
        lastName: string | null;
        profileImage: string | null;
      }
    >();
    for (const link of links) players.set(link.player.id, link.player);
    for (const team of teams) {
      for (const member of team.members) {
        if (member.user.role === 'PLAYER') {
          const { role: _role, ...person } = member.user;
          void _role;
          players.set(person.id, person);
        }
      }
    }
    return {
      players: [...players.values()].sort((a, b) =>
        fullName(a).localeCompare(fullName(b)),
      ),
      teams: teams.map((team) => ({
        id: team.id,
        shortName: team.shortName,
        icon: team.icon,
        memberCount: team.members.filter(
          (member) => member.user.role === 'PLAYER',
        ).length,
      })),
    };
  }

  /**
   * GET /todos/link-options?playerId=&teamId= – things a to-do can point to:
   * upcoming trainings and events, tournaments, open missions, videos.
   */
  async linkOptions(
    userId: string,
    role: string,
    query: { playerId?: string; teamId?: string },
  ) {
    const now = Date.now();
    const from = new Date(now - 14 * DAY);
    const to = new Date(now + 30 * DAY);
    const options: {
      type: string;
      id: string;
      start: string | null;
      title: string;
      subtitle: string | null;
    }[] = [];
    const pushActivity = (activity: Activity) => {
      if (activity.occurrenceStatus === 'cancelled') return;
      const start = new Date(activity.start);
      const isFuture = start.getTime() >= now - 3_600_000;
      if (
        activity.type === 'practice-slot' ||
        activity.type === 'team-practice'
      ) {
        if (!isFuture || start > to) return;
        options.push({
          type: 'slot',
          id: String(activity.sourceId),
          start: activity.start,
          title: activity.title,
          subtitle:
            activity.type === 'team-practice'
              ? `Team training${activity.teamName ? ` · ${String(activity.teamName)}` : ''}`
              : 'Training window',
        });
      } else if (activity.type === 'team-event') {
        if (!isFuture || start > to) return;
        options.push({
          type: 'team-event',
          id: String(activity.sourceId),
          start: activity.start,
          title: activity.title,
          subtitle: activity.teamName
            ? `Event · ${String(activity.teamName)}`
            : 'Event',
        });
      } else if (activity.type === 'tournament') {
        if (start < from || start > to) return;
        options.push({
          type: 'tournament',
          id: String(activity.sourceId),
          start: activity.start,
          title: activity.title,
          subtitle: activity.playerName
            ? `Tournament · ${String(activity.playerName)}`
            : 'Tournament',
        });
      }
    };

    let playerId: string | null = null;
    if (query.teamId) {
      if (
        !isCoach(role) ||
        !(await this.canSeeTeam(userId, role, query.teamId))
      ) {
        throw new ForbiddenException('Not your team');
      }
      const calendar = await this.coachCalendar.getCalendar(userId, role, {
        from: from.toISOString(),
        to: to.toISOString(),
        teamId: query.teamId,
      });
      (calendar.activities as unknown as Activity[]).forEach(pushActivity);
    } else if (query.playerId || !isCoach(role)) {
      playerId = query.playerId ?? userId;
      if (!(await this.canSeePlayer(userId, role, playerId))) {
        throw new ForbiddenException('You do not work with this player');
      }
      const calendar = await this.calendar.getPlayerCalendar(
        userId,
        role,
        playerId,
      );
      (calendar.activities as Activity[]).forEach(pushActivity);
    } else {
      const calendar = await this.coachCalendar.getCalendar(userId, role, {
        from: from.toISOString(),
        to: to.toISOString(),
      });
      (calendar.activities as unknown as Activity[]).forEach(pushActivity);
    }
    options.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

    if (playerId) {
      const [missions, videos] = await Promise.all([
        this.prisma.lessonAssignment.findMany({
          where: {
            playerId,
            status: {
              notIn: [AssignmentStatus.COMPLETED, AssignmentStatus.ARCHIVED],
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, lesson: { select: { name: true } } },
        }),
        this.prisma.playerVideo.findMany({
          where: { playerId, ready: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, title: true, createdAt: true },
        }),
      ]);
      for (const mission of missions) {
        options.push({
          type: 'assignment',
          id: mission.id,
          start: null,
          title: mission.lesson.name,
          subtitle: 'Mission',
        });
      }
      for (const video of videos) {
        options.push({
          type: 'video',
          id: video.id,
          start: video.createdAt.toISOString(),
          title: video.title,
          subtitle: 'Video',
        });
      }
    }
    return { options };
  }

  // ── Create / change ─────────────────────────────────────────────────

  /** Checks a link and returns its title and start. */
  private async resolveLink(userId: string, role: string, input: unknown) {
    const link = wrap(() => parseLink(input));
    if (!link) return null;
    const denied = () => new NotFoundException('Linked item not found');
    switch (link.type) {
      case 'slot': {
        const slot = await this.prisma.practiceSlot.findUnique({
          where: { id: link.id },
          select: { title: true, playerId: true, teamId: true },
        });
        if (!slot) throw denied();
        const ok = slot.teamId
          ? await this.canSeeTeam(userId, role, slot.teamId)
          : slot.playerId
            ? await this.canSeePlayer(userId, role, slot.playerId)
            : false;
        if (!ok) throw denied();
        return {
          linkType: 'slot',
          linkId: link.id,
          linkTitle: slot.title,
          linkStart: link.start,
        };
      }
      case 'team-event': {
        const event = await this.prisma.teamEvent.findUnique({
          where: { id: link.id },
          select: { title: true, teamId: true, startTime: true },
        });
        if (!event || !(await this.canSeeTeam(userId, role, event.teamId)))
          throw denied();
        return {
          linkType: 'team-event',
          linkId: link.id,
          linkTitle: event.title,
          linkStart: event.startTime,
        };
      }
      case 'tournament': {
        const tournament = await this.prisma.tournament.findUnique({
          where: { id: link.id },
          select: { title: true, playerId: true, startTime: true },
        });
        if (
          !tournament ||
          !(await this.canSeePlayer(userId, role, tournament.playerId))
        )
          throw denied();
        return {
          linkType: 'tournament',
          linkId: link.id,
          linkTitle: tournament.title,
          linkStart: tournament.startTime,
        };
      }
      case 'assignment': {
        const assignment = await this.prisma.lessonAssignment.findUnique({
          where: { id: link.id },
          select: { playerId: true, lesson: { select: { name: true } } },
        });
        if (
          !assignment?.playerId ||
          !(await this.canSeePlayer(userId, role, assignment.playerId))
        )
          throw denied();
        return {
          linkType: 'assignment',
          linkId: link.id,
          linkTitle: assignment.lesson.name,
          linkStart: null,
        };
      }
      case 'video': {
        const video = await this.prisma.playerVideo.findUnique({
          where: { id: link.id },
          select: { playerId: true, title: true, ready: true },
        });
        if (
          !video?.ready ||
          !(await this.canSeePlayer(userId, role, video.playerId))
        )
          throw denied();
        return {
          linkType: 'video',
          linkId: link.id,
          linkTitle: video.title,
          linkStart: null,
        };
      }
    }
  }

  /**
   * POST /todos – { title, note?, dueDate? | dueAt?, checklist?, link?,
   * target: { type: 'self' } | { type: 'player', id } | { type: 'team', id },
   * aboutPlayerId? (coach's own to-do) }.
   */
  async create(userId: string, role: string, body: Record<string, unknown>) {
    const title = wrap(() =>
      cleanText(body.title, MAX_TITLE, 'Title', true),
    ) as string;
    const note = wrap(() => cleanText(body.note, MAX_NOTE, 'Note'));
    const due = wrap(() =>
      parseDue(body as { dueDate?: unknown; dueAt?: unknown }),
    );
    const checklist = wrap(() => parseChecklist(body.checklist ?? []));
    const target = (body.target ?? { type: 'self' }) as {
      type?: unknown;
      id?: unknown;
    };

    let assigneeIds: string[] = [];
    let teamId: string | null = null;
    let aboutPlayerId: string | null = null;
    if (target.type === 'self' || target.type === undefined) {
      assigneeIds = [userId];
      if (
        isCoach(role) &&
        typeof body.aboutPlayerId === 'string' &&
        body.aboutPlayerId
      ) {
        if (!(await this.canSeePlayer(userId, role, body.aboutPlayerId))) {
          throw new ForbiddenException('You do not work with this player');
        }
        aboutPlayerId = body.aboutPlayerId;
      }
    } else if (!isCoach(role)) {
      throw new ForbiddenException('Players create to-dos for themselves');
    } else if (target.type === 'player' && typeof target.id === 'string') {
      const player = await this.prisma.user.findUnique({
        where: { id: target.id },
        select: { role: true },
      });
      if (
        !player ||
        player.role !== 'PLAYER' ||
        !(await this.canSeePlayer(userId, role, target.id))
      ) {
        throw new ForbiddenException('You do not work with this player');
      }
      assigneeIds = [target.id];
    } else if (target.type === 'team' && typeof target.id === 'string') {
      await assertTeamAccess(this.prisma, userId, role, target.id);
      teamId = target.id;
      const members = await this.prisma.teamMember.findMany({
        where: { teamId, user: { role: 'PLAYER' } },
        select: { userId: true },
      });
      assigneeIds = members.map((member) => member.userId);
      if (!assigneeIds.length)
        throw new BadRequestException('The team has no players');
    } else {
      throw new BadRequestException('Unknown target');
    }

    const link = await this.resolveLink(userId, role, body.link);
    const groupId = `g${randomBytes(10).toString('hex')}`;
    const data = assigneeIds.map((assigneeId) => ({
      groupId,
      createdById: userId,
      assigneeId,
      teamId,
      aboutPlayerId,
      title,
      note,
      dueAt: due.dueAt,
      allDay: due.allDay,
      linkType: link?.linkType ?? null,
      linkId: link?.linkId ?? null,
      linkTitle: link?.linkTitle ?? null,
      linkStart: link?.linkStart ?? null,
      checklist,
    }));
    await this.prisma.todo.createMany({ data });
    const rows = await this.loadRows({ groupId });

    const others = assigneeIds.filter((id) => id !== userId);
    if (others.length && this.game) {
      const creator = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { firstName: true, lastName: true },
      });
      this.game.notify(others, 'assignments', {
        title: `📝 To-do from ${fullName(creator) || 'your coach'}`,
        body: title,
        url: '/todos',
        tag: `todo-${groupId}`,
      });
    }
    return { groupId, todos: rows.map((row) => this.present(row, userId)) };
  }

  /**
   * PATCH /todos/:id. The creator changes the content (for every person of a
   * team to-do); the assignee ticks: status, doneNote, checklist ticks.
   */
  async update(
    userId: string,
    role: string,
    id: string,
    body: Record<string, unknown>,
  ) {
    const row = await this.prisma.todo.findUnique({ where: { id } });
    if (!row || (row.createdById !== userId && row.assigneeId !== userId)) {
      throw new NotFoundException('To-do not found');
    }
    const isCreator = row.createdById === userId;
    const isAssignee = row.assigneeId === userId;

    // Content (creator): applies to the whole group.
    const content: Record<string, unknown> = {};
    if (isCreator) {
      if (body.title !== undefined) {
        content.title = wrap(() =>
          cleanText(body.title, MAX_TITLE, 'Title', true),
        );
      }
      if (body.note !== undefined)
        content.note = wrap(() => cleanText(body.note, MAX_NOTE, 'Note'));
      if (body.dueDate !== undefined || body.dueAt !== undefined) {
        const due = wrap(() =>
          parseDue(body as { dueDate?: unknown; dueAt?: unknown }),
        );
        content.dueAt = due.dueAt;
        content.allDay = due.allDay;
      }
      if (body.link !== undefined) {
        const link = await this.resolveLink(userId, role, body.link);
        content.linkType = link?.linkType ?? null;
        content.linkId = link?.linkId ?? null;
        content.linkTitle = link?.linkTitle ?? null;
        content.linkStart = link?.linkStart ?? null;
      }
    } else if (
      ['title', 'note', 'dueDate', 'dueAt', 'link'].some(
        (key) => body[key] !== undefined,
      )
    ) {
      throw new ForbiddenException(
        'Only the person who created the to-do can change it',
      );
    }

    const groupRows = isCreator
      ? await this.prisma.todo.findMany({ where: { groupId: row.groupId } })
      : [row];
    await this.prisma.$transaction(async (tx) => {
      for (const target of groupRows) {
        const data: Record<string, unknown> = { ...content };
        const current = readChecklist(target.checklist);
        if (body.checklist !== undefined) {
          if (isCreator) {
            data.checklist = wrap(() =>
              parseChecklist(body.checklist, current, 'structure'),
            );
            // The creator's own row also takes the ticks.
            if (target.id === row.id && isAssignee) {
              data.checklist = wrap(() =>
                parseChecklist(
                  body.checklist,
                  data.checklist as never,
                  'ticks',
                ),
              );
            }
          } else if (target.id === row.id) {
            data.checklist = wrap(() =>
              parseChecklist(body.checklist, current, 'ticks'),
            );
          }
        }
        if (target.id === row.id && isAssignee) {
          if (body.status !== undefined) {
            if (body.status !== 'OPEN' && body.status !== 'DONE') {
              throw new BadRequestException('Status must be OPEN or DONE');
            }
            data.status = body.status;
            data.doneAt =
              body.status === 'DONE' ? (target.doneAt ?? new Date()) : null;
          }
          if (body.doneNote !== undefined) {
            data.doneNote = wrap(() =>
              cleanText(body.doneNote, MAX_DONE_NOTE, 'Note'),
            );
          }
        }
        if (Object.keys(data).length) {
          await tx.todo.update({ where: { id: target.id }, data });
        }
      }
    });

    if (isAssignee && body.status !== undefined && row.createdById !== userId) {
      this.game?.syncQuietly(userId);
    }
    const [updated] = await this.loadRows({ id });
    return this.present(updated, userId);
  }

  /** DELETE /todos/:id?scope=group|one – the creator removes it. */
  async remove(userId: string, id: string, scope?: string) {
    const row = await this.prisma.todo.findUnique({
      where: { id },
      select: { createdById: true, groupId: true },
    });
    if (!row) throw new NotFoundException('To-do not found');
    if (row.createdById !== userId) {
      throw new ForbiddenException(
        'Only the person who created the to-do can delete it',
      );
    }
    if (scope === 'one') {
      await this.prisma.todo.delete({ where: { id } });
    } else {
      await this.prisma.todo.deleteMany({ where: { groupId: row.groupId } });
    }
    return { ok: true };
  }

  /**
   * POST /todos/check – { key, done }: ticks an item from the list.
   * todo:<id>, slot:<slotId>:<seriesStart>, task:<calendarTaskId>.
   */
  async check(userId: string, role: string, body: Record<string, unknown>) {
    const key = typeof body.key === 'string' ? body.key : '';
    const done = body.done === true;
    if (key.startsWith('todo:')) {
      return this.update(userId, role, key.slice(5), {
        status: done ? 'DONE' : 'OPEN',
      });
    }
    if (key.startsWith('task:')) {
      await this.calendar.updateTask(userId, role, key.slice(5), {
        status: done ? 'COMPLETED' : 'PLANNED',
      });
      return { key, done };
    }
    const slot =
      /^slot:([A-Za-z0-9_-]{1,64}):(\d{4}-\d{2}-\d{2}T[\d:.]+Z)$/.exec(key);
    if (slot) {
      const found = await this.prisma.practiceSlot.findUnique({
        where: { id: slot[1] },
        select: { playerId: true, teamId: true },
      });
      const ok =
        found &&
        (found.teamId
          ? await this.canSeeTeam(userId, role, found.teamId)
          : found.playerId === userId);
      if (!ok) throw new NotFoundException('Training not found');
      if (done) {
        await this.prisma.todoCheck.upsert({
          where: { userId_itemKey: { userId, itemKey: key } },
          create: { userId, itemKey: key },
          update: {},
        });
      } else {
        await this.prisma.todoCheck.deleteMany({
          where: { userId, itemKey: key },
        });
      }
      return { key, done };
    }
    throw new BadRequestException('This item cannot be ticked here');
  }
}
