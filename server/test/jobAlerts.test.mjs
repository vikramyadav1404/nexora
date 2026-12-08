/**
 * Scheduled jobs tell a person when they need attention.
 *
 * Unit tests for the alert itself, then one end-to-end case through the real
 * /api/cron/daily route: the media sweep's circuit breaker refuses a run that
 * looks like a mass deletion, and that refusal must now produce an alert
 * instead of a 200 nobody reads.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import express from 'express';
import request from 'supertest';
import { createFakeSupabase } from './helpers/fakeSupabase.js';

const require = createRequire(import.meta.url);
const { alertJobProblems, problemsIn, alertRecipient } = require('../utils/jobAlerts.js');
const { __setTestClient } = require('../db/supabase.js');
const cronRouter = require('../routes/cron.js');

describe('problemsIn', () => {
  it('a clean run has no problems', () => {
    expect(problemsIn({ ok: true, errors: [], transactions: { expired: 0 }, orphanedMedia: { removed: 0 } })).toEqual([]);
  });

  it('collects jobs that threw and jobs that refused to run', () => {
    const problems = problemsIn({
      ok: false,
      errors: ['transactions: timeout'],
      orphanedMedia: { aborted: true, reason: 'would delete 40 of 50' }
    });
    expect(problems).toEqual([
      'transactions: timeout',
      'orphanedMedia: refused to run — would delete 40 of 50'
    ]);
  });

  it('tolerates a missing or odd result', () => {
    expect(problemsIn(undefined)).toEqual([]);
    expect(problemsIn({ errors: 'not-an-array' })).toEqual([]);
  });
});

describe('alertRecipient', () => {
  it('prefers ALERT_EMAIL, falls back to EMAIL_USER, ignores the placeholder', () => {
    expect(alertRecipient({ ALERT_EMAIL: 'ops@x.test', EMAIL_USER: 'app@x.test' })).toBe('ops@x.test');
    expect(alertRecipient({ EMAIL_USER: 'app@x.test' })).toBe('app@x.test');
    expect(alertRecipient({ EMAIL_USER: 'your_email@gmail.com' })).toBe('');
    expect(alertRecipient({})).toBe('');
  });
});

describe('alertJobProblems', () => {
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  it('does nothing when there are no problems', async () => {
    const sendEmail = vi.fn();
    const out = await alertJobProblems('daily', [], { sendEmail, reportError: vi.fn(), env: { EMAIL_USER: 'a@x.test' } });
    expect(out.alerted).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('emails the recipient, and escapes what it puts in the HTML', async () => {
    quiet();
    const sendEmail = vi.fn().mockResolvedValue(true);
    const reportError = vi.fn().mockResolvedValue(undefined);
    const out = await alertJobProblems('daily', ['orphanedMedia: <b>bad</b>'], {
      sendEmail, reportError, env: { ALERT_EMAIL: 'ops@x.test' }
    });
    expect(out.alerted).toBe(true);
    expect(reportError).toHaveBeenCalledTimes(1);
    const [to, subject, html] = sendEmail.mock.calls[0];
    expect(to).toBe('ops@x.test');
    expect(subject).toMatch(/daily/);
    expect(html).toContain('&lt;b&gt;bad&lt;/b&gt;');
    expect(html).not.toContain('<b>bad</b>');
  });

  it('never throws, even when monitoring and email both fail', async () => {
    quiet();
    const out = await alertJobProblems('daily', ['x'], {
      sendEmail: vi.fn().mockRejectedValue(new Error('smtp down')),
      reportError: vi.fn().mockRejectedValue(new Error('sentry down')),
      env: { EMAIL_USER: 'a@x.test' }
    });
    expect(out.alerted).toBe(false);
  });

  it('logs but does not email when no recipient is configured', async () => {
    const errors = [];
    vi.spyOn(console, 'error').mockImplementation((line) => errors.push(String(line)));
    const sendEmail = vi.fn();
    const out = await alertJobProblems('daily', ['x'], { sendEmail, reportError: vi.fn(), env: {} });
    expect(out.alerted).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
    expect(errors.some((l) => l.includes('scheduled-job-problem'))).toBe(true);
  });
});

describe('GET /api/cron/daily raises an alert when the breaker refuses the sweep', () => {
  const USER = '00000000-0000-4000-8000-000000000001';
  const SECRET = 'test-cron-secret-0123456789abcdef';
  const saved = {};
  let db;

  beforeEach(() => {
    for (const k of ['CRON_SECRET', 'EMAIL_USER', 'EMAIL_PASS', 'ALERT_EMAIL']) saved[k] = process.env[k];
    process.env.CRON_SECRET = SECRET;
    // No EMAIL_PASS: sendEmail runs in its console mock mode, so nothing is sent.
    process.env.EMAIL_USER = 'owner@nexora.test';
    delete process.env.EMAIL_PASS;
    delete process.env.ALERT_EMAIL;

    db = createFakeSupabase({ users: [{ id: USER, avatar_key: '', cover_key: '' }], post_media: [] });
    __setTestClient(db);
    // Every object is an orphan and old enough to sweep: the shape of both
    // historical bugs, which the breaker exists to refuse.
    for (let i = 0; i < 40; i += 1) {
      const key = `users/${USER}/post/${String(i).padStart(8, '0')}-1111-4000-8000-000000000001.jpg`;
      db._objects.set(`posts/${key}`, {
        buffer: Buffer.from('x'),
        contentType: 'image/webp',
        created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString()
      });
    }
  });

  afterEach(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    vi.restoreAllMocks();
  });

  it('REGRESSION: a refused sweep is reported, and nothing is deleted', async () => {
    const logged = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => logged.push(a.join(' ')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const app = express();
    app.use('/api/cron', cronRouter);
    const before = db._objects.size;

    const res = await request(app).get('/api/cron/daily').set('Authorization', `Bearer ${SECRET}`);

    expect([200, 207]).toContain(res.status);
    expect(res.body.orphanedMedia.aborted).toBe(true);
    expect(res.body.alerted).toBe(true);
    expect(db._objects.size).toBe(before);
    expect(logged.some((l) => l.includes('owner@nexora.test') && l.includes('Scheduled job needs attention'))).toBe(true);
  });
});
