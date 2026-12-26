import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

export async function ensureTempRoot(): Promise<void> {
  await fs.mkdir(config.tempRoot, { recursive: true });
}

export async function createJobDir(): Promise<string> {
  await ensureTempRoot();
  return fs.mkdtemp(path.join(config.tempRoot, 'job-'));
}

export async function removePath(target: string | undefined | null): Promise<void> {
  if (!target) return;
  await fs.rm(target, { recursive: true, force: true }).catch(() => undefined);
}

export async function sweepStaleJobs(maxAgeMs = 60 * 60 * 1000): Promise<void> {
  await ensureTempRoot();
  const entries = await fs.readdir(config.tempRoot, { withFileTypes: true }).catch(() => []);
  const now = Date.now();

  await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(config.tempRoot, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        if (now - stat.mtimeMs > maxAgeMs) {
          await removePath(fullPath);
        }
      } catch {
        // Ignore races with active jobs.
      }
    }),
  );
}
