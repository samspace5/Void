# Void

Void is a fast, minimal, mobile-first video downloader. Paste a public link, preview the clip, and save a compact MP4.

The web app talks to a TypeScript API that uses `yt-dlp` for extraction and `ffmpeg` for mobile-ready H.264/AAC output. The same `/api` contract is meant to be reused later by an Expo iOS/Android client.

## What it does

1. Copy a video link from YouTube, TikTok, Instagram, X, Facebook, Reddit, or a public page.
2. Open Void and tap the centered Void circle. Desktop users can also paste with Ctrl+V or Cmd+V.
3. Preview the real thumbnail, title, duration, source, and estimated size.
4. Save a **Compact** MP4 (default) or **HD** original-quality MP4.
5. Tap the circle again to grab another video.

If a browser blocks clipboard access, Void shows a small paste sheet instead of a permanent URL field.

Void only works with public media the server can fetch. It does not bypass logins, DRM, paywalls, or private posts.

## Requirements

- Node.js 20+
- Python 3 with [`yt-dlp`](https://github.com/yt-dlp/yt-dlp)
- [`ffmpeg`](https://ffmpeg.org/) and `ffprobe`

```bash
# macOS
brew install yt-dlp ffmpeg

# Debian/Ubuntu
sudo apt-get update && sudo apt-get install -y ffmpeg python3-pip
pip3 install -U yt-dlp
```

## Local setup

```bash
cp .env.example .env
npm install
npm run dev
```

- Web app: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:8787](http://localhost:8787)
- Vite proxies `/api` to the backend during development.

Optional production frontend origin:

```bash
VITE_API_BASE_URL=https://your-api.example.com
```

Leave `VITE_API_BASE_URL` empty when the backend also serves the built web app.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start API + web together |
| `npm run build` | Typecheck/build web and compile the API |
| `npm start` | Run the compiled API (serves `web/dist` when present) |
| `npm run typecheck` | Typecheck server and web |
| `npm test` | Run Vitest coverage for URL safety, API errors, and mapping logic |

## API

### `GET /api/health`

Returns server status and whether `yt-dlp`, `ffmpeg`, and `ffprobe` are available.

### `POST /api/extract`

```json
{ "url": "https://example.com/video" }
```

Returns title, thumbnail, duration, source, uploader, dimensions, and estimated size.

### `GET /api/download?url=...&mode=compact|original`

`POST /api/download` with `{ "url", "mode" }` is also supported.

- `compact` (default): H.264 CRF 25, AAC 128k, long edge capped at 1280px, `+faststart`
- `original`: remux when already H.264/AAC, otherwise a high-quality H.264/AAC MP4

The response is `video/mp4` with `Content-Disposition: attachment`. Temporary files are deleted after the stream finishes, on error, or if the client disconnects.

## Safety limits

- Only `http`/`https` URLs
- SSRF protection for localhost, loopback, link-local, and private IPv4/IPv6, including DNS results
- Request timeouts, cancellation, duration/size caps, and stale temp-file cleanup
- CORS for local Vite origins; same-origin in the production container

## Deploy

The included `Dockerfile` installs Node, `yt-dlp`, and `ffmpeg`, builds the web app, and serves both the UI and API from one process. It works on Fly.io, Railway, Render, or any container host.

```bash
docker build -t void .
docker run --rm -p 8787:8787 -e PORT=8787 void
```

Set `PORT` from the host. Set `CORS_ORIGINS` if the web app is hosted on a different origin than the API.

### Fly.io

```bash
fly launch --dockerfile Dockerfile
fly deploy
```

### Railway / Render

Create a web service from this repo, use the Dockerfile, and expose the service port. No extra start command is required.

## Notes

Some platforms block datacenter IPs or require cookies. If extraction fails for a public link, update `yt-dlp` and retry. YouTube may require a JavaScript runtime; the API passes `--js-runtimes node`.
