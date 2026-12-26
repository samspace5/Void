export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly expose: boolean;

  constructor(message: string, status = 400, code = 'bad_request', expose = true) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.expose = expose;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toUserMessage(error: unknown): { status: number; code: string; message: string } {
  if (isAppError(error)) {
    return { status: error.status, code: error.code, message: error.message };
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return { status: 499, code: 'cancelled', message: 'The request was cancelled.' };
  }

  return {
    status: 500,
    code: 'internal_error',
    message: 'Something went wrong while processing this video.',
  };
}

export function mapExtractorError(raw: string): AppError {
  const text = raw.toLowerCase();

  if (
    text.includes('private video') ||
    text.includes('this video is private') ||
    text.includes('login required') ||
    text.includes('sign in') ||
    text.includes('members-only') ||
    text.includes('confirm you')
  ) {
    return new AppError(
      'This video is private or requires a sign-in, so Void cannot download it.',
      422,
      'private_or_restricted',
    );
  }

  if (
    text.includes('video unavailable') ||
    text.includes('has been removed') ||
    text.includes('not available') ||
    text.includes('http error 404') ||
    text.includes('does not exist')
  ) {
    return new AppError('This video is unavailable or has been removed.', 404, 'unavailable');
  }

  if (
    text.includes('unsupported url') ||
    text.includes('no video') ||
    text.includes('unable to extract') ||
    text.includes('no suitable')
  ) {
    return new AppError(
      'Void could not find a downloadable video at this link.',
      422,
      'unsupported',
    );
  }

  if (text.includes('geo') || text.includes('not available in your country') || text.includes('blocked')) {
    return new AppError('This video is blocked in the server region.', 422, 'geo_blocked');
  }

  if (text.includes('live event') || text.includes('is live') || text.includes('premiere')) {
    return new AppError('Live videos and premieres are not supported.', 422, 'live_unsupported');
  }

  if (text.includes('timed out') || text.includes('timeout')) {
    return new AppError('The video source took too long to respond. Try again.', 504, 'timeout');
  }

  if (text.includes('max-filesize') || text.includes('file is larger')) {
    return new AppError('This video is larger than Void currently allows.', 413, 'too_large');
  }

  return new AppError(
    'Void could not extract a video from this link. Check that it is public and try again.',
    422,
    'extract_failed',
  );
}
