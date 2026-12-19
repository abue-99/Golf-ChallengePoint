import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { OwnerType } from '@challengepoint/db';
import { GAME_HOOKS, type GameHooks } from '../game/game-hooks';
import { PrismaService } from '../prisma/prisma.service';
import { slotOccurrenceKey } from '../calendar/attendance.service';
import { expandEffective, loadSlotExceptions } from '../calendar/occurrences';
import { dayKey, resolveTimeZone } from '../roster/roster.helpers';
import { summarize } from '../rounds/round-stats';
import { parseDay, RoundInputError } from '../rounds/round-stats';
import {
  assertCoachLinkedToPlayer,
  coachCanSeePlayer,
  coachTeamsWhere,
} from '../teams/team-access';
import { PROFILE_CRITERIA, STAGES, TESTS, testOf } from './rtk-catalog';
import {
  buildOverview,
  cleanRatings,
  RtkInputError,
  type ActivityItem,
} from './rtk-rules';

const PERSON = {
  select: { id: true, firstName: true, lastName: true, profileImage: true },
} as const;

const DAY_MS = 86_400_000;

function isCoach(role: string) {
  return role === 'COACH' || role === 'ADMIN';
}

function fullName(person: {
  firstName: string | null;
  lastName: string | null;
}) {
  return [person.firstName, person.lastName].filter(Boolean).join(' ');
}

function day(value: unknown, field: string, allowFuture = false): Date {
  try {
    return parseDay(
      value,
      allowFuture ? new Date(Date.now() + 400 * DAY_MS) : new Date(),
    );
  } catch (err) {
    if (err instanceof RoundInputError) {
      throw new BadRequestException(`${field}: ${err.message}`);
    }
    throw err;
  }
}

function text(value: unknown, field: string, max: number) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string')
    throw new BadRequestException(`${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new BadRequestException(
      `${field} can have at most ${max} characters`,
    );
  }
  return trimmed || null;
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/**
 * DGV framework (RTK): development stage with actual vs. target load,
 * performance tests and competence profiles.
 */
@Injectable()
export class RtkService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(GAME_HOOKS) private readonly game?: GameHooks,
  ) {}

  /** Player itself or a coach who works with the player. */
  private async assertCanRead(userId: string, role: string, playerId: string) {
    if (isCoach(role)) {
      if (role === 'ADMIN') return;
      if (!(await coachCanSeePlayer(this.prisma, userId, playerId))) {
        throw new ForbiddenException('You do not work with this player');
      }
      return;
    }
    if (userId !== playerId) {
      throw new ForbiddenException('You can only see your own data');
    }
  }

  catalog() {
    return { stages: STAGES, tests: TESTS, criteria: PROFILE_CRITERIA };
  }

  // ─── Development stage + actual vs. target ──────────────────────────────

  async setStage(
    coachId: string,
    role: string,
    playerId: string,
    stage: unknown,
  ) {
    if (!isCoach(role))
      throw new ForbiddenException('Only coaches set the stage');
    if (stage !== null && !STAGES.some((entry) => entry.key === stage)) {
      throw new BadRequestException('Stage must be S1–S7');
    }
    if (role !== 'ADMIN') {
      await assertCoachLinkedToPlayer(this.prisma, coachId, playerId);
    }
    await this.prisma.user.update({
      where: { id: playerId },
      data: { developmentStage: stage as string | null },
    });
    return { playerId, stage };
  }

  /**
   * Hours per week (golf / athletics / mental), training type shares and
   * training vs. competition days of the last `weeks` weeks (past only).
   */
  async overview(
    userId: string,
    role: string,
    playerId: string,
    options: { weeks?: number; timeZone?: string },
  ) {
    await this.assertCanRead(userId, role, playerId);
    const weeks = Math.min(26, Math.max(1, Math.round(options.weeks ?? 4)));
    const timeZone = resolveTimeZone(options.timeZone, 'Europe/Berlin');
    const to = new Date();
    const from = new Date(to.getTime() - weeks * 7 * DAY_MS);
    const lessonSelect = {
      select: { focusArea: true, trainingType: true, sections: true },
    } as const;

    const [player, link, sessions, assignments, memberships, tournaments] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: playerId },
          select: { ...PERSON.select, developmentStage: true, role: true },
        }),
        isCoach(role)
          ? this.prisma.coachPlayerLink.findFirst({
              where: { coachId: userId, playerId },
              select: { id: true },
            })
          : Promise.resolve(null),
        // Sessions in the player's own windows.
        this.prisma.calendarTask.findMany({
          where: {
            scheduledDate: { gte: from, lt: to },
            practiceSlot: { playerId },
          },
          select: {
            scheduledDate: true,
            durationMinutes: true,
            lesson: lessonSelect,
          },
        }),
        // Completed missions that were not a calendar session.
        this.prisma.lessonAssignment.findMany({
          where: {
            playerId,
            completedAt: { gte: from, lt: to },
            calendarTask: { is: null },
          },
          select: {
            completedAt: true,
            lesson: {
              select: { ...lessonSelect.select, durationMinutes: true },
            },
          },
        }),
        this.prisma.teamMember.findMany({
          where: { userId: playerId },
          select: { teamId: true },
        }),
        this.prisma.tournament.findMany({
          where: { playerId, endTime: { gte: from }, startTime: { lt: to } },
          select: { startTime: true, endTime: true },
        }),
      ]);
    if (!player) throw new NotFoundException('Player not found');

    const items: ActivityItem[] = [];
    for (const session of sessions) {
      items.push({
        day: dayKey(session.scheduledDate, timeZone),
        minutes: session.durationMinutes,
        focusArea: session.lesson?.focusArea ?? null,
        lesson: session.lesson,
      });
    }
    for (const assignment of assignments) {
      items.push({
        day: dayKey(assignment.completedAt as Date, timeZone),
        minutes: assignment.lesson.durationMinutes ?? 0,
        focusArea: assignment.lesson.focusArea,
        lesson: assignment.lesson,
      });
    }

    // Team trainings the player did not decline (golf, type unknown).
    const teamIds = memberships.map((membership) => membership.teamId);
    if (teamIds.length) {
      const [slots, declined] = await Promise.all([
        this.prisma.practiceSlot.findMany({
          where: {
            ownerType: OwnerType.TEAM,
            teamId: { in: teamIds },
            startTime: { lte: to },
          },
          select: {
            id: true,
            startTime: true,
            endTime: true,
            recurrence: true,
            recurrenceEndDate: true,
          },
        }),
        this.prisma.attendance.findMany({
          where: {
            playerId,
            status: 'NOT_GOING',
            occurrenceStart: { gte: from, lt: to },
          },
          select: { occurrenceKey: true },
        }),
      ]);
      const exceptions = await loadSlotExceptions(
        this.prisma,
        slots.map((slot) => slot.id),
      );
      const declinedKeys = new Set(
        declined.map((entry) => entry.occurrenceKey),
      );
      for (const slot of slots) {
        for (const occurrence of expandEffective(
          slot,
          exceptions.get(slot.id),
          from,
          to,
        )) {
          if (
            occurrence.status === 'cancelled' ||
            occurrence.start < from ||
            occurrence.start >= to ||
            declinedKeys.has(slotOccurrenceKey(slot.id, occurrence.start))
          ) {
            continue;
          }
          items.push({
            day: dayKey(occurrence.start, timeZone),
            minutes: Math.max(
              0,
              Math.round(
                (occurrence.end.getTime() - occurrence.start.getTime()) /
                  60_000,
              ),
            ),
            focusArea: null,
            lesson: null,
          });
        }
      }
    }

    const competitionDays: string[] = [];
    for (const tournament of tournaments) {
      const start = Math.max(tournament.startTime.getTime(), from.getTime());
      const end = Math.min(tournament.endTime.getTime(), to.getTime());
      for (let time = start; time <= end; time += DAY_MS) {
        competitionDays.push(dayKey(new Date(time), timeZone));
      }
    }

    return {
      player: {
        id: player.id,
        firstName: player.firstName,
        lastName: player.lastName,
        profileImage: player.profileImage,
      },
      canEditStage: role === 'ADMIN' || Boolean(link),
      ...buildOverview({
        stage: player.developmentStage,
        weeks,
        items,
        competitionDays,
      }),
    };
  }

  // ─── Tests ──────────────────────────────────────────────────────────────

  async listTests(userId: string, role: string, playerId: string) {
    await this.assertCanRead(userId, role, playerId);
    const [player, results] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: playerId }, ...PERSON }),
      this.prisma.testResult.findMany({
        where: { playerId },
        orderBy: [{ measuredOn: 'desc' }, { createdAt: 'desc' }],
        include: { enteredBy: PERSON },
        take: 500,
      }),
    ]);
    if (!player) throw new NotFoundException('Player not found');
    return {
      player,
      canEdit: true,
      results: results.map((result) => ({
        ...result,
        measuredOn: isoDay(result.measuredOn),
      })),
    };
  }

  private parseValue(testKey: unknown, value: unknown) {
    if (typeof testKey !== 'string' || !testOf(testKey)) {
      throw new BadRequestException('Unknown test');
    }
    const number =
      typeof value === 'string' ? Number(value.replace(',', '.')) : value;
    if (
      typeof number !== 'number' ||
      !Number.isFinite(number) ||
      number < 0 ||
      number > 100_000
    ) {
      throw new BadRequestException('Enter a valid result');
    }
    return { testKey, value: number };
  }

  /** Coaches of the player, or the player for itself, enter results. */
  private async assertCanWriteTest(
    userId: string,
    role: string,
    playerId: string,
  ) {
    await this.assertCanRead(userId, role, playerId);
  }

  async addTest(userId: string, role: string, body: Record<string, unknown>) {
    const playerId = isCoach(role) ? body.playerId : userId;
    if (typeof playerId !== 'string' || !playerId) {
      throw new BadRequestException('playerId is required');
    }
    await this.assertCanWriteTest(userId, role, playerId);
    const { testKey, value } = this.parseValue(body.testKey, body.value);
    const result = await this.prisma.testResult.create({
      data: {
        playerId,
        enteredById: userId,
        testKey,
        value,
        measuredOn: day(body.measuredOn, 'Date'),
        note: text(body.note, 'Note', 300),
      },
    });
    return { ...result, measuredOn: isoDay(result.measuredOn) };
  }

  /** One test for many players at once (team test day). */
  async addTestBatch(
    userId: string,
    role: string,
    body: Record<string, unknown>,
  ) {
    if (!isCoach(role))
      throw new ForbiddenException('Only coaches enter team tests');
    const measuredOn = day(body.measuredOn, 'Date');
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (!entries.length || entries.length > 60) {
      throw new BadRequestException('Enter results for 1–60 players');
    }
    const rows: { playerId: string; testKey: string; value: number }[] = [];
    for (const raw of entries as Record<string, unknown>[]) {
      if (!raw || typeof raw.playerId !== 'string') continue;
      if (raw.value === '' || raw.value === null || raw.value === undefined)
        continue;
      rows.push({
        playerId: raw.playerId,
        ...this.parseValue(raw.testKey ?? body.testKey, raw.value),
      });
    }
    const players = [...new Set(rows.map((row) => row.playerId))];
    for (const playerId of players) {
      await this.assertCanWriteTest(userId, role, playerId);
    }
    if (rows.length) {
      await this.prisma.testResult.createMany({
        data: rows.map((row) => ({ ...row, enteredById: userId, measuredOn })),
      });
    }
    return { added: rows.length };
  }

  async removeTest(userId: string, role: string, id: string) {
    const result = await this.prisma.testResult.findUnique({
      where: { id },
      select: { playerId: true, enteredById: true },
    });
    if (!result) throw new NotFoundException('Result not found');
    await this.assertCanRead(userId, role, result.playerId);
    if (
      role !== 'ADMIN' &&
      result.enteredById !== userId &&
      result.playerId !== userId
    ) {
      throw new ForbiddenException(
        'Only the person who entered it can delete it',
      );
    }
    await this.prisma.testResult.delete({ where: { id } });
    return { ok: true };
  }

  /** Team grid: players of a team with their latest result per test. */
  async teamTests(coachId: string, role: string, teamId: string) {
    if (!isCoach(role)) throw new ForbiddenException('Only coaches');
    const team = await this.prisma.team.findFirst({
      where:
        role === 'ADMIN'
          ? { id: teamId }
          : { id: teamId, ...coachTeamsWhere(coachId) },
      select: {
        id: true,
        shortName: true,
        members: {
          where: { user: { role: 'PLAYER' } },
          select: { user: PERSON },
        },
      },
    });
    if (!team) throw new NotFoundException('Team not found');
    const playerIds = team.members.map((member) => member.user.id);
    const results = await this.prisma.testResult.findMany({
      where: { playerId: { in: playerIds } },
      orderBy: [{ measuredOn: 'desc' }, { createdAt: 'desc' }],
      select: { playerId: true, testKey: true, value: true, measuredOn: true },
    });
    const latest: Record<
      string,
      Record<string, { value: number; measuredOn: string }>
    > = {};
    for (const result of results) {
      const forPlayer = (latest[result.playerId] ??= {});
      if (!forPlayer[result.testKey]) {
        forPlayer[result.testKey] = {
          value: result.value,
          measuredOn: isoDay(result.measuredOn),
        };
      }
    }
    return {
      team: { id: team.id, name: team.shortName },
      players: team.members
        .map((member) => member.user)
        .sort((a, b) => fullName(a).localeCompare(fullName(b))),
      latest,
    };
  }

  // ─── Competence profiles ────────────────────────────────────────────────

  async listProfiles(userId: string, role: string, playerId: string) {
    await this.assertCanRead(userId, role, playerId);
    const player = await this.prisma.user.findUnique({
      where: { id: playerId },
      ...PERSON,
    });
    if (!player) throw new NotFoundException('Player not found');
    const profiles = await this.prisma.competenceProfile.findMany({
      where: { playerId, ...(isCoach(role) ? {} : { status: 'SHARED' }) },
      orderBy: { periodTo: 'desc' },
      select: {
        id: true,
        title: true,
        periodFrom: true,
        periodTo: true,
        status: true,
        updatedAt: true,
        coach: PERSON,
      },
    });
    return {
      player,
      canCreate: isCoach(role),
      profiles: profiles.map((profile) => ({
        ...profile,
        periodFrom: isoDay(profile.periodFrom),
        periodTo: isoDay(profile.periodTo),
      })),
    };
  }

  async createProfile(
    coachId: string,
    role: string,
    body: Record<string, unknown>,
  ) {
    if (!isCoach(role))
      throw new ForbiddenException('Only coaches write profiles');
    const playerId = body.playerId;
    if (typeof playerId !== 'string' || !playerId) {
      throw new BadRequestException('playerId is required');
    }
    await this.assertCanRead(coachId, role, playerId);
    const periodFrom = day(body.periodFrom, 'From', true);
    const periodTo = day(body.periodTo, 'To', true);
    if (periodTo < periodFrom)
      throw new BadRequestException('The period ends before it starts');
    const title =
      text(body.title, 'Title', 80) ??
      `Kompetenzprofil ${periodTo.getUTCFullYear()}`;
    // Start from the last profile's ratings, so only changes need entering.
    const previous = await this.prisma.competenceProfile.findFirst({
      where: { playerId },
      orderBy: { periodTo: 'desc' },
      select: { ratings: true, focus: true },
    });
    const profile = await this.prisma.competenceProfile.create({
      data: {
        playerId,
        coachId,
        title,
        periodFrom,
        periodTo,
        ratings: (previous?.ratings as object) ?? {},
        focus: previous?.focus ?? null,
      },
      select: { id: true },
    });
    return profile;
  }

  /** One profile with key figures (this period vs. the period before). */
  async getProfile(userId: string, role: string, id: string) {
    const profile = await this.prisma.competenceProfile.findUnique({
      where: { id },
      include: {
        coach: PERSON,
        player: { select: { ...PERSON.select, developmentStage: true } },
      },
    });
    if (!profile) throw new NotFoundException('Profile not found');
    await this.assertCanRead(userId, role, profile.playerId);
    if (!isCoach(role) && profile.status !== 'SHARED') {
      throw new NotFoundException('Profile not found');
    }
    const length =
      profile.periodTo.getTime() - profile.periodFrom.getTime() + DAY_MS;
    const previousFrom = new Date(profile.periodFrom.getTime() - length);
    const [rounds, tests] = await Promise.all([
      this.prisma.golfRound.findMany({
        where: {
          playerId: profile.playerId,
          playedOn: { gte: previousFrom, lte: profile.periodTo },
        },
      }),
      this.prisma.testResult.findMany({
        where: {
          playerId: profile.playerId,
          measuredOn: { gte: previousFrom, lte: profile.periodTo },
        },
        orderBy: { measuredOn: 'desc' },
        select: { testKey: true, value: true, measuredOn: true },
      }),
    ]);
    const inPeriod = (date: Date) => date >= profile.periodFrom;
    const current = rounds.filter((round) => inPeriod(round.playedOn));
    const before = rounds.filter((round) => !inPeriod(round.playedOn));
    const testTable: Record<
      string,
      { current: number | null; previous: number | null }
    > = {};
    for (const test of tests) {
      const entry = (testTable[test.testKey] ??= {
        current: null,
        previous: null,
      });
      const slot = inPeriod(test.measuredOn) ? 'current' : 'previous';
      if (entry[slot] === null) entry[slot] = test.value;
    }
    return {
      ...profile,
      periodFrom: isoDay(profile.periodFrom),
      periodTo: isoDay(profile.periodTo),
      previousPeriod: {
        from: isoDay(previousFrom),
        to: isoDay(new Date(profile.periodFrom.getTime() - DAY_MS)),
      },
      canEdit:
        isCoach(role) && (role === 'ADMIN' || profile.coachId === userId),
      stats: {
        current: summarize(current),
        previous: summarize(before),
      },
      tests: testTable,
    };
  }

  async updateProfile(
    coachId: string,
    role: string,
    id: string,
    body: Record<string, unknown>,
  ) {
    const profile = await this.prisma.competenceProfile.findUnique({
      where: { id },
      select: {
        coachId: true,
        playerId: true,
        status: true,
        title: true,
        periodFrom: true,
        periodTo: true,
      },
    });
    if (!profile) throw new NotFoundException('Profile not found');
    if (role !== 'ADMIN' && profile.coachId !== coachId) {
      throw new ForbiddenException('Only the author can edit this profile');
    }
    const data: Record<string, unknown> = {};
    try {
      if (body.ratings !== undefined) {
        data.ratings = cleanRatings(
          body.ratings,
          PROFILE_CRITERIA.map((criterion) => criterion.key),
        );
      }
    } catch (err) {
      if (err instanceof RtkInputError)
        throw new BadRequestException(err.message);
      throw err;
    }
    if (body.title !== undefined) {
      data.title = text(body.title, 'Title', 80) ?? profile.title;
    }
    if (body.summary !== undefined)
      data.summary = text(body.summary, 'Summary', 3000);
    if (body.focus !== undefined) data.focus = text(body.focus, 'Focus', 1500);
    if (body.trainingGoalReached !== undefined) {
      data.trainingGoalReached =
        typeof body.trainingGoalReached === 'boolean'
          ? body.trainingGoalReached
          : null;
    }
    if (body.periodFrom !== undefined)
      data.periodFrom = day(body.periodFrom, 'From', true);
    if (body.periodTo !== undefined)
      data.periodTo = day(body.periodTo, 'To', true);
    const from = (data.periodFrom as Date | undefined) ?? profile.periodFrom;
    const to = (data.periodTo as Date | undefined) ?? profile.periodTo;
    if (to < from)
      throw new BadRequestException('The period ends before it starts');
    if (body.status !== undefined) {
      if (body.status !== 'DRAFT' && body.status !== 'SHARED') {
        throw new BadRequestException('Status must be DRAFT or SHARED');
      }
      data.status = body.status;
    }
    await this.prisma.competenceProfile.update({ where: { id }, data });
    if (data.status === 'SHARED' && profile.status !== 'SHARED') {
      this.game?.notify([profile.playerId], 'reviews', {
        title: 'New competence profile',
        body: (data.title as string) ?? profile.title,
        url: `/profiles/${id}`,
        tag: `profile-${id}`,
      });
    }
    return { ok: true };
  }

  async removeProfile(coachId: string, role: string, id: string) {
    const profile = await this.prisma.competenceProfile.findUnique({
      where: { id },
      select: { coachId: true },
    });
    if (!profile) throw new NotFoundException('Profile not found');
    if (role !== 'ADMIN' && profile.coachId !== coachId) {
      throw new ForbiddenException('Only the author can delete this profile');
    }
    await this.prisma.competenceProfile.delete({ where: { id } });
    return { ok: true };
  }
}
