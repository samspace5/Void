# Void

Void is a browser-based helper for direct video URLs and public web pages that expose video metadata to cross-origin browser requests.

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies with `npm install`.
2. Start the development server with `npm run dev`.
3. Open the URL printed by Vite (by default, port 3000).

## What it supports

- Direct `.mp4`, `.m4v`, `.webm`, `.mov`, and `.ogv` URLs.
- Public HTML pages whose video sources or Open Graph, Twitter, or JSON-LD video metadata can be read by the browser.
- File downloads and file sharing when the media host permits cross-origin access.

The app does not use a server-side proxy, platform credentials, or an AI-generated URL. It sends a credential-free browser request. Many social sites block cross-origin reads, require sign-in, or expose playback through protected or segmented streams; those pages will not resolve here. Void does not bypass login, DRM, paywalls, or site access controls. A media URL may still open in the browser rather than download if its host does not allow cross-origin file access.
