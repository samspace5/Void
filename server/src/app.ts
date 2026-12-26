import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serveStatic } from '@hono/node-server/serve-static';
import { checkBinaries } from './binaries.js';
import { config } from './config.js';
import { prepareDownload, parseMode } from './download.js';
import { AppError, toUserMessage } from './errors.js';
import { contentDisposition } from './filename.js';
import { rateLimit } from './rateLimit.js';
import type { DownloadMode, HealthStatus, VideoMetadata } from './types.js';
import { extractMetadata } from './ytdlp.js';

export interface AppDeps {
  extractMetadata: (url: string, signal?: AbortSignal) => Promise<VideoMetadata>;
  prepareDownload: (
    url: string,
    mode: DownloadMode,
    signal?: AbortSignal,
  ) => Promise<{
    filePath: string;
    filename: string;
    size: number;
    cleanup: () => Promise<void>;
  }>;
  checkBinaries: () => Promise<HealthStatus>;
}

const defaultDeps: AppDeps = {
  extractMetadata,
  prepareDownload,
  checkBinaries,
};

function readUrl(body: unknown, queryUrl?: string): string {
  if (typeof queryUrl === 'string' && queryUrl.trim()) return queryUrl;
  if (body && typeof body === 'object' && 'url' in body && typeof (body as { url: unknown }).url === 'string') {
    return (body as { url: string }).url;
  }
  throw new AppError('Paste a video link to continue.', 400, 'missing_url');
}

async function readJsonBody(c: { req: { json: () => Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
}

function streamFile(
  filePath: string,
  filename: string,
  size: number,
  cleanup: () => Promise<void>,
  signal?: AbortSignal,
): Response {
  const nodeStream = fs.createReadStream(filePath);
  let cleaned = false;

  const finish = () => {
    if (cleaned) return;
    cleaned = true;
    nodeStream.destroy();
    void cleanup();
  };

  signal?.addEventListener('abort', finish, { once: true });
  nodeStream.on('close', finish);
  nodeStream.on('error', finish);

  return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
    status: 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Length': String(size),
      'Content-Disposition': contentDisposition(filename),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export function createApp(deps: AppDeps = defaultDeps): Hono {
  const app = new Hono();

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) return origin;
        if (config.corsOrigins.includes('*')) return origin;
        return config.corsOrigins.includes(origin) ? origin : '';
      },
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
      exposeHeaders: ['Content-Disposition', 'Content-Length'],
    }),
  );

  app.use('/api/*', rateLimit);

  app.get('/api/health', async (c) => {
    const health = await deps.checkBinaries();
    return c.json(health, health.ok ? 200 : 503);
  });

  app.post('/api/extract', async (c) => {
    const body = await readJsonBody(c);
    const url = readUrl(body);
    const metadata = await deps.extractMetadata(url, c.req.raw.signal);
    return c.json(metadata);
  });

  const handleDownload = async (c: {
    req: {
      raw: Request;
      query: (key: string) => string | undefined;
      json: () => Promise<unknown>;
      method: string;
    };
  }) => {
    const body = c.req.method === 'POST' ? await readJsonBody(c) : null;
    const url = readUrl(body, c.req.query('url'));
    const mode = parseMode(
      (body && typeof body === 'object' && 'mode' in body ? (body as { mode: unknown }).mode : undefined) ??
        c.req.query('mode'),
    );
    const prepared = await deps.prepareDownload(url, mode, c.req.raw.signal);
    return streamFile(prepared.filePath, prepared.filename, prepared.size, prepared.cleanup, c.req.raw.signal);
  };

  app.get('/api/download', handleDownload);
  app.post('/api/download', handleDownload);

  app.onError((error, c) => {
    const mapped = toUserMessage(error);
    if (mapped.status >= 500) {
      console.error(error);
    }
    return c.json({ error: mapped.message, code: mapped.code }, mapped.status as 400);
  });

  app.notFound((c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Not found.', code: 'not_found' }, 404);
    }
    return c.text('Not found.', 404);
  });

  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const staticDir = config.staticDir || path.resolve(moduleDir, '../../web/dist');
  if (fs.existsSync(staticDir)) {
    app.use('/*', serveStatic({ root: staticDir }));
    app.get('*', serveStatic({ path: path.join(staticDir, 'index.html') }));
  }

  return app;
}
