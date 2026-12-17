import * as path from 'path';
import {
  cleanText,
  fileOf,
  maxVideoBytes,
  newStorageKey,
  parseRange,
  videoType,
} from './video-storage';

describe('video storage helpers', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('accepts common phone video types only', () => {
    expect(videoType('video/quicktime')).toBe('video/quicktime');
    expect(videoType('VIDEO/MP4; codecs=avc1')).toBe('video/mp4');
    expect(videoType('image/jpeg')).toBeNull();
    expect(videoType(undefined)).toBeNull();
  });

  it('keeps files inside the video folder', () => {
    process.env.VIDEO_DIR = '/data/videos';
    const key = newStorageKey('cmplayer123', 'video/quicktime');
    expect(key).toMatch(/^cmplayer123\/[a-f0-9]{32}\.mov$/);
    expect(fileOf(key)).toBe(path.resolve('/data/videos', key));
    expect(fileOf(key, '.jpg').endsWith('.mov.jpg')).toBe(true);
    expect(() => fileOf('../etc/passwd')).toThrow();
    expect(() => fileOf('a/../../x.mp4')).toThrow();
    expect(() => newStorageKey('../x', 'video/mp4')).toThrow();
  });

  it('reads the size limit from the environment', () => {
    delete process.env.VIDEO_MAX_MB;
    expect(maxVideoBytes()).toBe(500 * 1024 * 1024);
    process.env.VIDEO_MAX_MB = '200';
    expect(maxVideoBytes()).toBe(200 * 1024 * 1024);
  });

  it.each([
    [undefined, 1000, null],
    ['bytes=0-', 1000, { start: 0, end: 999 }],
    ['bytes=0-1', 1000, { start: 0, end: 1 }],
    ['bytes=100-5000', 1000, { start: 100, end: 999 }],
    ['bytes=-200', 1000, { start: 800, end: 999 }],
    ['bytes=1000-', 1000, 'invalid'],
    ['bytes=5-2', 1000, 'invalid'],
    ['bytes=-', 1000, 'invalid'],
    ['items=0-1', 1000, 'invalid'],
  ])('parses range %s', (header, size, expected) => {
    expect(parseRange(header, size)).toEqual(expected);
  });

  it('trims texts and enforces limits', () => {
    expect(cleanText('  Driver  ', 10, 'Title')).toBe('Driver');
    expect(cleanText('   ', 10, 'Title')).toBeNull();
    expect(() => cleanText('x'.repeat(11), 10, 'Title')).toThrow('at most 10');
    expect(() => cleanText(5, 10, 'Title')).toThrow('text');
  });
});
