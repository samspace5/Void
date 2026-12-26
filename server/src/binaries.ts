import { config } from './config.js';
import { commandAvailable } from './process.js';
import type { HealthStatus } from './types.js';

export async function checkBinaries(): Promise<HealthStatus> {
  const [ytDlp, ffmpeg, ffprobe] = await Promise.all([
    commandAvailable(config.ytDlpPath, ['--version']),
    commandAvailable(config.ffmpegPath, ['-version']),
    commandAvailable(config.ffprobePath, ['-version']),
  ]);

  const ok = ytDlp && ffmpeg && ffprobe;
  return {
    ok,
    status: ok ? 'ok' : 'degraded',
    ytDlp,
    ffmpeg,
    ffprobe,
  };
}
