import test from 'node:test';
import assert from 'node:assert/strict';
import { webAnalytics } from '../src/services/webAnalytics.js';

const env = { VERCEL_ANALYTICS_TOKEN: 'test-only', VERCEL_PROJECT_ID: 'demo' };
test('Missing or denied analytics access does not report false zeros', async () => {
  assert.equal((await webAnalytics({}, () => assert.fail())).status, 'unconfigured');
  const result = await webAnalytics(env, async () => new Response(null, { status: 403 }));
  assert.deepEqual(result, { status: 'access' });
});

test('Analytics uses provider totals, returns only public dimensions and tolerates a failed breakdown', async () => {
  const urls = [];
  const report = await webAnalytics(env, async (input, options) => {
    const url = new URL(input);
    urls.push(url);
    assert.equal(url.origin, 'https://api.vercel.com');
    assert.equal(url.searchParams.get('projectId'), 'demo');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    const by = url.searchParams.get('by');
    if (by === 'day') return new Response(null, {status: 503});
    const data = by ? [{referrerHostname:'example.org', pageviews:3, visitors:2, visitorId:'private'}] : {pageviews:7, visitors:4};
    return Response.json({data});
  });
  assert.equal(urls.length, 3);
  assert.equal(report.pageviews, 7);
  assert.equal(report.visitors, 4);
  assert.equal(report.days, null);
  assert.deepEqual(report.sources, [{label:'example.org', pageviews:3, visitors:2}]);
  assert(!JSON.stringify(report).includes('test-only'));
});
