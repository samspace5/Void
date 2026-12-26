import { VideoMetadata } from '../types';

const MAX_PAGE_BYTES = 1_000_000;
const VIDEO_FILE_EXTENSION = /\.(mp4|m4v|webm|mov|ogv)$/i;
const UNSUPPORTED_STREAM_EXTENSION = /\.(m3u8|mpd)$/i;

const parseHttpUrl = (value: string, base?: string): URL => {
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    throw new Error('Enter a valid http or https URL.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only public http and https URLs are supported.');
  }

  return url;
};

const getTitleFromUrl = (url: URL): string => {
  const lastSegment = url.pathname.split('/').filter(Boolean).pop();
  if (!lastSegment) return url.hostname;

  try {
    return decodeURIComponent(lastSegment).replace(/\.[^.]+$/, '') || url.hostname;
  } catch {
    return lastSegment.replace(/\.[^.]+$/, '') || url.hostname;
  }
};

const createMetadata = (
  downloadUrl: URL,
  sourceUrl: URL,
  details: Partial<Pick<VideoMetadata, 'title' | 'thumbnailUrl' | 'duration'>> = {}
): VideoMetadata => ({
  source: sourceUrl.hostname,
  title: details.title || getTitleFromUrl(downloadUrl),
  thumbnailUrl: details.thumbnailUrl || '',
  duration: details.duration,
  downloadUrl: downloadUrl.href,
});

const getMetaContent = (document: Document, selectors: string[]): string | undefined => {
  for (const selector of selectors) {
    const content = document.querySelector<HTMLMetaElement>(selector)?.content.trim();
    if (content) return content;
  }
  return undefined;
};

const getOptionalUrl = (value: string | undefined, base: string): string | undefined => {
  if (!value) return undefined;
  try {
    return parseHttpUrl(value, base).href;
  } catch {
    return undefined;
  }
};

const formatDuration = (value: string | undefined): string | undefined => {
  const total = Math.floor(Number(value));
  if (!Number.isFinite(total) || total <= 0) return undefined;

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const getVideoObjectUrls = (document: Document): string[] => {
  const urls: string[] = [];

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }

    if (!value || typeof value !== 'object') return;
    const object = value as Record<string, unknown>;
    const type = object['@type'];
    const isVideoObject = (candidate: unknown): boolean =>
      typeof candidate === 'string' && (candidate === 'VideoObject' || candidate.endsWith('/VideoObject'));
    const matchesVideoObject = isVideoObject(type) || (Array.isArray(type) && type.some(isVideoObject));
    if (matchesVideoObject && typeof object.contentUrl === 'string') {
      urls.push(object.contentUrl);
    }
    if (object['@graph']) visit(object['@graph']);
  };

  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      visit(JSON.parse(script.textContent || ''));
    } catch {
      // Ignore malformed page metadata and continue with other candidates.
    }
  }

  return urls;
};

export const parsePublicVideoPage = (html: string, pageUrl: URL): VideoMetadata => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const pageTitle = getMetaContent(document, [
    'meta[property="og:title"]',
    'meta[name="twitter:title"]',
  ]) || document.title.trim();
  const thumbnail = getMetaContent(document, [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);
  const durationValue = getMetaContent(document, [
    'meta[property="og:video:duration"]',
    'meta[property="video:duration"]',
  ]);
  const videoSources = Array.from(document.querySelectorAll<HTMLVideoElement | HTMLSourceElement>(
    'video[src], video source[src]'
  )).map(element => element.getAttribute('src') || '');
  const candidates = [
    getMetaContent(document, [
      'meta[property="og:video:secure_url"]',
      'meta[property="og:video:url"]',
      'meta[property="og:video"]',
      'meta[name="twitter:player:stream"]',
    ]),
    ...videoSources,
    ...getVideoObjectUrls(document),
  ].filter(Boolean);

  let downloadUrl: URL | undefined;
  for (const candidate of candidates) {
    try {
      const candidateUrl = parseHttpUrl(candidate, pageUrl.href);
      if (UNSUPPORTED_STREAM_EXTENSION.test(candidateUrl.pathname)) continue;
      downloadUrl = candidateUrl;
      break;
    } catch {
      // Skip unsupported schemes such as blob: and continue to other candidates.
    }
  }

  if (!downloadUrl) {
    throw new Error('No public video URL was exposed by this page. The site may require a sign-in or block browser access.');
  }

  return createMetadata(downloadUrl, pageUrl, {
    title: pageTitle || undefined,
    thumbnailUrl: getOptionalUrl(thumbnail, pageUrl.href),
    duration: formatDuration(durationValue),
  });
};

const readPageText = async (response: Response): Promise<string> => {
  if (!response.body) {
    throw new Error('This browser cannot read the page response.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let byteCount = 0;

  try {
    while (byteCount < MAX_PAGE_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;

      const remaining = MAX_PAGE_BYTES - byteCount;
      const chunk = value.subarray(0, remaining);
      byteCount += chunk.byteLength;
      text += decoder.decode(chunk, { stream: true });

      if (chunk.byteLength < value.byteLength || byteCount >= MAX_PAGE_BYTES) {
        await reader.cancel();
        break;
      }
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
};

export const extractVideoMetadata = async (input: string): Promise<VideoMetadata> => {
  const sourceUrl = parseHttpUrl(input.trim());
  if (VIDEO_FILE_EXTENSION.test(sourceUrl.pathname)) {
    return createMetadata(sourceUrl, sourceUrl);
  }

  let response: Response;
  try {
    response = await fetch(sourceUrl.href, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'follow',
      headers: { Accept: 'text/html,application/xhtml+xml,video/*;q=0.9,*/*;q=0.5' },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('The browser could not read this URL. The site may block cross-origin access; try a direct public video URL.');
  }

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`The URL returned HTTP ${response.status}.`);
  }

  const finalUrl = parseHttpUrl(response.url || sourceUrl.href);
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() || '';
  if (contentType.startsWith('video/')) {
    await response.body?.cancel();
    return createMetadata(finalUrl, sourceUrl);
  }

  if (!contentType.includes('html') && !contentType.startsWith('text/')) {
    await response.body?.cancel();
    throw new Error('This URL is not a readable web page or a video file.');
  }

  const html = await readPageText(response);
  return parsePublicVideoPage(html, finalUrl);
};
