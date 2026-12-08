const { sendEmail } = require('./email');
const { reportError } = require('./observability');

/**
 * Telling a person when a scheduled job needs attention.
 *
 * The scheduled jobs failed silently from the day they were scheduled: Vercel
 * Cron called them with GET, the routes only answered POST, and nothing
 * anywhere said so. The same silence covered two smaller cases that remain once
 * the jobs do run: a job that throws only lands in the response body of a
 * request nobody reads, and
 * the media sweep's circuit breaker -- whose own comment says a refusal "needs
 * a human to look at it" -- returned 200 and told no one.
 *
 * So a run with problems now logs one structured line, reports to Sentry when
 * a DSN is set, and emails ALERT_EMAIL (falling back to EMAIL_USER, the
 * address the app already sends from). Every step is best-effort: an alert
 * that fails must never turn into a failed job.
 *
 * What this cannot catch is a job that is never invoked at all. That case is
 * covered by test/cronMethods.test.mjs, which checks every path in vercel.json
 * answers the method Vercel actually sends.
 */

function alertRecipient(env = process.env) {
  const to = (env.ALERT_EMAIL || env.EMAIL_USER || '').trim();
  if (!to || to === 'your_email@gmail.com') return '';
  return to;
}

/**
 * The problems in one run's result: jobs that threw, and jobs that refused to
 * act (`aborted`, the breaker's answer). Pure, so it can be tested directly.
 */
function problemsIn(result) {
  if (!result || typeof result !== 'object') return [];
  const problems = Array.isArray(result.errors) ? [...result.errors] : [];
  for (const [name, value] of Object.entries(result)) {
    if (value && typeof value === 'object' && value.aborted) {
      problems.push(`${name}: refused to run — ${value.reason || 'no reason given'}`);
    }
  }
  return problems;
}

const escapeHtml = (s) => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

/**
 * Raise an alert for a job's problems. Resolves to { alerted, problems };
 * never throws.
 */
async function alertJobProblems(job, problems, deps = {}) {
  const send = deps.sendEmail || sendEmail;
  const report = deps.reportError || reportError;
  const env = deps.env || process.env;

  if (!problems || problems.length === 0) return { alerted: false, problems: [] };

  console.error(JSON.stringify({ level: 'error', event: 'scheduled-job-problem', job, problems }));

  try {
    await report(new Error(`Scheduled job "${job}" needs attention: ${problems.join('; ')}`), { job });
  } catch { /* monitoring must not break the job */ }

  const to = alertRecipient(env);
  if (!to) return { alerted: false, problems };

  try {
    const items = problems.map((p) => `<li>${escapeHtml(p)}</li>`).join('');
    const sent = await send(
      to,
      `[Nexora] Scheduled job needs attention: ${job}`,
      `<p>The scheduled job <b>${escapeHtml(job)}</b> finished with problems at ${new Date().toISOString()}:</p>` +
        `<ul>${items}</ul>` +
        '<p>Nothing was retried automatically. Check the Vercel function logs for the full response.</p>'
    );
    return { alerted: !!sent, problems };
  } catch {
    return { alerted: false, problems };
  }
}

module.exports = { alertJobProblems, problemsIn, alertRecipient };
