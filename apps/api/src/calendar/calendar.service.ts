import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Inject,
  Optional,
} from '@nestjs/common';
import { GAME_HOOKS, type GameHooks } from '../game/game-hooks';
import { PrismaService } from '../prisma/prisma.service';
import {
  assertCoachCanSeePlayer,
  assertCoachLinkedToPlayer,
  assertTeamAccess,
  coachTeamsWhere,
} from '../teams/team-access';
import { eventOccurrenceKey, slotOccurrenceKey } from './attendance.service';
import {
  applyExceptions,
  fitsEffectiveOccurrence,
  insideCancelledOccurrence,
  loadSlotExceptions,
  occurrenceChangeFields,
  type SlotException,
} from './occurrences';
import {
  AvailabilityBlockType,
  CalendarTaskStatus,
  OwnerType,
  Prisma,
  Recurrence,
  TournamentPriority,
} from '@challengepoint/db';

type TeamSummarySelect = { id: true; shortName: true; icon: true };
const TEAM_SELECT = {
  id: true,
  shortName: true,
  icon: true,
} satisfies TeamSummarySelect;
const CALENDAR_LESSON_SELECT = {
  id: true,
  name: true,
  focusArea: true,
  durationMinutes: true,
  trainingObjective: true,
  successCriteria: true,
  plannedExercises: true,
  subCapability: true,
  subSubCapability: true,
} satisfies Prisma.TrainingLessonSelect;

type CalendarTaskWithLesson = Prisma.CalendarTaskGetPayload<{
  include: { lesson: { select: typeof CALENDAR_LESSON_SELECT } };
}>;

type PracticeSlotWithTasks = Prisma.PracticeSlotGetPayload<{
  include: {
    tasks: { include: { lesson: { select: typeof CALENDAR_LESSON_SELECT } } };
    team: { select: typeof TEAM_SELECT };
  };
}>;

export interface SlotOccurrence {
  start: Date;
  end: Date;
}

interface RawSlot {
  id: string;
  ownerType: OwnerType;
  playerId: string | null;
  teamId: string | null;
  team: { id: string; shortName: string; icon: string | null } | null;
  title: string;
  recurrence: string;
  recurrenceEndDate: Date | null;
  startTime: Date;
  endTime: Date;
  tasks: CalendarTaskWithLesson[];
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

function addRecurringStep(date: Date, recurrence: string) {
  switch (recurrence) {
    case 'DAILY':
      date.setDate(date.getDate() + 1);
      break;
    case 'WEEKLY':
      date.setDate(date.getDate() + 7);
      break;
    case 'MONTHLY':
      date.setMonth(date.getMonth() + 1);
      break;
  }
}

function expandRecurringOccurrences(
  range: {
    startTime: Date;
    endTime: Date;
    recurrence: string;
    recurrenceEndDate: Date | null;
  },
  limit: Date,
): SlotOccurrence[] {
  const duration = range.endTime.getTime() - range.startTime.getTime();

  if (range.recurrence === 'NONE') {
    return [{ start: new Date(range.startTime), end: new Date(range.endTime) }];
  }

  const upperBound = range.recurrenceEndDate
    ? new Date(Math.min(range.recurrenceEndDate.getTime(), limit.getTime()))
    : limit;

  const occurrences: SlotOccurrence[] = [];
  const current = new Date(range.startTime);

  while (current <= upperBound && occurrences.length < 500) {
    occurrences.push({
      start: new Date(current),
      end: new Date(current.getTime() + duration),
    });
    addRecurringStep(current, range.recurrence);
  }

  return occurrences;
}

function getDefaultExpansionLimit(base: Date) {
  const limit = new Date(base);
  limit.setMonth(limit.getMonth() + 6);
  return limit;
}

function formatWindow(start: Date, end: Date) {
  const date = start.toLocaleDateString();
  const startTime = start.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const endTime = end.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${date} ${startTime}-${endTime}`;
}

function startOfWeek(date: Date) {
  const start = new Date(date);
  const day = start.getDay();
  const diff = (day + 6) % 7;
  start.setDate(start.getDate() - diff);
  start.setHours(0, 0, 0, 0);
  return start;
}

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(GAME_HOOKS) private readonly game?: GameHooks,
  ) {}

  private validateDateRange(
    start: Date,
    end: Date,
    message = 'Start time must be before end time',
  ) {
    if (
      !(start instanceof Date) ||
      Number.isNaN(start.getTime()) ||
      !(end instanceof Date) ||
      Number.isNaN(end.getTime())
    ) {
      throw new BadRequestException('Invalid date value');
    }
    if (start >= end) {
      throw new BadRequestException(message);
    }
  }

  /** Writes on a player's data need a real coach–player link. */
  private async assertCoachPlayerLink(coachId: string, playerId: string) {
    await assertCoachLinkedToPlayer(this.prisma, coachId, playerId);
  }

  private requireCoachOrAdmin(role: string) {
    if (role !== 'COACH' && role !== 'ADMIN') {
      throw new ForbiddenException(
        'Only coaches and admins can manage team training windows',
      );
    }
  }

  /** Head coach or coaching staff of the team. */
  private async assertCoachOwnsTeam(coachId: string, teamId: string) {
    return assertTeamAccess(this.prisma, coachId, 'COACH', teamId);
  }

  /**
   * Changing or deleting a team training/event: the head coach may change
   * everything of the team, further coaches only what they created.
   */
  private async assertCanChangeTeamItem(
    coachId: string,
    teamId: string,
    createdById: string | null,
  ) {
    const access = await this.assertCoachOwnsTeam(coachId, teamId);
    if (!access.isHead && createdById !== coachId) {
      throw new ForbiddenException(
        'Only the head coach or the coach who planned it can change this',
      );
    }
  }

  private async assertCanAccessPlayer(
    userId: string,
    role: string,
    playerId: string,
  ) {
    if (userId === playerId || role === 'ADMIN') return;
    await this.assertCoachPlayerLink(userId, playerId);
  }

  /**
   * Reading a player's calendar: linked players and members of the coach's
   * teams (head coach or staff), so team coaches see absences when planning.
   */
  private async assertCanReadPlayer(
    userId: string,
    role: string,
    playerId: string,
  ) {
    if (userId === playerId || role === 'ADMIN') return;
    await assertCoachCanSeePlayer(this.prisma, userId, playerId);
  }

  private async getActiveTeamIdsForPlayer(playerId: string) {
    const memberships = await this.prisma.teamMember.findMany({
      where: { userId: playerId },
      select: { teamId: true },
    });
    return memberships.map((membership) => membership.teamId);
  }

  private async getActivePlayerIdsForTeam(teamId: string) {
    const memberships = await this.prisma.teamMember.findMany({
      where: { teamId },
      select: { userId: true },
    });
    return memberships.map((membership) => membership.userId);
  }

  /**
   * Occurrences with single changes applied (moved/cancelled). A moved one
   * stays near its series time, so the window only needs a margin.
   */
  private effectiveOccurrences(
    slot: RawSlot | PracticeSlotWithTasks,
    base: SlotOccurrence[],
    exceptions: SlotException[] | undefined,
    limit: Date,
  ) {
    const margin = 61 * 24 * 60 * 60 * 1000;
    return applyExceptions(slot, base, exceptions, {
      from: new Date(slot.startTime.getTime() - margin),
      to: limit,
    });
  }

  private expandSlot(slot: RawSlot, exceptions?: SlotException[]) {
    const limit = getDefaultExpansionLimit(new Date(slot.startTime));
    return {
      id: slot.id,
      ownerType: slot.ownerType,
      playerId: slot.playerId,
      teamId: slot.teamId,
      team: slot.team,
      title: slot.title,
      recurrence: slot.recurrence,
      recurrenceEndDate: slot.recurrenceEndDate,
      occurrences: this.effectiveOccurrences(
        slot,
        expandRecurringOccurrences(slot, limit),
        exceptions,
        limit,
      ),
      tasks: slot.tasks,
    };
  }

  async ensureNoAvailabilityConflicts(
    playerIds: string[],
    intervals: SlotOccurrence[],
    ignoreAvailabilityBlockId?: string,
    /** 409 with the list, so the client can offer "save anyway". */
    asConflict = false,
  ) {
    if (playerIds.length === 0 || intervals.length === 0) return;

    const latestEnd = intervals.reduce(
      (max, interval) =>
        interval.end.getTime() > max.getTime() ? interval.end : max,
      intervals[0].end,
    );

    const blocks = await this.prisma.availabilityBlock.findMany({
      where: {
        playerId: { in: playerIds },
        ...(ignoreAvailabilityBlockId
          ? { id: { not: ignoreAvailabilityBlockId } }
          : {}),
      },
      select: {
        id: true,
        title: true,
        type: true,
        startTime: true,
        endTime: true,
        recurrence: true,
        recurrenceEndDate: true,
        player: { select: { firstName: true, lastName: true, email: true } },
      },
      orderBy: { startTime: 'asc' },
    });

    const conflictMessages: string[] = [];

    for (const block of blocks) {
      const occurrences = expandRecurringOccurrences(block, latestEnd);
      for (const occurrence of occurrences) {
        const interval = intervals.find((candidate) =>
          overlaps(
            candidate.start,
            candidate.end,
            occurrence.start,
            occurrence.end,
          ),
        );
        if (!interval) continue;
        const playerName =
          [block.player.firstName, block.player.lastName]
            .filter(Boolean)
            .join(' ') || block.player.email;
        conflictMessages.push(
          `${playerName}: ${block.title} (${block.type}) at ${formatWindow(occurrence.start, occurrence.end)}`,
        );
        break;
      }
      if (conflictMessages.length >= 5) break;
    }

    if (conflictMessages.length > 0 && asConflict) {
      throw new ConflictException({
        statusCode: 409,
        message: `Some players are not available: ${conflictMessages.join('; ')}`,
        conflicts: conflictMessages,
      });
    }
    if (conflictMessages.length > 0) {
      throw new BadRequestException(
        `Scheduling conflict with blackout time: ${conflictMessages.join('; ')}`,
      );
    }
  }

  /**
   * A lesson must lie inside an occurrence that takes place. `sameTimeOfDay`
   * is the old UTC time-of-day check; it stays valid for series without
   * single changes (it also accepts lessons planned before a DST change).
   */
  private async assertTaskFits(
    slot: {
      id: string;
      startTime: Date;
      endTime: Date;
      recurrence: string;
      recurrenceEndDate: Date | null;
    },
    start: Date,
    end: Date,
    sameTimeOfDay: boolean,
  ) {
    const exceptions =
      (await loadSlotExceptions(this.prisma, [slot.id])).get(slot.id) ?? [];
    if (fitsEffectiveOccurrence(slot, exceptions, start, end)) return;
    if (insideCancelledOccurrence(slot, exceptions, start, end)) {
      throw new BadRequestException(
        'This training was cancelled – plan the lesson in another one',
      );
    }
    if (sameTimeOfDay && exceptions.length === 0) return;
    throw new BadRequestException(
      'Task time must be within the practice slot window',
    );
  }

  private async getPlayerIdsForSlot(slotId: string) {
    const slot = await this.prisma.practiceSlot.findUnique({
      where: { id: slotId },
      select: { ownerType: true, playerId: true, teamId: true },
    });
    if (!slot) throw new NotFoundException('Practice slot not found');
    if (slot.ownerType === OwnerType.PLAYER) {
      return slot.playerId ? [slot.playerId] : [];
    }
    return slot.teamId ? this.getActivePlayerIdsForTeam(slot.teamId) : [];
  }

  private buildTaskIntervals(starts: Date[], durationMinutes: number) {
    return starts.map((start) => ({
      start,
      end: new Date(start.getTime() + durationMinutes * 60_000),
    }));
  }

  async listSlots(userId: string, role: string, playerId?: string) {
    const targetId = playerId ?? userId;
    await this.assertCanReadPlayer(userId, role, targetId);

    const activeTeamIds = await this.getActiveTeamIdsForPlayer(targetId);

    return this.prisma.practiceSlot.findMany({
      where: {
        OR: [
          { ownerType: OwnerType.PLAYER, playerId: targetId },
          ...(activeTeamIds.length > 0
            ? [{ ownerType: OwnerType.TEAM, teamId: { in: activeTeamIds } }]
            : []),
        ],
      },
      include: {
        team: { select: TEAM_SELECT },
        tasks: {
          include: {
            lesson: { select: CALENDAR_LESSON_SELECT },
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  async createSlot(
    userId: string,
    data: {
      title: string;
      startTime: string;
      endTime: string;
      recurrence?: string;
      recurrenceEndDate?: string;
    },
  ) {
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    this.validateDateRange(startTime, endTime);

    const recurrenceEndDate = data.recurrenceEndDate
      ? new Date(data.recurrenceEndDate)
      : null;
    const conflictLimit =
      recurrenceEndDate ?? getDefaultExpansionLimit(startTime);
    const intervals = expandRecurringOccurrences(
      {
        startTime,
        endTime,
        recurrence: (data.recurrence ?? Recurrence.NONE) as Recurrence,
        recurrenceEndDate,
      },
      conflictLimit,
    );
    await this.ensureNoAvailabilityConflicts([userId], intervals);

    return this.prisma.practiceSlot.create({
      data: {
        ownerType: OwnerType.PLAYER,
        playerId: userId,
        createdById: userId,
        teamId: null,
        title: data.title,
        startTime,
        endTime,
        recurrence: (data.recurrence ?? Recurrence.NONE) as Recurrence,
        recurrenceEndDate,
      },
      include: { team: { select: TEAM_SELECT } },
    });
  }

  async listTeamSlots(userId: string, role: string, teamId: string) {
    this.requireCoachOrAdmin(role);
    if (role !== 'ADMIN') {
      await this.assertCoachOwnsTeam(userId, teamId);
    }
    const slots = await this.prisma.practiceSlot.findMany({
      where: { ownerType: OwnerType.TEAM, teamId },
      include: {
        tasks: {
          include: {
            lesson: { select: CALENDAR_LESSON_SELECT },
          },
        },
        team: { select: TEAM_SELECT },
      },
      orderBy: { startTime: 'asc' },
    });
    const exceptions = await loadSlotExceptions(
      this.prisma,
      slots.map((slot) => slot.id),
    );
    return slots.map((slot) => this.expandSlot(slot, exceptions.get(slot.id)));
  }

  async createTeamSlot(
    userId: string,
    role: string,
    teamId: string,
    data: {
      title: string;
      startTime: string;
      endTime: string;
      recurrence?: string;
      recurrenceEndDate?: string;
      /** Save even if players are unavailable then. */
      force?: boolean;
    },
  ) {
    this.requireCoachOrAdmin(role);
    if (role !== 'ADMIN') {
      await this.assertCoachOwnsTeam(userId, teamId);
    }

    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    this.validateDateRange(startTime, endTime);

    const recurrenceEndDate = data.recurrenceEndDate
      ? new Date(data.recurrenceEndDate)
      : null;
    const conflictLimit =
      recurrenceEndDate ?? getDefaultExpansionLimit(startTime);
    const intervals = expandRecurringOccurrences(
      {
        startTime,
        endTime,
        recurrence: (data.recurrence ?? Recurrence.NONE) as Recurrence,
        recurrenceEndDate,
      },
      conflictLimit,
    );
    if (!data.force) {
      const playerIds = await this.getActivePlayerIdsForTeam(teamId);
      await this.ensureNoAvailabilityConflicts(
        playerIds,
        intervals,
        undefined,
        true,
      );
    }

    const slot = await this.prisma.practiceSlot.create({
      data: {
        ownerType: OwnerType.TEAM,
        playerId: null,
        teamId,
        createdById: userId,
        title: data.title,
        startTime,
        endTime,
        recurrence: (data.recurrence ?? Recurrence.NONE) as Recurrence,
        recurrenceEndDate,
      },
      include: {
        tasks: {
          include: {
            lesson: { select: CALENDAR_LESSON_SELECT },
          },
        },
        team: { select: TEAM_SELECT },
      },
    });
    return this.expandSlot(slot);
  }

  async updateSlot(
    userId: string,
    role: string,
    slotId: string,
    data: {
      title?: string;
      startTime?: string;
      endTime?: string;
      recurrence?: string;
      recurrenceEndDate?: string | null;
      /** Save even if players are unavailable then (team windows). */
      force?: boolean;
    },
  ) {
    const slot = await this.prisma.practiceSlot.findUnique({
      where: { id: slotId },
      include: { team: true },
    });
    if (!slot) throw new NotFoundException('Practice slot not found');
    if (slot.ownerType === OwnerType.TEAM) {
      this.requireCoachOrAdmin(role);
      if (role !== 'ADMIN' && slot.teamId) {
        await this.assertCanChangeTeamItem(
          userId,
          slot.teamId,
          slot.createdById,
        );
      }
    } else if (slot.playerId !== userId) {
      throw new ForbiddenException('Not your practice slot');
    }

    const startTime = data.startTime
      ? new Date(data.startTime)
      : slot.startTime;
    const endTime = data.endTime ? new Date(data.endTime) : slot.endTime;
    this.validateDateRange(startTime, endTime);
    const recurrence = (data.recurrence ?? slot.recurrence) as Recurrence;
    const recurrenceEndDate =
      data.recurrenceEndDate !== undefined
        ? data.recurrenceEndDate
          ? new Date(data.recurrenceEndDate)
          : null
        : slot.recurrenceEndDate;

    const conflictLimit =
      recurrenceEndDate ?? getDefaultExpansionLimit(startTime);
    const intervals = expandRecurringOccurrences(
      {
        startTime,
        endTime,
        recurrence,
        recurrenceEndDate,
      },
      conflictLimit,
    );
    const affectedPlayerIds =
      slot.ownerType === OwnerType.TEAM && slot.teamId
        ? await this.getActivePlayerIdsForTeam(slot.teamId)
        : slot.playerId
          ? [slot.playerId]
          : [];
    const timeChanged =
      startTime.getTime() !== slot.startTime.getTime() ||
      endTime.getTime() !== slot.endTime.getTime() ||
      recurrence !== slot.recurrence;
    if (timeChanged && !data.force) {
      await this.ensureNoAvailabilityConflicts(
        affectedPlayerIds,
        intervals,
        undefined,
        // Team windows: 409 with the list so the coach can save anyway.
        slot.ownerType === OwnerType.TEAM,
      );
    }

    // One-time sessions: planned lessons move along and must still fit.
    const movesTasks =
      slot.recurrence === Recurrence.NONE && recurrence === Recurrence.NONE;
    const delta = startTime.getTime() - slot.startTime.getTime();
    const slotTasks = movesTasks
      ? await this.prisma.calendarTask.findMany({
          where: { practiceSlotId: slotId },
          select: { id: true, scheduledDate: true, durationMinutes: true },
        })
      : [];
    const outside = slotTasks.some((task) => {
      const taskStart = task.scheduledDate.getTime() + delta;
      const taskEnd = taskStart + task.durationMinutes * 60_000;
      return taskStart < startTime.getTime() || taskEnd > endTime.getTime();
    });
    if (outside) {
      throw new BadRequestException(
        'A planned lesson would no longer fit into the training – shorten or remove it first',
      );
    }

    const updated = await this.prisma.practiceSlot.update({
      where: { id: slotId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.startTime !== undefined ? { startTime } : {}),
        ...(data.endTime !== undefined ? { endTime } : {}),
        ...(data.recurrence !== undefined ? { recurrence } : {}),
        ...(data.recurrenceEndDate !== undefined ? { recurrenceEndDate } : {}),
      },
      include: { team: { select: TEAM_SELECT } },
    });

    // Single moved/cancelled occurrences belong to the old series times.
    let occurrenceChangesReset = 0;
    if (timeChanged) {
      const dropped = await this.prisma.practiceSlotException.deleteMany({
        where: { practiceSlotId: slotId },
      });
      occurrenceChangesReset = dropped.count;
    }

    // A one-time session that moved takes its planned lessons along, and
    // the players are asked again (the old answers were for the old time).
    let answersReset = 0;
    if (movesTasks && delta !== 0) {
      for (const task of slotTasks) {
        await this.prisma.calendarTask.update({
          where: { id: task.id },
          data: {
            scheduledDate: new Date(task.scheduledDate.getTime() + delta),
          },
        });
      }
      const reset = await this.prisma.attendance.deleteMany({
        where: { practiceSlotId: slotId },
      });
      answersReset = reset.count;
    }
    return { ...updated, answersReset, occurrenceChangesReset };
  }

  async deleteSlot(userId: string, role: string, slotId: string) {
    const slot = await this.prisma.practiceSlot.findUnique({
      where: { id: slotId },
      include: { team: true },
    });
    if (!slot) throw new NotFoundException('Practice slot not found');
    if (slot.ownerType === OwnerType.TEAM) {
      this.requireCoachOrAdmin(role);
      if (role !== 'ADMIN' && slot.teamId) {
        await this.assertCanChangeTeamItem(
          userId,
          slot.teamId,
          slot.createdById,
        );
      }
    } else if (slot.playerId !== userId) {
      throw new ForbiddenException('Not your practice slot');
    }

    await this.prisma.practiceSlot.delete({ where: { id: slotId } });
    return { ok: true };
  }

  async listAvailabilityBlocks(
    userId: string,
    role: string,
    playerId?: string,
  ) {
    const targetPlayerId = playerId ?? userId;
    await this.assertCanReadPlayer(userId, role, targetPlayerId);
    return this.prisma.availabilityBlock.findMany({
      where: { playerId: targetPlayerId },
      orderBy: { startTime: 'asc' },
    });
  }

  async createAvailabilityBlock(
    userId: string,
    role: string,
    data: {
      playerId?: string;
      title: string;
      type?: string;
      startTime: string;
      endTime: string;
      recurrence?: string;
      recurrenceEndDate?: string;
      notes?: string;
    },
  ) {
    const playerId = data.playerId ?? userId;
    await this.assertCanAccessPlayer(userId, role, playerId);
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    this.validateDateRange(startTime, endTime);

    return this.prisma.availabilityBlock.create({
      data: {
        playerId,
        title: data.title,
        type: (data.type ??
          AvailabilityBlockType.CUSTOM) as AvailabilityBlockType,
        startTime,
        endTime,
        recurrence: (data.recurrence ?? Recurrence.NONE) as Recurrence,
        recurrenceEndDate: data.recurrenceEndDate
          ? new Date(data.recurrenceEndDate)
          : null,
        notes: data.notes,
      },
    });
  }

  async updateAvailabilityBlock(
    userId: string,
    role: string,
    blockId: string,
    data: {
      title?: string;
      type?: string;
      startTime?: string;
      endTime?: string;
      recurrence?: string;
      recurrenceEndDate?: string | null;
      notes?: string | null;
    },
  ) {
    const block = await this.prisma.availabilityBlock.findUnique({
      where: { id: blockId },
    });
    if (!block) throw new NotFoundException('Availability block not found');
    await this.assertCanAccessPlayer(userId, role, block.playerId);

    const startTime = data.startTime
      ? new Date(data.startTime)
      : block.startTime;
    const endTime = data.endTime ? new Date(data.endTime) : block.endTime;
    this.validateDateRange(startTime, endTime);

    return this.prisma.availabilityBlock.update({
      where: { id: blockId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.type !== undefined
          ? { type: data.type as AvailabilityBlockType }
          : {}),
        ...(data.startTime !== undefined ? { startTime } : {}),
        ...(data.endTime !== undefined ? { endTime } : {}),
        ...(data.recurrence !== undefined
          ? { recurrence: data.recurrence as Recurrence }
          : {}),
        ...(data.recurrenceEndDate !== undefined
          ? {
              recurrenceEndDate: data.recurrenceEndDate
                ? new Date(data.recurrenceEndDate)
                : null,
            }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });
  }

  async deleteAvailabilityBlock(userId: string, role: string, blockId: string) {
    const block = await this.prisma.availabilityBlock.findUnique({
      where: { id: blockId },
    });
    if (!block) throw new NotFoundException('Availability block not found');
    await this.assertCanAccessPlayer(userId, role, block.playerId);
    await this.prisma.availabilityBlock.delete({ where: { id: blockId } });
    return { ok: true };
  }

  async listTeamEvents(userId: string, role: string, teamId?: string) {
    this.requireCoachOrAdmin(role);
    if (teamId && role !== 'ADMIN') {
      await this.assertCoachOwnsTeam(userId, teamId);
    }
    return this.prisma.teamEvent.findMany({
      where: teamId
        ? { teamId }
        : role === 'ADMIN'
          ? {}
          : { team: coachTeamsWhere(userId) },
      orderBy: { startTime: 'asc' },
    });
  }

  async createTeamEvent(
    userId: string,
    role: string,
    data: {
      teamId: string;
      title: string;
      description?: string;
      location?: string;
      startTime: string;
      endTime: string;
      /** Save even if players are unavailable then. */
      force?: boolean;
    },
  ) {
    this.requireCoachOrAdmin(role);
    if (!data.teamId) throw new BadRequestException('teamId is required');
    if (role !== 'ADMIN') {
      await this.assertCoachOwnsTeam(userId, data.teamId);
    }
    const title = this.cleanEventText(data.title, 120);
    if (!title) throw new BadRequestException('Title is required');
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    this.validateDateRange(startTime, endTime);
    if (!data.force) {
      const playerIds = await this.getActivePlayerIdsForTeam(data.teamId);
      await this.ensureNoAvailabilityConflicts(
        playerIds,
        [{ start: startTime, end: endTime }],
        undefined,
        true,
      );
    }

    return this.prisma.teamEvent.create({
      data: {
        teamId: data.teamId,
        coachId: userId,
        title,
        description: this.cleanEventText(data.description, 2000),
        location: this.cleanEventText(data.location, 200),
        startTime,
        endTime,
      },
    });
  }

  async updateTeamEvent(
    userId: string,
    role: string,
    eventId: string,
    data: {
      title?: string;
      description?: string | null;
      location?: string | null;
      startTime?: string;
      endTime?: string;
      force?: boolean;
    },
  ) {
    this.requireCoachOrAdmin(role);
    const event = await this.prisma.teamEvent.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Team event not found');
    if (role !== 'ADMIN') {
      await this.assertCanChangeTeamItem(userId, event.teamId, event.coachId);
    }
    const startTime = data.startTime
      ? new Date(data.startTime)
      : event.startTime;
    const endTime = data.endTime ? new Date(data.endTime) : event.endTime;
    this.validateDateRange(startTime, endTime);
    const timeChanged =
      startTime.getTime() !== event.startTime.getTime() ||
      endTime.getTime() !== event.endTime.getTime();
    if (timeChanged && !data.force) {
      const playerIds = await this.getActivePlayerIdsForTeam(event.teamId);
      await this.ensureNoAvailabilityConflicts(
        playerIds,
        [{ start: startTime, end: endTime }],
        undefined,
        true,
      );
    }
    let title: string | undefined;
    if (data.title !== undefined) {
      title = this.cleanEventText(data.title, 120) ?? undefined;
      if (!title) throw new BadRequestException('Title is required');
    }

    const updated = await this.prisma.teamEvent.update({
      where: { id: eventId },
      data: {
        ...(title !== undefined ? { title } : {}),
        ...(data.description !== undefined
          ? { description: this.cleanEventText(data.description, 2000) }
          : {}),
        ...(data.location !== undefined
          ? { location: this.cleanEventText(data.location, 200) }
          : {}),
        ...(data.startTime !== undefined ? { startTime } : {}),
        ...(data.endTime !== undefined ? { endTime } : {}),
      },
    });
    // A new time is a new question: earlier answers no longer apply.
    const reset = timeChanged
      ? await this.prisma.attendance.deleteMany({
          where: { occurrenceKey: eventOccurrenceKey(eventId) },
        })
      : { count: 0 };
    if (timeChanged) {
      // New time, new question: reminders may be sent again.
      await this.prisma.attendanceReminder.deleteMany({
        where: { occurrenceKey: eventOccurrenceKey(eventId) },
      });
    }
    return { ...updated, answersReset: reset.count };
  }

  private cleanEventText(value: string | null | undefined, max: number) {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
      throw new BadRequestException('Text fields must be strings');
    }
    const trimmed = value.trim();
    if (trimmed.length > max) {
      throw new BadRequestException(`Text is longer than ${max} characters`);
    }
    return trimmed || null;
  }

  async deleteTeamEvent(userId: string, role: string, eventId: string) {
    this.requireCoachOrAdmin(role);
    const event = await this.prisma.teamEvent.findUnique({
      where: { id: eventId },
    });
    if (!event) throw new NotFoundException('Team event not found');
    if (role !== 'ADMIN') {
      await this.assertCanChangeTeamItem(userId, event.teamId, event.coachId);
    }
    await this.prisma.teamEvent.delete({ where: { id: eventId } });
    return { ok: true };
  }

  async listTournaments(userId: string, role: string, playerId?: string) {
    const targetPlayerId = playerId ?? userId;
    await this.assertCanReadPlayer(userId, role, targetPlayerId);
    return this.prisma.tournament.findMany({
      where: { playerId: targetPlayerId },
      orderBy: { startTime: 'asc' },
    });
  }

  async createTournament(
    userId: string,
    role: string,
    data: {
      playerId?: string;
      title: string;
      description?: string;
      location?: string;
      startTime: string;
      endTime: string;
      priority?: string;
    },
  ) {
    const playerId = data.playerId ?? userId;
    await this.assertCanAccessPlayer(userId, role, playerId);
    const startTime = new Date(data.startTime);
    const endTime = new Date(data.endTime);
    this.validateDateRange(startTime, endTime);
    await this.ensureNoAvailabilityConflicts(
      [playerId],
      [{ start: startTime, end: endTime }],
    );

    return this.prisma.tournament.create({
      data: {
        playerId,
        title: data.title,
        description: data.description,
        location: data.location,
        startTime,
        endTime,
        priority: (data.priority ??
          TournamentPriority.PRIORITY_2) as TournamentPriority,
      },
    });
  }

  async updateTournament(
    userId: string,
    role: string,
    tournamentId: string,
    data: {
      title?: string;
      description?: string | null;
      location?: string | null;
      startTime?: string;
      endTime?: string;
      priority?: string;
    },
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
    });
    if (!tournament) throw new NotFoundException('Tournament not found');
    await this.assertCanAccessPlayer(userId, role, tournament.playerId);
    const startTime = data.startTime
      ? new Date(data.startTime)
      : tournament.startTime;
    const endTime = data.endTime ? new Date(data.endTime) : tournament.endTime;
    this.validateDateRange(startTime, endTime);
    await this.ensureNoAvailabilityConflicts(
      [tournament.playerId],
      [{ start: startTime, end: endTime }],
    );

    return this.prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.location !== undefined ? { location: data.location } : {}),
        ...(data.startTime !== undefined ? { startTime } : {}),
        ...(data.endTime !== undefined ? { endTime } : {}),
        ...(data.priority !== undefined
          ? { priority: data.priority as TournamentPriority }
          : {}),
      },
    });
  }

  async deleteTournament(userId: string, role: string, tournamentId: string) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
    });
    if (!tournament) throw new NotFoundException('Tournament not found');
    await this.assertCanAccessPlayer(userId, role, tournament.playerId);
    await this.prisma.tournament.delete({ where: { id: tournamentId } });
    return { ok: true };
  }

  async listSlotTasks(userId: string, role: string, slotId: string) {
    const slot = await this.prisma.practiceSlot.findUnique({
      where: { id: slotId },
      include: { team: true },
    });
    if (!slot) throw new NotFoundException('Practice slot not found');

    if (slot.ownerType === OwnerType.TEAM) {
      const membership = slot.teamId
        ? await this.prisma.teamMember.findFirst({
            where: { teamId: slot.teamId, userId },
          })
        : null;
      if (!membership) {
        this.requireCoachOrAdmin(role);
        if (role !== 'ADMIN') {
          await this.assertCoachOwnsTeam(userId, slot.teamId ?? '');
        }
      }
    } else if (slot.playerId !== userId) {
      if (!slot.playerId) {
        throw new NotFoundException('Practice slot player not found');
      }
      await assertCoachCanSeePlayer(this.prisma, userId, slot.playerId);
    }

    return this.prisma.calendarTask.findMany({
      where: { practiceSlotId: slotId },
      include: {
        lesson: {
          select: CALENDAR_LESSON_SELECT,
        },
      },
      orderBy: { scheduledDate: 'asc' },
    });
  }

  async assignTask(
    coachId: string,
    role: string,
    slotId: string,
    data: {
      title: string;
      description: string;
      durationMinutes: number;
      scheduledDate: string;
      recurrenceCount?: number;
      recurrenceWeeks?: number;
      lessonId?: string;
    },
  ) {
    const slot = await this.prisma.practiceSlot.findUnique({
      where: { id: slotId },
      include: { team: true },
    });
    if (!slot) throw new NotFoundException('Practice slot not found');

    if (slot.ownerType === OwnerType.TEAM) {
      if (role !== 'ADMIN' && slot.teamId) {
        await this.assertCoachOwnsTeam(coachId, slot.teamId);
      }
    } else if (slot.playerId) {
      await this.assertCoachPlayerLink(coachId, slot.playerId);
    }

    const scheduledDate = new Date(data.scheduledDate);
    const scheduledEnd = new Date(
      scheduledDate.getTime() + data.durationMinutes * 60_000,
    );
    this.validateDateRange(
      scheduledDate,
      scheduledEnd,
      'Task duration must be positive',
    );

    const slotStartMins =
      slot.startTime.getUTCHours() * 60 + slot.startTime.getUTCMinutes();
    const slotEndMins =
      slot.endTime.getUTCHours() * 60 + slot.endTime.getUTCMinutes();
    const taskStartMins =
      scheduledDate.getUTCHours() * 60 + scheduledDate.getUTCMinutes();
    const taskEndMins = taskStartMins + data.durationMinutes;

    await this.assertTaskFits(
      slot,
      scheduledDate,
      scheduledEnd,
      taskStartMins >= slotStartMins && taskEndMins <= slotEndMins,
    );

    const affectedPlayerIds = await this.getPlayerIdsForSlot(slotId);

    if (!data.recurrenceCount || !data.recurrenceWeeks) {
      await this.ensureNoAvailabilityConflicts(affectedPlayerIds, [
        { start: scheduledDate, end: scheduledEnd },
      ]);
      return [
        await this.prisma.calendarTask.create({
          data: {
            practiceSlotId: slotId,
            coachId,
            title: data.title,
            description: data.description,
            durationMinutes: data.durationMinutes,
            scheduledDate,
            lessonId: data.lessonId ?? null,
          },
          include: {
            lesson: { select: CALENDAR_LESSON_SELECT },
          },
        }),
      ];
    }

    const windowEnd = new Date(scheduledDate);
    windowEnd.setDate(windowEnd.getDate() + data.recurrenceWeeks * 7);

    // Only occurrences at the regular time: moved or cancelled ones are
    // planned one by one.
    const slotExceptions =
      (await loadSlotExceptions(this.prisma, [slotId])).get(slotId) ?? [];
    const occurrences = applyExceptions(
      slot,
      expandRecurringOccurrences(slot, windowEnd),
      slotExceptions,
    ).filter((occ) => occ.status === 'scheduled' && occ.start >= scheduledDate);

    if (occurrences.length === 0) {
      throw new BadRequestException(
        'No practice slot occurrences found in the specified window',
      );
    }

    const step = Math.max(
      1,
      Math.floor(occurrences.length / data.recurrenceCount),
    );
    const selected = occurrences
      .filter((_, index) => index % step === 0)
      .slice(0, data.recurrenceCount);

    const taskStarts = selected.map((occ) => {
      const taskDate = new Date(occ.start);
      taskDate.setUTCHours(scheduledDate.getUTCHours());
      taskDate.setUTCMinutes(scheduledDate.getUTCMinutes());
      taskDate.setUTCSeconds(0);
      taskDate.setUTCMilliseconds(0);
      return taskDate;
    });
    await this.ensureNoAvailabilityConflicts(
      affectedPlayerIds,
      this.buildTaskIntervals(taskStarts, data.durationMinutes),
    );

    return Promise.all(
      taskStarts.map((taskDate) =>
        this.prisma.calendarTask.create({
          data: {
            practiceSlotId: slotId,
            coachId,
            title: data.title,
            description: data.description,
            durationMinutes: data.durationMinutes,
            scheduledDate: taskDate,
            lessonId: data.lessonId ?? null,
          },
          include: {
            lesson: { select: CALENDAR_LESSON_SELECT },
          },
        }),
      ),
    );
  }

  async updateTask(
    userId: string,
    role: string,
    taskId: string,
    data: {
      title?: string;
      description?: string;
      durationMinutes?: number;
      scheduledDate?: string;
      status?: string;
      lessonId?: string | null;
    },
  ) {
    const task = await this.prisma.calendarTask.findUnique({
      where: { id: taskId },
      include: {
        practiceSlot: {
          select: {
            ownerType: true,
            playerId: true,
            teamId: true,
            startTime: true,
            endTime: true,
            recurrence: true,
            recurrenceEndDate: true,
          },
        },
      },
    });
    if (!task) throw new NotFoundException('Task not found');

    const playerIds = await this.getPlayerIdsForSlot(task.practiceSlotId);
    const isCoach = task.coachId === userId;
    const isAffectedPlayer = playerIds.includes(userId);
    if (!isCoach && !isAffectedPlayer) {
      throw new ForbiddenException('Not your task');
    }

    if (!isCoach) {
      const forbiddenFields = [
        'title',
        'description',
        'durationMinutes',
        'scheduledDate',
        'lessonId',
      ].some((field) => Object.prototype.hasOwnProperty.call(data, field));
      if (forbiddenFields) {
        throw new ForbiddenException(
          'Players can only update task completion status',
        );
      }
    }

    const durationMinutes = data.durationMinutes ?? task.durationMinutes;
    const scheduledDate = data.scheduledDate
      ? new Date(data.scheduledDate)
      : task.scheduledDate;
    const scheduledEnd = new Date(
      scheduledDate.getTime() + durationMinutes * 60_000,
    );
    this.validateDateRange(
      scheduledDate,
      scheduledEnd,
      'Task duration must be positive',
    );

    const slotStartMins =
      task.practiceSlot.startTime.getUTCHours() * 60 +
      task.practiceSlot.startTime.getUTCMinutes();
    const slotEndMins =
      task.practiceSlot.endTime.getUTCHours() * 60 +
      task.practiceSlot.endTime.getUTCMinutes();
    const taskStartMins =
      scheduledDate.getUTCHours() * 60 + scheduledDate.getUTCMinutes();
    const taskEndMins = taskStartMins + durationMinutes;
    const timeTouched =
      data.scheduledDate !== undefined || data.durationMinutes !== undefined;
    if (timeTouched) {
      await this.assertTaskFits(
        { id: task.practiceSlotId, ...task.practiceSlot },
        scheduledDate,
        scheduledEnd,
        taskStartMins >= slotStartMins && taskEndMins <= slotEndMins,
      );
    } else if (
      (taskStartMins < slotStartMins || taskEndMins > slotEndMins) &&
      !fitsEffectiveOccurrence(
        task.practiceSlot,
        undefined,
        scheduledDate,
        scheduledEnd,
      )
    ) {
      throw new BadRequestException(
        'Task time must be within the practice slot window',
      );
    }

    if (isCoach) {
      await this.ensureNoAvailabilityConflicts(playerIds, [
        { start: scheduledDate, end: scheduledEnd },
      ]);
    }

    const updatedTask = await this.prisma.calendarTask.update({
      where: { id: taskId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
        ...(data.durationMinutes !== undefined ? { durationMinutes } : {}),
        ...(data.scheduledDate !== undefined ? { scheduledDate } : {}),
        ...(data.lessonId !== undefined ? { lessonId: data.lessonId } : {}),
        ...(data.status !== undefined
          ? {
              status: data.status as CalendarTaskStatus,
              completedAt: data.status === 'COMPLETED' ? new Date() : null,
            }
          : {}),
      },
      include: {
        lesson: {
          select: CALENDAR_LESSON_SELECT,
        },
      },
    });
    if (data.status !== undefined) {
      for (const playerId of playerIds) this.game?.syncQuietly(playerId);
    }
    return updatedTask;
  }

  async deleteTask(userId: string, role: string, taskId: string) {
    const task = await this.prisma.calendarTask.findUnique({
      where: { id: taskId },
      include: {
        practiceSlot: {
          select: { playerId: true, teamId: true, ownerType: true },
        },
      },
    });
    if (!task) throw new NotFoundException('Task not found');
    if (task.coachId !== userId) throw new ForbiddenException('Not your task');
    if (
      task.practiceSlot.ownerType === OwnerType.TEAM &&
      task.practiceSlot.teamId &&
      role !== 'ADMIN'
    ) {
      await this.assertCoachOwnsTeam(userId, task.practiceSlot.teamId);
    }

    await this.prisma.calendarTask.delete({ where: { id: taskId } });
    return { ok: true };
  }

  async getPlayerCalendar(userId: string, role: string, playerId: string) {
    await this.assertCanReadPlayer(userId, role, playerId);

    const activeTeamIds = await this.getActiveTeamIdsForPlayer(playerId);
    // Independent reads run together (one round trip instead of six).
    const [
      slots,
      availabilityBlocks,
      teamEvents,
      tournaments,
      assignments,
      milestones,
    ] = await Promise.all([
      this.prisma.practiceSlot.findMany({
        where: {
          OR: [
            { ownerType: OwnerType.PLAYER, playerId },
            ...(activeTeamIds.length > 0
              ? [{ ownerType: OwnerType.TEAM, teamId: { in: activeTeamIds } }]
              : []),
          ],
        },
        include: {
          tasks: {
            include: {
              lesson: { select: CALENDAR_LESSON_SELECT },
            },
          },
          team: { select: TEAM_SELECT },
        },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.availabilityBlock.findMany({
        where: { playerId },
        orderBy: { startTime: 'asc' },
      }),
      activeTeamIds.length
        ? this.prisma.teamEvent.findMany({
            where: { teamId: { in: activeTeamIds } },
            include: { team: { select: { shortName: true } } },
            orderBy: { startTime: 'asc' },
          })
        : Promise.resolve([]),
      this.prisma.tournament.findMany({
        where: { playerId },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.lessonAssignment.findMany({
        where: { playerId, dueDate: { not: null } },
        include: {
          lesson: {
            select: CALENDAR_LESSON_SELECT,
          },
        },
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.developmentPlanMilestone.findMany({
        where: {
          plan: {
            OR: [
              { ownerType: OwnerType.PLAYER, playerId },
              ...(activeTeamIds.length > 0
                ? [{ ownerType: OwnerType.TEAM, teamId: { in: activeTeamIds } }]
                : []),
            ],
          },
        },
        include: {
          plan: { select: { id: true, name: true } },
          block: { select: { id: true, name: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);

    const limit = new Date();
    limit.setFullYear(limit.getFullYear() + 1);

    const [slotExceptions, attendances, todos] = await Promise.all([
      loadSlotExceptions(
        this.prisma,
        slots
          .filter((slot) => slot.ownerType === OwnerType.TEAM)
          .map((slot) => slot.id),
      ),
      this.prisma.attendance.findMany({
        where: { playerId },
        select: { occurrenceKey: true, status: true, note: true },
      }),
      // To-dos with a due date (own and from coaches).
      this.prisma.todo.findMany({
        where: { assigneeId: playerId, dueAt: { not: null } },
        select: {
          id: true,
          title: true,
          note: true,
          dueAt: true,
          allDay: true,
          status: true,
          createdById: true,
          createdBy: { select: { firstName: true, lastName: true } },
        },
        take: 500,
      }),
    ]);
    const expandedSlots = (slots as PracticeSlotWithTasks[]).map((slot) => ({
      id: slot.id,
      ownerType: slot.ownerType,
      playerId: slot.playerId,
      teamId: slot.teamId,
      team: slot.team,
      title: slot.title,
      recurrence: slot.recurrence,
      recurrenceEndDate: slot.recurrenceEndDate,
      occurrences: this.effectiveOccurrences(
        slot,
        expandRecurringOccurrences(slot, limit),
        slotExceptions.get(slot.id),
        limit,
      ),
      tasks: slot.tasks,
    }));

    const activities: Array<Record<string, unknown>> = [];

    // The player's answers for team trainings and team events.
    const attendanceByKey = new Map(
      attendances.map((entry) => [
        entry.occurrenceKey,
        { status: entry.status, note: entry.note },
      ]),
    );

    for (const slot of expandedSlots) {
      const isTeamSlot = slot.ownerType === OwnerType.TEAM;
      for (const occurrence of slot.occurrences) {
        const occurrenceKey = isTeamSlot
          ? slotOccurrenceKey(slot.id, occurrence.start)
          : undefined;
        const cancelled = occurrence.status === 'cancelled';
        activities.push({
          // The series time keeps the id stable when an occurrence moves.
          id: `slot-${slot.id}-${occurrence.originalStart.toISOString()}`,
          sourceId: slot.id,
          type: isTeamSlot ? 'team-practice' : 'practice-slot',
          title: slot.title,
          start: occurrence.start.toISOString(),
          end: occurrence.end.toISOString(),
          ownerType: slot.ownerType,
          teamName: slot.team?.shortName ?? null,
          ...(occurrenceKey
            ? {
                occurrenceKey,
                attendance: cancelled
                  ? null
                  : (attendanceByKey.get(occurrenceKey) ?? null),
              }
            : {}),
          ...occurrenceChangeFields(occurrence),
        });
      }

      const cancelledOccurrences = slot.occurrences.filter(
        (occurrence) => occurrence.status === 'cancelled',
      );
      for (const task of slot.tasks) {
        const start = new Date(task.scheduledDate);
        const end = new Date(start.getTime() + task.durationMinutes * 60_000);
        // Lessons inside a cancelled training are kept (restoring brings
        // them back) but do not take place.
        const inCancelled = cancelledOccurrences.some(
          (occurrence) => occurrence.start <= start && end <= occurrence.end,
        );
        activities.push({
          id: `task-${task.id}`,
          sourceId: task.id,
          type: 'coach-assignment',
          title: task.title,
          start: start.toISOString(),
          end: end.toISOString(),
          description: task.description,
          durationMinutes: task.durationMinutes,
          status: task.status,
          completedAt: task.completedAt,
          lesson: task.lesson,
          teamName: slot.team?.shortName ?? null,
          ...(inCancelled ? { occurrenceStatus: 'cancelled' } : {}),
        });
      }
    }

    for (const block of availabilityBlocks) {
      const occurrences = expandRecurringOccurrences(block, limit);
      for (const occurrence of occurrences) {
        const diffMs = occurrence.end.getTime() - occurrence.start.getTime();
        const isAllDay =
          occurrence.start.getUTCSeconds() === 0 &&
          occurrence.end.getUTCSeconds() === 0 &&
          diffMs === 23 * 60 * 60 * 1000 + 59 * 60 * 1000;
        activities.push({
          id: `availability-${block.id}-${occurrence.start.toISOString()}`,
          sourceId: block.id,
          type: 'availability-block',
          title: block.title,
          start: occurrence.start.toISOString(),
          end: occurrence.end.toISOString(),
          allDay: isAllDay,
          availabilityType: block.type,
          notes: block.notes,
        });
      }
    }

    for (const event of teamEvents) {
      activities.push({
        id: `team-event-${event.id}`,
        sourceId: event.id,
        type: 'team-event',
        title: event.title,
        start: event.startTime.toISOString(),
        end: event.endTime.toISOString(),
        description: event.description,
        location: event.location,
        teamName: event.team.shortName,
        occurrenceKey: eventOccurrenceKey(event.id),
        attendance: attendanceByKey.get(eventOccurrenceKey(event.id)) ?? null,
      });
    }

    for (const tournament of tournaments) {
      activities.push({
        id: `tournament-${tournament.id}`,
        sourceId: tournament.id,
        type: 'tournament',
        title: tournament.title,
        start: tournament.startTime.toISOString(),
        end: tournament.endTime.toISOString(),
        description: tournament.description,
        location: tournament.location,
        priority: tournament.priority,
      });
    }

    for (const assignment of assignments) {
      const start = new Date(assignment.dueDate as Date);
      const end = new Date(
        start.getTime() + assignment.lesson.durationMinutes * 60_000,
      );
      activities.push({
        id: `assignment-${assignment.id}`,
        sourceId: assignment.id,
        type: 'lesson-mission',
        title: assignment.lesson.name,
        start: start.toISOString(),
        end: end.toISOString(),
        status: assignment.status,
        priority: assignment.priority,
        lesson: assignment.lesson,
      });
    }

    for (const milestone of milestones) {
      activities.push({
        id: `milestone-${milestone.id}`,
        sourceId: milestone.id,
        type: 'milestone',
        title: milestone.title,
        start: milestone.dueDate.toISOString(),
        end: milestone.dueDate.toISOString(),
        allDay: true,
        description: milestone.description,
        status: milestone.status,
        planName: milestone.plan.name,
        blockName: milestone.block?.name ?? null,
      });
    }

    for (const todo of todos) {
      const start = todo.dueAt as Date;
      activities.push({
        id: `todo-${todo.id}`,
        sourceId: todo.id,
        type: 'todo',
        title: todo.title,
        start: start.toISOString(),
        end: new Date(start.getTime() + 30 * 60_000).toISOString(),
        allDay: todo.allDay,
        description: todo.note,
        status: todo.status,
        createdByName:
          todo.createdById !== playerId
            ? [todo.createdBy.firstName, todo.createdBy.lastName]
                .filter(Boolean)
                .join(' ')
            : null,
      });
    }

    activities.sort((a, b) => {
      const aStart = new Date(String(a.start)).getTime();
      const bStart = new Date(String(b.start)).getTime();
      return aStart - bStart;
    });

    const weekStart = startOfWeek(new Date());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const weekTasks = activities.filter(
      (activity) =>
        activity.type === 'coach-assignment' &&
        new Date(String(activity.start)) >= weekStart &&
        new Date(String(activity.start)) < weekEnd,
    );
    const completedWeekTasks = weekTasks.filter(
      (activity) => activity.status === 'COMPLETED',
    );

    return {
      slots: expandedSlots,
      activities,
      summary: {
        weeklyCompletion: {
          completed: completedWeekTasks.length,
          total: weekTasks.length,
        },
      },
    };
  }
}
