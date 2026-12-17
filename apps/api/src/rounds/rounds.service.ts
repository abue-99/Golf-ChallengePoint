import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { GAME_HOOKS, type GameHooks } from '../game/game-hooks';
import { PrismaService } from '../prisma/prisma.service';
import {
  assertCoachLinkedToPlayer,
  coachCanSeePlayer,
} from '../teams/team-access';
import {
  parseRound,
  RoundInputError,
  summarize,
  type RoundValues,
} from './round-stats';

const PERSON = {
  select: { id: true, firstName: true, lastName: true, profileImage: true },
} as const;

function isCoach(role: string) {
  return role === 'COACH' || role === 'ADMIN';
}

function fullName(person: {
  firstName: string | null;
  lastName: string | null;
}) {
  return [person.firstName, person.lastName].filter(Boolean).join(' ');
}

/** Round statistics of a player: the player and linked coaches write, coaches of the player read. */
@Injectable()
export class RoundsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(GAME_HOOKS) private readonly game?: GameHooks,
  ) {}

  /** The player whose rounds are meant, after the read check. */
  private async readablePlayer(
    userId: string,
    role: string,
    playerId?: string,
  ) {
    if (!isCoach(role)) {
      if (role !== 'PLAYER')
        throw new ForbiddenException('Rounds are for players');
      if (playerId && playerId !== userId) {
        throw new ForbiddenException('You can only see your own rounds');
      }
      return userId;
    }
    if (!playerId) throw new BadRequestException('playerId is required');
    if (!(await coachCanSeePlayer(this.prisma, userId, playerId))) {
      throw new ForbiddenException('You do not work with this player');
    }
    return playerId;
  }

  private async assertCanWrite(userId: string, role: string, playerId: string) {
    if (isCoach(role)) {
      await assertCoachLinkedToPlayer(this.prisma, userId, playerId);
      return;
    }
    if (role !== 'PLAYER' || userId !== playerId) {
      throw new ForbiddenException('You can only enter your own rounds');
    }
  }

  private parse(input: unknown): RoundValues {
    try {
      return parseRound(input);
    } catch (err) {
      if (err instanceof RoundInputError)
        throw new BadRequestException(err.message);
      throw err;
    }
  }

  private async checkTournament(
    playerId: string,
    values: RoundValues,
    roundId?: string,
  ) {
    if (!values.tournamentId) return;
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: values.tournamentId },
      select: { playerId: true, rounds: { select: { id: true } } },
    });
    if (!tournament || tournament.playerId !== playerId) {
      throw new NotFoundException('Tournament not found');
    }
    // A tournament may have several rounds (multi-day events) – max 6.
    const others = tournament.rounds.filter((round) => round.id !== roundId);
    if (others.length >= 6) {
      throw new BadRequestException('This tournament already has 6 rounds');
    }
  }

  /** GET /rounds?playerId= – rounds (newest first), averages and tournaments without a result. */
  async list(userId: string, role: string, playerId?: string) {
    const target = await this.readablePlayer(userId, role, playerId);
    const [player, rounds, tournaments, link] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: target }, ...PERSON }),
      this.prisma.golfRound.findMany({
        where: { playerId: target },
        orderBy: [{ playedOn: 'desc' }, { createdAt: 'desc' }],
        include: {
          tournament: { select: { id: true, title: true, location: true } },
          enteredBy: PERSON,
        },
        take: 300,
      }),
      this.prisma.tournament.findMany({
        where: {
          playerId: target,
          startTime: {
            lte: new Date(),
            gte: new Date(Date.now() - 120 * 86_400_000),
          },
          rounds: { none: {} },
        },
        orderBy: { startTime: 'desc' },
        select: {
          id: true,
          title: true,
          location: true,
          startTime: true,
          endTime: true,
        },
        take: 10,
      }),
      isCoach(role)
        ? this.prisma.coachPlayerLink.findFirst({
            where: { coachId: userId, playerId: target },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!player) throw new NotFoundException('Player not found');
    return {
      player,
      viewerRole: isCoach(role) ? 'COACH' : 'PLAYER',
      canEdit: isCoach(role) ? Boolean(link) : true,
      rounds: rounds.map((round) => ({
        ...round,
        playedOn: round.playedOn.toISOString().slice(0, 10),
      })),
      summary: {
        last5: summarize(rounds.slice(0, 5)),
        last20: summarize(rounds.slice(0, 20)),
        all: summarize(rounds),
      },
      openTournaments: tournaments,
    };
  }

  async create(userId: string, role: string, body: unknown) {
    const playerId =
      isCoach(role) && body && typeof body === 'object'
        ? (body as { playerId?: unknown }).playerId
        : userId;
    if (typeof playerId !== 'string' || !playerId) {
      throw new BadRequestException('playerId is required');
    }
    await this.assertCanWrite(userId, role, playerId);
    const values = this.parse(body);
    await this.checkTournament(playerId, values);
    const round = await this.prisma.golfRound.create({
      data: { ...values, playerId, enteredById: userId },
    });
    this.afterChange(userId, role, playerId, values, true);
    return { ...round, playedOn: round.playedOn.toISOString().slice(0, 10) };
  }

  /** PUT /rounds/:id – full replacement of the values. */
  async update(userId: string, role: string, id: string, body: unknown) {
    const existing = await this.prisma.golfRound.findUnique({
      where: { id },
      select: { playerId: true },
    });
    if (!existing) throw new NotFoundException('Round not found');
    await this.assertCanWrite(userId, role, existing.playerId);
    const values = this.parse(body);
    await this.checkTournament(existing.playerId, values, id);
    const round = await this.prisma.golfRound.update({
      where: { id },
      data: values,
    });
    this.afterChange(userId, role, existing.playerId, values, false);
    return { ...round, playedOn: round.playedOn.toISOString().slice(0, 10) };
  }

  async remove(userId: string, role: string, id: string) {
    const existing = await this.prisma.golfRound.findUnique({
      where: { id },
      select: { playerId: true },
    });
    if (!existing) throw new NotFoundException('Round not found');
    await this.assertCanWrite(userId, role, existing.playerId);
    await this.prisma.golfRound.delete({ where: { id } });
    // The XP of the round stays in the ledger (like other events).
    return { ok: true };
  }

  /** XP for the player; coaches of the player get a push for new rounds. */
  private afterChange(
    userId: string,
    role: string,
    playerId: string,
    values: RoundValues,
    created: boolean,
  ) {
    this.game?.syncQuietly(playerId);
    if (!created || isCoach(role) || !this.game) return;
    void (async () => {
      const [player, links] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: playerId },
          select: { firstName: true, lastName: true },
        }),
        this.prisma.coachPlayerLink.findMany({
          where: { playerId },
          select: { coachId: true },
        }),
      ]);
      if (!player || !links.length) return;
      const toPar =
        values.par !== null
          ? ` (${values.score - values.par > 0 ? '+' : ''}${values.score - values.par})`
          : '';
      this.game?.notify(
        links.map((link) => link.coachId),
        'activity',
        {
          title: `${fullName(player) || 'A player'} entered a round`,
          body: `${values.score}${toPar} · ${values.holes} holes${values.course ? ` · ${values.course}` : ''}`,
          url: `/rounds?player=${playerId}`,
          tag: `round-${playerId}`,
        },
      );
    })().catch(() => undefined);
  }
}
