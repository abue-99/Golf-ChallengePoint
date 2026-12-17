import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createReadStream } from 'fs';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { parseRange } from './video-storage';
import { VideosService } from './videos.service';

/** The video folder of a player (upload, stream, comments). */
@Controller('videos')
@UseGuards(JwtAuthGuard)
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  /** GET /videos?playerId= */
  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('playerId') playerId?: string,
  ) {
    return this.videos.list(user.id, user.role as string, playerId);
  }

  /** POST /videos – start an upload (metadata). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.videos.create(user.id, user.role as string, body ?? {});
  }

  /** PUT /videos/:id/file – raw video bytes. */
  @Put(':id/file')
  file(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.videos.receiveFile(user.id, user.role as string, id, req);
  }

  /** PUT /videos/:id/thumbnail – raw JPEG. */
  @Put(':id/thumbnail')
  thumbnail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    return this.videos.receiveThumbnail(user.id, user.role as string, id, req);
  }

  /** GET /videos/:id/stream – the video with HTTP range support. */
  @Get(':id/stream')
  async stream(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { file, size, mimeType } = await this.videos.fileFor(
      user.id,
      user.role as string,
      id,
      'video',
    );
    send(req, res, file, size, mimeType);
  }

  /** GET /videos/:id/thumbnail */
  @Get(':id/thumbnail')
  async thumb(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { file, size, mimeType } = await this.videos.fileFor(
      user.id,
      user.role as string,
      id,
      'thumbnail',
    );
    send(req, res, file, size, mimeType);
  }

  /** GET /videos/:id – details and comments. */
  @Get(':id')
  detail(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.videos.detail(user.id, user.role as string, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.videos.update(user.id, user.role as string, id, body ?? {});
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.videos.remove(user.id, user.role as string, id);
  }

  /** POST /videos/:id/comments – { body, atSeconds? } */
  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.videos.comment(user.id, user.role as string, id, body ?? {});
  }

  @Delete('comments/:commentId')
  removeComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('commentId') commentId: string,
  ) {
    return this.videos.removeComment(user.id, commentId);
  }
}

/** Sends a file, honouring a single byte range (needed for seeking on iOS). */
function send(
  req: Request,
  res: Response,
  file: string,
  size: number,
  mimeType: string,
) {
  const range = parseRange(req.headers.range, size);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (range === 'invalid') {
    res.status(416).setHeader('Content-Range', `bytes */${size}`);
    res.end();
    return;
  }
  const start = range ? range.start : 0;
  const end = range ? range.end : size - 1;
  res.status(range ? 206 : 200);
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.setHeader('Content-Length', String(end - start + 1));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(file, { start, end });
  stream.on('error', () => res.destroy());
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}
