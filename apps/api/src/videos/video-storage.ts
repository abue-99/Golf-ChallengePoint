/**
 * Where video files live and the small pure helpers around them
 * (types, sizes, HTTP ranges). The files sit on a Docker volume of the API
 * (`VIDEO_DIR`, default ./data/videos) and are only served after an access check.
 */
import { randomBytes } from 'crypto';
import * as path from 'path';

export const VIDEO_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
};

export const VIDEO_CATEGORIES = [
  'DRIVER',
  'WOODS',
  'IRONS',
  'WEDGES',
  'CHIPPING',
  'BUNKER',
  'PUTTING',
  'ON_COURSE',
  'FITNESS',
  'OTHER',
] as const;

export const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
export const MAX_TITLE = 80;
export const MAX_NOTE = 1000;
export const MAX_COMMENT = 1000;

export function videoDir() {
  return process.env.VIDEO_DIR || path.join(process.cwd(), 'data', 'videos');
}

/** Upload limit in bytes (VIDEO_MAX_MB, default 500). */
export function maxVideoBytes() {
  const mb = Number(process.env.VIDEO_MAX_MB);
  return (Number.isFinite(mb) && mb > 0 ? mb : 500) * 1024 * 1024;
}

/** Normalised MIME type, or null if not a supported video. */
export function videoType(mime: unknown): string | null {
  if (typeof mime !== 'string') return null;
  const clean = mime.split(';')[0].trim().toLowerCase();
  return VIDEO_TYPES[clean] ? clean : null;
}

/** Random file key below the player's folder: "<playerId>/<hex>.<ext>". */
export function newStorageKey(playerId: string, mime: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(playerId)) {
    throw new Error('Invalid player id');
  }
  return `${playerId}/${randomBytes(16).toString('hex')}.${VIDEO_TYPES[mime]}`;
}

/** Absolute path of a key; refuses anything that leaves the video folder. */
export function fileOf(key: string, suffix = '') {
  if (!/^[A-Za-z0-9_-]{1,64}\/[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(key)) {
    throw new Error('Invalid storage key');
  }
  const root = path.resolve(videoDir());
  const full = path.resolve(root, key + suffix);
  if (!full.startsWith(root + path.sep)) throw new Error('Invalid storage key');
  return full;
}

/**
 * Parses a single HTTP byte range ("bytes=0-", "bytes=100-199", "bytes=-500").
 * Returns null without a header, "invalid" for an unsatisfiable one.
 */
export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null | 'invalid' {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (match[1] === '' && match[2] === '') || size === 0) {
    return 'invalid';
  }
  let start: number;
  let end: number;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (suffix === 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return 'invalid';
  return { start, end };
}

/** Trimmed text with a limit; empty → null. */
export function cleanText(
  value: unknown,
  max: number,
  field: string,
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new Error(`${field} must be text`);
  const text = value.replace(/\r\n/g, '\n').trim();
  if (!text) return null;
  if (text.length > max) {
    throw new Error(`${field} can have at most ${max} characters`);
  }
  return text;
}
