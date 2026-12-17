import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  PayloadTooLargeException,
} from '@nestjs/common';
import { createWriteStream, promises as fs } from 'fs';
import * as path from 'path';
import type { Readable } from 'stream';
import { GAME_HOOKS, type GameHooks } from '../game/game-hooks';
import { PrismaService } from '../prisma/prisma.service';
import { coachCanSeePlayer } from '../teams/team-access';
import {
  cleanText,
  fileOf,
  MAX_COMMENT,
  MAX_NOTE,
  MAX_THUMBNAIL_BYTES,
  MAX_TITLE,
  maxVideoBytes,
  newStorageKey,
  VIDEO_CATEGORIES,
  videoType,
} from './video-storage';

const PERSON = {
  select: {
    id: true,
    firstName: true,
    lastName: true,
    profileImage: true,
    role: true,
  },
} as const;

/** Unfinished uploads older than this are removed. */
const STALE_UPLOAD_MS = 6 * 3_600_000;

function isCoach(role: string) {
  return role === 'COACH' || role === 'ADMIN';
}

function fullName(
  person: { firstName: string | null; lastName: string | null } | null,
) {
  return person
    ? [person.firstName, person.lastName].filter(Boolean).join(' ')
    : '';
}

function bad(err: unknown): never {
  throw new BadRequestException(
    err instanceof Error ? err.message : 'Invalid input',
  );
}

function category(value: unknown) {
  if (value === undefined || value === null || value === '') return 'OTHER';
  if (
    typeof value !== 'string' ||
    !(VIDEO_CATEGORIES as readonly string[]).includes(value)
  ) {
    throw new BadRequestException('Unknown category');
  }
  return value;
}

type VideoRow = {
  id: string;
  playerId: string;
  uploadedById: string;
  storageKey: string;
  ready: boolean;
  hasThumbnail: boolean;
  mimeType: string;
  sizeBytes: number;
};

/**
 * The video folder of a player. The player and every coach who works with the
 * player (linked or via a team) can see, upload and comment; the uploader and
 * the player can edit or delete a video.
 */
@Injectable()
export class VideosService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(GAME_HOOKS) private readonly game?: GameHooks,
  ) {}

  private async canAccessPlayer(
    userId: string,
    role: string,
    playerId: string,
  ) {
    if (role === 'PLAYER') return userId === playerId;
    if (isCoach(role)) return coachCanSeePlayer(this.prisma, userId, playerId);
    return false;
  }

  private async folderOwner(userId: string, role: string, playerId?: unknown) {
    const target = role === 'PLAYER' ? userId : playerId;
    if (typeof target !== 'string' || !target) {
      throw new BadRequestException('playerId is required');
    }
    if (role === 'PLAYER' && playerId && playerId !== userId) {
      throw new ForbiddenException('You can only use your own video folder');
    }
    if (!(await this.canAccessPlayer(userId, role, target))) {
      throw new ForbiddenException('You do not work with this player');
    }
    return target;
  }

  /** The video after the access check. */
  async video(userId: string, role: string, id: string): Promise<VideoRow> {
    const video = await this.prisma.playerVideo.findUnique({
      where: { id },
      select: {
        id: true,
        playerId: true,
        uploadedById: true,
        storageKey: true,
        ready: true,
        hasThumbnail: true,
        mimeType: true,
        sizeBytes: true,
      },
    });
    if (!video || !(await this.canAccessPlayer(userId, role, video.playerId))) {
      throw new NotFoundException('Video not found');
    }
    return video;
  }

  private assertOwnerOrUploader(userId: string, video: VideoRow) {
    if (video.uploadedById !== userId && video.playerId !== userId) {
      throw new ForbiddenException(
        'Only the player or the uploader can change this video',
      );
    }
  }

  /** GET /videos?playerId= */
  async list(userId: string, role: string, playerId?: string) {
    const target = await this.folderOwner(userId, role, playerId);
    await this.removeStaleUploads(target);
    const [player, videos] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: target }, ...PERSON }),
      this.prisma.playerVideo.findMany({
        where: { playerId: target, ready: true },
        orderBy: { createdAt: 'desc' },
        include: {
          uploadedBy: PERSON,
          _count: { select: { comments: true } },
          comments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true, author: PERSON },
          },
        },
        take: 500,
      }),
    ]);
    if (!player) throw new NotFoundException('Player not found');
    const usedBytes = videos.reduce((sum, video) => sum + video.sizeBytes, 0);
    return {
      player,
      viewerRole: isCoach(role) ? 'COACH' : 'PLAYER',
      maxBytes: maxVideoBytes(),
      usedBytes,
      categories: VIDEO_CATEGORIES,
      videos: videos.map(({ comments, _count, ...video }) => ({
        ...video,
        storageKey: undefined,
        commentCount: _count.comments,
        lastComment: comments[0] ?? null,
        canEdit: video.uploadedById === userId || video.playerId === userId,
      })),
    };
  }

  /** GET /videos/:id – details with comments. */
  async detail(userId: string, role: string, id: string) {
    await this.video(userId, role, id);
    const video = await this.prisma.playerVideo.findUnique({
      where: { id },
      include: {
        player: PERSON,
        uploadedBy: PERSON,
        comments: {
          orderBy: [{ atSeconds: 'asc' }, { createdAt: 'asc' }],
          include: { author: PERSON },
        },
      },
    });
    if (!video || !video.ready) throw new NotFoundException('Video not found');
    const { storageKey: _key, ...rest } = video;
    void _key;
    return {
      ...rest,
      viewerRole: isCoach(role) ? 'COACH' : 'PLAYER',
      canEdit: video.uploadedById === userId || video.playerId === userId,
      comments: video.comments.map((comment) => ({
        ...comment,
        mine: comment.authorId === userId,
      })),
    };
  }

  /**
   * POST /videos – step 1 of an upload: { playerId? (coach), title, category,
   * note, mimeType, sizeBytes, durationSec }. Returns the id; the file follows
   * with PUT /videos/:id/file.
   */
  async create(userId: string, role: string, body: Record<string, unknown>) {
    const playerId = await this.folderOwner(userId, role, body.playerId);
    const mimeType = videoType(body.mimeType);
    if (!mimeType) {
      throw new BadRequestException(
        'Only MP4, MOV, M4V, WebM or 3GP videos can be uploaded',
      );
    }
    const size = Number(body.sizeBytes);
    if (!Number.isInteger(size) || size <= 0) {
      throw new BadRequestException('sizeBytes is required');
    }
    if (size > maxVideoBytes()) {
      throw new PayloadTooLargeException(
        `The video is larger than ${Math.round(maxVideoBytes() / 1024 / 1024)} MB`,
      );
    }
    let title: string | null;
    let note: string | null;
    try {
      title = cleanText(body.title, MAX_TITLE, 'Title');
      note = cleanText(body.note, MAX_NOTE, 'Note');
    } catch (err) {
      bad(err);
    }
    const duration = Number(body.durationSec);
    const video = await this.prisma.playerVideo.create({
      data: {
        playerId,
        uploadedById: userId,
        title: title ?? 'Video',
        note,
        category: category(body.category),
        storageKey: newStorageKey(playerId, mimeType),
        mimeType,
        sizeBytes: size,
        durationSec:
          Number.isFinite(duration) && duration > 0 ? duration : null,
      },
      select: { id: true },
    });
    return { id: video.id, maxBytes: maxVideoBytes() };
  }

  /** PUT /videos/:id/file – step 2: the raw video bytes (streamed to disk). */
  async receiveFile(
    userId: string,
    role: string,
    id: string,
    stream: Readable,
  ) {
    const video = await this.video(userId, role, id);
    if (video.uploadedById !== userId) {
      throw new ForbiddenException('Only the uploader can send the file');
    }
    if (video.ready)
      throw new BadRequestException('The video is already uploaded');
    const target = fileOf(video.storageKey);
    const temp = `${target}.part`;
    await fs.mkdir(path.dirname(target), { recursive: true });
    const limit = Math.min(maxVideoBytes(), video.sizeBytes + 1024 * 1024);
    const written = await writeLimited(stream, temp, limit).catch(
      async (err) => {
        await fs.rm(temp, { force: true });
        throw err;
      },
    );
    if (written === 0) {
      await fs.rm(temp, { force: true });
      throw new BadRequestException('The upload was empty');
    }
    await fs.rename(temp, target);
    await this.prisma.playerVideo.update({
      where: { id },
      data: { ready: true, sizeBytes: written, createdAt: new Date() },
    });
    this.afterUpload(userId, role, video.playerId, id);
    return { id, sizeBytes: written };
  }

  /** PUT /videos/:id/thumbnail – a JPEG still made by the browser. */
  async receiveThumbnail(
    userId: string,
    role: string,
    id: string,
    stream: Readable,
  ) {
    const video = await this.video(userId, role, id);
    this.assertOwnerOrUploader(userId, video);
    const target = fileOf(video.storageKey, '.jpg');
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.part`;
    await writeLimited(stream, temp, MAX_THUMBNAIL_BYTES).catch(async (err) => {
      await fs.rm(temp, { force: true });
      throw err;
    });
    await fs.rename(temp, target);
    await this.prisma.playerVideo.update({
      where: { id },
      data: { hasThumbnail: true },
    });
    return { ok: true };
  }

  /** File path and type for streaming (after the access check). */
  async fileFor(
    userId: string,
    role: string,
    id: string,
    kind: 'video' | 'thumbnail',
  ) {
    const video = await this.video(userId, role, id);
    if (kind === 'video' && !video.ready)
      throw new NotFoundException('Video not found');
    if (kind === 'thumbnail' && !video.hasThumbnail) {
      throw new NotFoundException('No thumbnail');
    }
    const file = fileOf(video.storageKey, kind === 'thumbnail' ? '.jpg' : '');
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) throw new NotFoundException('File missing');
    return {
      file,
      size: stat.size,
      mimeType: kind === 'thumbnail' ? 'image/jpeg' : video.mimeType,
    };
  }

  /** PATCH /videos/:id – title, category, note. */
  async update(
    userId: string,
    role: string,
    id: string,
    body: Record<string, unknown>,
  ) {
    const video = await this.video(userId, role, id);
    this.assertOwnerOrUploader(userId, video);
    const data: { title?: string; note?: string | null; category?: string } =
      {};
    try {
      if (body.title !== undefined) {
        data.title = cleanText(body.title, MAX_TITLE, 'Title') ?? 'Video';
      }
      if (body.note !== undefined)
        data.note = cleanText(body.note, MAX_NOTE, 'Note');
    } catch (err) {
      bad(err);
    }
    if (body.category !== undefined) data.category = category(body.category);
    return this.prisma.playerVideo.update({
      where: { id },
      data,
      select: { id: true, title: true, note: true, category: true },
    });
  }

  /** DELETE /videos/:id – row and files. */
  async remove(userId: string, role: string, id: string) {
    const video = await this.video(userId, role, id);
    this.assertOwnerOrUploader(userId, video);
    await this.prisma.playerVideo.delete({ where: { id } });
    await removeFiles(video.storageKey);
    return { ok: true };
  }

  /** POST /videos/:id/comments – { body, atSeconds? }. */
  async comment(
    userId: string,
    role: string,
    id: string,
    body: Record<string, unknown>,
  ) {
    const video = await this.video(userId, role, id);
    if (!video.ready) throw new NotFoundException('Video not found');
    let text: string | null;
    try {
      text = cleanText(body.body, MAX_COMMENT, 'Comment');
    } catch (err) {
      bad(err);
    }
    if (!text) throw new BadRequestException('The comment is empty');
    let atSeconds: number | null = null;
    if (body.atSeconds !== undefined && body.atSeconds !== null) {
      const value = Number(body.atSeconds);
      if (!Number.isFinite(value) || value < 0 || value > 6 * 3600) {
        throw new BadRequestException('Invalid time');
      }
      atSeconds = Math.round(value * 100) / 100;
    }
    const comment = await this.prisma.videoComment.create({
      data: { videoId: id, authorId: userId, body: text, atSeconds },
      include: { author: PERSON },
    });
    this.notifyComment(userId, role, video.playerId, id, text);
    return { ...comment, mine: true };
  }

  /** DELETE /videos/comments/:commentId – own comments only. */
  async removeComment(userId: string, commentId: string) {
    const comment = await this.prisma.videoComment.findUnique({
      where: { id: commentId },
      select: { authorId: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    await this.prisma.videoComment.delete({ where: { id: commentId } });
    return { ok: true };
  }

  private async removeStaleUploads(playerId: string) {
    const stale = await this.prisma.playerVideo.findMany({
      where: {
        playerId,
        ready: false,
        createdAt: { lt: new Date(Date.now() - STALE_UPLOAD_MS) },
      },
      select: { id: true, storageKey: true },
    });
    for (const video of stale) {
      await this.prisma.playerVideo
        .delete({ where: { id: video.id } })
        .catch(() => undefined);
      await removeFiles(video.storageKey);
    }
  }

  /** XP for the player; a push to the other side. */
  private afterUpload(
    userId: string,
    role: string,
    playerId: string,
    videoId: string,
  ) {
    this.game?.syncQuietly(playerId);
    if (!this.game) return;
    void (async () => {
      const [uploader, video] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { firstName: true, lastName: true },
        }),
        this.prisma.playerVideo.findUnique({
          where: { id: videoId },
          select: { title: true },
        }),
      ]);
      const recipients = isCoach(role)
        ? [playerId]
        : await this.coachIdsOf(playerId);
      if (!recipients.length) return;
      this.game?.notify(recipients, isCoach(role) ? 'reviews' : 'activity', {
        title: `🎬 ${fullName(uploader) || 'New video'}`,
        body: `New video: ${video?.title ?? 'Video'}`,
        url: `/videos?${isCoach(role) ? '' : `player=${playerId}&`}open=${videoId}`,
        tag: `video-${videoId}`,
      });
    })().catch(() => undefined);
  }

  private notifyComment(
    userId: string,
    role: string,
    playerId: string,
    videoId: string,
    text: string,
  ) {
    if (!this.game) return;
    void (async () => {
      const [author, video] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { firstName: true, lastName: true },
        }),
        this.prisma.playerVideo.findUnique({
          where: { id: videoId },
          select: { title: true, uploadedById: true },
        }),
      ]);
      if (!video) return;
      let recipients: string[];
      if (isCoach(role)) {
        recipients = [playerId];
        if (video.uploadedById !== playerId && video.uploadedById !== userId) {
          recipients.push(video.uploadedById);
        }
      } else {
        recipients = await this.coachIdsOf(playerId);
      }
      recipients = recipients.filter((id) => id !== userId);
      if (!recipients.length) return;
      this.game?.notify(recipients, isCoach(role) ? 'reviews' : 'activity', {
        title: `💬 ${fullName(author) || 'Comment'} · ${video.title}`,
        body: text.slice(0, 160),
        url: `/videos?${isCoach(role) ? '' : `player=${playerId}&`}open=${videoId}`,
        tag: `video-${videoId}`,
      });
    })().catch(() => undefined);
  }

  /** Coaches linked to the player (team staff only see the feed). */
  private async coachIdsOf(playerId: string) {
    const links = await this.prisma.coachPlayerLink.findMany({
      where: { playerId },
      select: { coachId: true },
    });
    return links.map((link) => link.coachId);
  }
}

/** Writes a stream to a file and stops above `limit` bytes. */
export function writeLimited(stream: Readable, file: string, limit: number) {
  return new Promise<number>((resolve, reject) => {
    let written = 0;
    let failed = false;
    const out = createWriteStream(file);
    const fail = (err: Error) => {
      if (failed) return;
      failed = true;
      stream.unpipe(out);
      stream.resume();
      out.destroy();
      reject(err);
    };
    stream.on('data', (chunk: Buffer) => {
      written += chunk.length;
      if (written > limit) {
        fail(new PayloadTooLargeException('The file is too large'));
      }
    });
    stream.on('aborted', () =>
      fail(new BadRequestException('The upload was cancelled')),
    );
    stream.on('error', (err) => fail(err));
    out.on('error', (err) => fail(err));
    out.on('finish', () => {
      if (!failed) resolve(written);
    });
    stream.pipe(out);
  });
}

async function removeFiles(key: string) {
  for (const suffix of ['', '.jpg', '.part', '.jpg.part']) {
    try {
      await fs.rm(fileOf(key, suffix), { force: true });
    } catch {
      // invalid key or already gone
    }
  }
}
