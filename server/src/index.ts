import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { sweepStaleJobs } from './cleanup.js';
import { config } from './config.js';

const app = createApp();

await sweepStaleJobs();
setInterval(() => {
  void sweepStaleJobs();
}, 15 * 60 * 1000).unref();

serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  },
  (info) => {
    console.log(`Void API listening on http://${info.address}:${info.port}`);
  },
);
