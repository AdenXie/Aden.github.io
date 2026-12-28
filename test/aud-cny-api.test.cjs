'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const quote = () => ({
  currency: 'AUD', quoteCurrency: 'CNY', officialUnit: 'CNY per 100 AUD',
  spotBuy: 475.31, spotSell: 479.09, publishedAt: '2026-09-17 12:33:38',
  source: { url: 'https://www.bankofchina.com/sourcedb/whpj/' },
  fetchedAt: new Date().toISOString(), stale: false
});

const stalled = signal => new Promise((_, reject) => signal.addEventListener('abort',
  () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true }));

async function setup(fetcher, timeoutMs = 20) {
  const mod = await import('../worker/api/aud-cny.mjs');
  mod.resetQuoteCache();
  const calls = [];
  const wrappedFetch = (url, options) => {
    calls.push(url);
    return fetcher(url, options);
  };
  return {
    calls,
    async request(method = 'GET') {
      const res = await mod.handleAudCny(new Request('https://blog.test/api/aud-cny', { method }), {}, null, wrappedFetch, timeoutMs);
      assert(calls.every(url => /^https:\/\/raw\.githubusercontent\.com\/AdenXie\/Aden\.github\.io\/exchange-rates\/aud-cny\.json\?t=\d+$/.test(url)),
        'Worker must never contact a bank host');
      return {
        statusCode: res.status,
        headers: Object.fromEntries(res.headers.entries()),
        body: await res.json()
      };
    }
  };
}

test('fresh snapshot is the only upstream request and retains acquisition time', async () => {
  const q = quote();
  const h = await setup(async () => ({ ok: true, json: async () => q }));
  const r = await h.request();
  assert.equal(r.statusCode, 200); assert.equal(r.body.fetchedAt, q.fetchedAt);
  assert.equal(r.body.stale, false); assert.equal(h.calls.length, 1);
  assert.match(r.headers['cdn-cache-control'], /s-maxage=/);
  assert.match(r.headers['cloudflare-cdn-cache-control'], /s-maxage=/);
});

test('old snapshot is returned immediately as stale with no fresh CDN lifetime', async () => {
  const q = { ...quote(), fetchedAt: new Date(Date.now() - 4 * 3600000).toISOString() };
  const h = await setup(async () => ({ ok: true, json: async () => q }));
  const r = await h.request();
  assert.equal(r.statusCode, 200); assert.equal(r.body.stale, true);
  assert.equal(r.body.fetchError, 'snapshot_stale'); assert.equal(r.body.fetchedAt, q.fetchedAt);
  assert.equal(h.calls.length, 1); assert.match(r.headers['cache-control'], /no-store/);
});

test('GitHub failure reuses only a previously validated snapshot and does not redate it', async () => {
  let fail = false;
  const h = await setup(async () => { if (fail) throw Error('offline'); return { ok: true, json: async () => quote() }; });
  const first = await h.request(); fail = true;
  const r = await h.request();
  assert.equal(r.body.fetchedAt, first.body.fetchedAt); assert.equal(r.body.stale, true);
  assert.equal(r.body.fetchError, 'snapshot_unavailable'); assert.match(r.headers['cache-control'], /no-store/);
});

test('missing, invalid, future and expired snapshots fail without trying BOC', async () => {
  for (const q of [null, {}, { ...quote(), source: { url: 'https://example.com' } },
    { ...quote(), fetchedAt: new Date(Date.now() + 3600000).toISOString() },
    { ...quote(), fetchedAt: new Date(Date.now() - 8 * 86400000).toISOString() }]) {
    const h = await setup(async () => ({ ok: Boolean(q), json: async () => q }));
    const r = await h.request();
    assert.equal(r.statusCode, 502); assert.equal(r.body.error, 'snapshot_unavailable');
    assert.equal(h.calls.length, 1); assert.match(r.headers['cache-control'], /no-store/);
  }
});

test('snapshot body timeout ends within its single budget, without a bank fallback', async () => {
  const h = await setup(async (_, { signal }) => ({ ok: true, json: () => stalled(signal) }), 20);
  const r = await h.request(); assert.equal(r.statusCode, 502);
  assert.equal(r.body.error, 'snapshot_unavailable');
  assert.equal(h.calls.length, 1);
});

test('non-GET requests do not fetch even the snapshot', async () => {
  const h = await setup(async () => { throw Error('unexpected'); });
  assert.equal((await h.request('POST')).statusCode, 405); assert.equal(h.calls.length, 0);
});
