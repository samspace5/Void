import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, type AppDeps } from '../src/app.js';
import { AppError } from '../src/errors.js';
import type { VideoMetadata } from '../src/types.js';

const sampleMetadata: VideoMetadata = {
  id: 'sample',
  title: 'Sample clip',
  thumbnail: 'https://cdn.example.com/thumb.jpg',
  duration: 5,
  durationLabel: '0:05',
  source: 'Web',
  uploader: 'Sample Lib',
  originalUrl: 'https://example.com/sample.mp4',
  width: 1280,
  height: 720,
  filesizeApprox: 1_000_000,
  filesizeLabel: '977 KB',
  ext: 'mp4',
};

function makeApp(overrides: Partial<AppDeps> = {}) {
  const deps: AppDeps = {
    extractMetadata: vi.fn(async () => sampleMetadata),
    prepareDownload: vi.fn(async () => {
      throw new Error('prepareDownload should be mocked per test');
    }),
    checkBinaries: vi.fn(async () => ({
      ok: true,
      status: 'ok' as const,
      ytDlp: true,
      ffmpeg: true,
      ffprobe: true,
    })),
    ...overrides,
  };
  return { app: createApp(deps), deps };
}

describe('API', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports health and binary availability', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/health');
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      ytDlp: true,
      ffmpeg: true,
    });
  });

  it('returns 503 when extract tools are missing', async () => {
    const { app } = makeApp({
      checkBinaries: async () => ({
        ok: false,
        status: 'degraded',
        ytDlp: false,
        ffmpeg: true,
        ffprobe: true,
      }),
    });
    const response = await app.request('/api/health');
    expect(response.status).toBe(503);
  });

  it('rejects extract requests without a URL', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ code: 'missing_url' });
  });

  it('returns structured metadata from extract', async () => {
    const { app, deps } = makeApp();
    const response = await app.request('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/sample.mp4' }),
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ title: 'Sample clip', source: 'Web' });
    expect(deps.extractMetadata).toHaveBeenCalled();
  });

  it('maps extractor failures to clean JSON errors', async () => {
    const { app } = makeApp({
      extractMetadata: async () => {
        throw new AppError('This video is private or requires a sign-in, so Void cannot download it.', 422, 'private_or_restricted');
      },
    });
    const response = await app.request('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/private' }),
    });
    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({
      code: 'private_or_restricted',
    });
  });

  it('rejects invalid download modes', async () => {
    const { app } = makeApp();
    const response = await app.request('/api/download?url=https://example.com/sample.mp4&mode=tiny');
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ code: 'invalid_mode' });
  });

  it('streams an MP4 attachment and cleans up afterwards', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'void-test-'));
    const filePath = path.join(dir, 'clip.mp4');
    await writeFile(filePath, Buffer.from('fake-mp4-bytes'));
    const cleanup = vi.fn(async () => undefined);

    const { app } = makeApp({
      prepareDownload: async () => ({
        filePath,
        filename: 'Sample clip.mp4',
        size: 14,
        cleanup,
      }),
    });

    const response = await app.request('/api/download?url=https://example.com/sample.mp4&mode=compact');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('video/mp4');
    expect(response.headers.get('content-disposition')).toContain('Sample clip.mp4');
    expect(response.headers.get('content-length')).toBe('14');
    expect(await response.text()).toBe('fake-mp4-bytes');
    await vi.waitFor(() => expect(cleanup).toHaveBeenCalled());
  });
});
