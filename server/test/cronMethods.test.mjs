/**
 * Every scheduled job must answer the method Vercel Cron actually sends.
 *
 * Vercel triggers a cron job with an HTTP GET. /api/cron/daily and
 * /api/cron/weekly-digest were POST-only, so every scheduled run fell through
 * to a 404 and the job never ran -- no checkout expiry, no media sweep, no
 * digest -- while each job still passed when called by hand with POST.
 *
 * The paths are read from vercel.json rather than listed here, so a cron added
 * there later is covered without anyone remembering to add it.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import express from 'express';
import request from 'supertest';
import { createFakeSupabase } from './helpers/fakeSupabase.js';

const require = createRequire(import.meta.url);
const { __setTestClient } = require('../db/supabase.js');
const cronRouter = require('../routes/cron.js');
const { crons } = require('../vercel.json');

const SECRET = 'test-cron-secret-0123456789abcdef';
let previousSecret;

function app() {
  const a = express();
  a.use(express.json());
  a.use('/api/cron', cronRouter);
  return a;
}

beforeEach(() => {
  previousSecret = process.env.CRON_SECRET;
  process.env.CRON_SECRET = SECRET;
  __setTestClient(createFakeSupabase({ users: [], post_media: [] }));
});

afterEach(() => {
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
});

describe('scheduled jobs accept the GET that Vercel Cron sends', () => {
  it('vercel.json declares at least one cron', () => {
    expect(crons.length).toBeGreaterThan(0);
  });

  for (const { path } of crons) {
    it(`GET ${path} reaches the handler, which demands the secret`, async () => {
      // 401 proves the route matched and authorize() ran. A 404 is the bug.
      const res = await request(app()).get(path);
      expect(res.status).toBe(401);
    });

    it(`GET ${path} with a wrong secret is refused`, async () => {
      const res = await request(app()).get(path).set('Authorization', 'Bearer wrong');
      expect(res.status).toBe(401);
    });

    it(`POST ${path} still works for manual runs`, async () => {
      const res = await request(app()).post(path);
      expect(res.status).toBe(401);
    });
  }

  it('GET /api/cron/daily with the secret runs the jobs', async () => {
    const res = await request(app())
      .get('/api/cron/daily')
      .set('Authorization', `Bearer ${SECRET}`);
    // 207 is the job's own "partial success"; either way it ran.
    expect([200, 207]).toContain(res.status);
    expect(res.body).toHaveProperty('transactions');
    expect(res.body).toHaveProperty('orphanedMedia');
  });
});
