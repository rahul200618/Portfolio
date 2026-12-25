// Keep provider credentials and raw analytics responses on the server.
let cached;
const count = value => Number.isSafeInteger(value) && value >= 0;

export async function webAnalytics(env = process.env, request = fetch) {
  const token = env.VERCEL_ANALYTICS_TOKEN;
  if (!token) return { status: 'unconfigured' };
  const projectId = env.VERCEL_PROJECT_ID || 'prj_LNTKoOYm4c0DStb1PIXOgmsYgW8a';
  const teamId = env.VERCEL_TEAM_ID || 'team_R6G8vuSLI01d1Kz5rxKBQyvN';
  const now = new Date();
  const since = new Date(now);
  since.setUTCHours(0, 0, 0, 0);
  since.setUTCDate(since.getUTCDate() - 6);
  const range = { projectId, teamId, since: since.toISOString(), until: now.toISOString() };
  const key = [teamId, projectId, range.since].join('/');
  if (request === fetch && cached?.key === key && cached.expires > Date.now()) return cached.report;

  async function query(by) {
    const params = new URLSearchParams(range);
    if (by) params.set('by', by);
    if (by === 'referrerHostname') params.set('limit', '5');
    const endpoint = by ? 'aggregate' : 'count';
    const response = await request('https://api.vercel.com/v1/query/web-analytics/visits/' + endpoint + '?' + params, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000), redirect: 'error'
    });
    if (!response.ok) throw new Error([401,403].includes(response.status) ? 'access' : 'unavailable');
    return (await response.json()).data;
  }

  const [total, trend, sources] = await Promise.allSettled([
    query(), query('day'), query('referrerHostname')
  ]);
  const valid = row => count(row?.pageviews) && count(row?.visitors);
  if (!valid(total.value)) return { status: total.reason?.message === 'access' ? 'access' : 'unavailable' };
  const rows = (result, field) => Array.isArray(result.value)
    ? result.value.filter(valid).map(row => ({
        label: typeof row[field] === 'string' ? row[field].slice(0, 160) : '',
        pageviews: row.pageviews, visitors: row.visitors
      })) : null;
  const report = {
    status: 'ready', updated: range.until, since: range.since,
    visitors: total.value.visitors, pageviews: total.value.pageviews,
    days: rows(trend, 'timestamp'), sources: rows(sources, 'referrerHostname')
  };
  if (request === fetch) cached = { key, expires: Date.now() + 60000, report };
  return report;
}
