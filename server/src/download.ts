import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { createJobDir, removePath } from './cleanup.js';
import { AppError } from './errors.js';
import { findDownloadedFile, transcodeToMp4 } from './ffmpeg.js';
import { sanitizeFilename } from './filename.js';
import type { DownloadMode } from './types.js';
import { assertSafeUrl } from './urlSafety.js';
import { downloadSource, extractMetadata } from './ytdlp.js';

export interface PreparedDownload {
  filePath: string;
  filename: string;
  size: number;
  cleanup: () => Promise<void>;
}

let activeDownloads = 0;

export function parseMode(value: unknown): DownloadMode {
  if (value === undefined || value === null || value === '') return 'compact';
  if (value === 'compact' || value === 'original') return value;
  throw new AppError('Choose compact or original quality.', 400, 'invalid_mode');
}

export async function prepareDownload(
  url: string,
  mode: DownloadMode,
  signal?: AbortSignal,
): Promise<PreparedDownload> {
  if (activeDownloads >= config.maxConcurrentDownloads) {
    throw new AppError('Void is busy preparing other videos. Try again in a moment.', 429, 'busy');
  }

  activeDownloads += 1;
  const jobDir = await createJobDir();
  const cleanup = async () => {
    await removePath(jobDir);
  };

  try {
    const safe = await assertSafeUrl(url);
    const metadata = await extractMetadata(safe.href, signal);
    const sourceTemplate = path.join(jobDir, 'source.%(ext)s');
    await downloadSource(safe.href, sourceTemplate, mode, signal);

    const sourceFile = await findDownloadedFile(jobDir);
    const output = path.join(jobDir, 'void-output.mp4');
    await transcodeToMp4(sourceFile, output, mode, signal);

    const stat = await fs.stat(output);
    return {
      filePath: output,
      filename: `${sanitizeFilename(metadata.title)}.mp4`,
      size: stat.size,
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  } finally {
    activeDownloads = Math.max(0, activeDownloads - 1);
  }
}
