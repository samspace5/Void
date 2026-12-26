import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { AppError } from './errors.js';
import { runCommand } from './process.js';
import type { DownloadMode } from './types.js';

export interface ProbeResult {
  videoCodec: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
  duration: number | null;
  size: number | null;
}

export async function findDownloadedFile(dir: string): Promise<string> {
  const entries = await fs.readdir(dir);
  const media = entries
    .filter((name) => !name.endsWith('.part') && !name.endsWith('.ytdl') && !name.startsWith('.'))
    .map((name) => path.join(dir, name));

  if (media.length === 0) {
    throw new AppError('The video download finished without a media file.', 502, 'missing_media');
  }

  const stats = await Promise.all(
    media.map(async (file) => ({ file, size: (await fs.stat(file)).size })),
  );
  stats.sort((a, b) => b.size - a.size);
  return stats[0].file;
}

export async function probeMedia(file: string, signal?: AbortSignal): Promise<ProbeResult> {
  const result = await runCommand(
    config.ffprobePath,
    ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', file],
    { timeoutMs: 20_000, signal },
  );

  if (result.code !== 0) {
    throw new AppError('Void could not inspect the downloaded video.', 502, 'probe_failed');
  }

  const parsed = JSON.parse(result.stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    format?: { duration?: string; size?: string };
  };

  const video = parsed.streams?.find((stream) => stream.codec_type === 'video');
  const audio = parsed.streams?.find((stream) => stream.codec_type === 'audio');
  const size = parsed.format?.size ? Number(parsed.format.size) : null;

  return {
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    width: video?.width ?? null,
    height: video?.height ?? null,
    duration: parsed.format?.duration ? Number(parsed.format.duration) : null,
    size: size && Number.isFinite(size) ? size : null,
  };
}

export async function probeRemoteMedia(url: string, signal?: AbortSignal): Promise<ProbeResult | null> {
  try {
    return await probeMedia(url, signal);
  } catch {
    return null;
  }
}

export async function captureThumbnailDataUrl(url: string, signal?: AbortSignal): Promise<string | null> {
  const { mkdtemp, readFile, rm } = await import('node:fs/promises');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'void-thumb-'));
  const output = path.join(dir, 'thumb.jpg');

  try {
    const result = await runCommand(
      config.ffmpegPath,
      ['-y', '-ss', '0.4', '-i', url, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '5', output],
      { timeoutMs: 15_000, signal },
    );
    if (result.code !== 0) return null;
    const bytes = await readFile(output);
    if (bytes.length < 32) return null;
    return `data:image/jpeg;base64,${bytes.toString('base64')}`;
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function compactScaleFilter(): string {
  return "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2";
}

export async function transcodeToMp4(
  input: string,
  output: string,
  mode: DownloadMode,
  signal?: AbortSignal,
): Promise<void> {
  const probe = await probeMedia(input, signal);
  const hasAudio = Boolean(probe.audioCodec);
  const alreadyMp4Friendly =
    probe.videoCodec === 'h264' && (!hasAudio || probe.audioCodec === 'aac');

  const args = ['-y', '-i', input];

  if (mode === 'original' && alreadyMp4Friendly) {
    args.push('-c', 'copy', '-movflags', '+faststart', output);
  } else if (mode === 'original') {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      ...(hasAudio ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']),
      '-movflags',
      '+faststart',
      output,
    );
  } else {
    args.push(
      '-vf',
      compactScaleFilter(),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '25',
      '-pix_fmt',
      'yuv420p',
      ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k'] : ['-an']),
      '-movflags',
      '+faststart',
      output,
    );
  }

  const result = await runCommand(config.ffmpegPath, args, {
    timeoutMs: config.downloadTimeoutMs,
    signal,
  });

  if (result.code !== 0) {
    throw new AppError('Void could not convert this video into a mobile-ready MP4.', 502, 'transcode_failed');
  }

  const stat = await fs.stat(output);
  if (stat.size <= 0) {
    throw new AppError('The converted video was empty.', 502, 'empty_output');
  }
  if (stat.size > config.maxFilesizeBytes) {
    throw new AppError('This video is larger than Void currently allows.', 413, 'too_large');
  }
}
