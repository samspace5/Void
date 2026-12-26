import os from 'node:os';
import path from 'node:path';

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function listEnv(name: string, fallback: string[]): string[] {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

const homeLocalBin = path.join(os.homedir(), '.local', 'bin');

export const config = {
  port: intEnv('PORT', 8787),
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: listEnv('CORS_ORIGINS', [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
  ]),
  ytDlpPath: process.env.YT_DLP_PATH || 'yt-dlp',
  ffmpegPath: process.env.FFMPEG_PATH || 'ffmpeg',
  ffprobePath: process.env.FFPROBE_PATH || 'ffprobe',
  extraPath: [homeLocalBin, '/usr/local/bin', '/usr/bin'].join(path.delimiter),
  maxDurationSeconds: intEnv('MAX_DURATION_SECONDS', 1200),
  maxFilesizeBytes: intEnv('MAX_FILESIZE_BYTES', 500 * 1024 * 1024),
  extractTimeoutMs: intEnv('EXTRACT_TIMEOUT_MS', 45_000),
  downloadTimeoutMs: intEnv('DOWNLOAD_TIMEOUT_MS', 300_000),
  maxConcurrentDownloads: intEnv('MAX_CONCURRENT_DOWNLOADS', 2),
  tempRoot: process.env.VOID_TEMP_DIR || path.join(os.tmpdir(), 'void-jobs'),
  staticDir: process.env.STATIC_DIR || '',
  rateLimitWindowMs: 60_000,
  rateLimitMax: intEnv('RATE_LIMIT_MAX', 40),
};
