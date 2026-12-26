import type { ApiErrorBody, DownloadMode, VideoMetadata } from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code = 'request_failed') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function readError(response: Response): Promise<ApiError> {
  let message = 'Void could not complete that request.';
  let code = 'request_failed';
  try {
    const body = (await response.json()) as ApiErrorBody;
    if (body.error) message = body.error;
    if (body.code) code = body.code;
  } catch {
    // Keep the fallback message when the body is not JSON.
  }
  return new ApiError(message, response.status, code);
}

export async function extractVideo(url: string, signal: AbortSignal): Promise<VideoMetadata> {
  const timeout = AbortSignal.timeout(45_000);
  const combined = AbortSignal.any([signal, timeout]);

  let response: Response;
  try {
    response = await fetch(apiUrl('/api/extract'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
      signal: combined,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.aborted) {
      throw new ApiError('The video source took too long to respond. Try again.', 504, 'timeout');
    }
    throw new ApiError('Void could not reach the server. Check your connection and try again.', 0, 'network');
  }

  if (!response.ok) throw await readError(response);
  return (await response.json()) as VideoMetadata;
}

export function downloadHref(url: string, mode: DownloadMode): string {
  const params = new URLSearchParams({ url, mode });
  return apiUrl(`/api/download?${params.toString()}`);
}

export function extractFirstUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  return match[0].replace(/[),.;!?]+$/, '');
}
