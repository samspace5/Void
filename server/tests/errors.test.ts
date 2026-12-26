import { describe, expect, it } from 'vitest';
import { mapExtractorError, toUserMessage, AppError } from '../src/errors.js';
import { formatBytes, formatDuration, sanitizeFilename } from '../src/filename.js';
import { mapYtDlpInfo } from '../src/ytdlp.js';
import { parseMode } from '../src/download.js';

describe('mapExtractorError', () => {
  it('returns friendly messages for private, missing, and unsupported videos', () => {
    expect(mapExtractorError('ERROR: Private video').code).toBe('private_or_restricted');
    expect(mapExtractorError('ERROR: Video unavailable').status).toBe(404);
    expect(mapExtractorError('ERROR: Unsupported URL: https://example.com').code).toBe('unsupported');
    expect(mapExtractorError('This live event has not started').code).toBe('live_unsupported');
  });
});

describe('toUserMessage', () => {
  it('hides unexpected internals', () => {
    expect(toUserMessage(new Error('stack trace boom'))).toEqual({
      status: 500,
      code: 'internal_error',
      message: 'Something went wrong while processing this video.',
    });
    expect(toUserMessage(new AppError('Nope', 422, 'unsupported')).message).toBe('Nope');
  });
});

describe('filename helpers', () => {
  it('sanitizes titles and formats duration and size', () => {
    expect(sanitizeFilename('Hello / World?.mp4')).toBe('Hello World .mp4');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2_000_000)).toBe('1.9 MB');
  });
});

describe('mapYtDlpInfo', () => {
  it('maps extractor JSON into the public metadata shape', () => {
    const metadata = mapYtDlpInfo(
      {
        id: 'abc',
        title: 'Sample clip',
        thumbnail: 'https://cdn.example.com/thumb.jpg',
        duration: 12,
        extractor_key: 'Youtube',
        uploader: 'Blender',
        webpage_url: 'https://example.com/watch?v=abc',
        width: 1280,
        height: 720,
        filesize_approx: 2_000_000,
        ext: 'mp4',
      },
      'https://example.com/watch?v=abc',
    );

    expect(metadata).toMatchObject({
      id: 'abc',
      title: 'Sample clip',
      source: 'YouTube',
      durationLabel: '0:12',
      filesizeLabel: '1.9 MB',
    });
  });

  it('rejects live videos and overlong durations', () => {
    expect(() => mapYtDlpInfo({ is_live: true, title: 'Live' }, 'https://example.com')).toThrow(/Live videos/);
    expect(() =>
      mapYtDlpInfo({ duration: 10_000, title: 'Long' }, 'https://example.com'),
    ).toThrow(/minute limit/);
  });
});

describe('parseMode', () => {
  it('defaults to compact and rejects unknown modes', () => {
    expect(parseMode(undefined)).toBe('compact');
    expect(parseMode('original')).toBe('original');
    expect(() => parseMode('tiny')).toThrow(/compact or original/);
  });
});
