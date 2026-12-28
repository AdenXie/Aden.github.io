'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

test('visitor-weather reads native request.cf geolocation without CORS or external geo host', async () => {
  const { handleVisitorWeather } = await import('../worker/api/visitor-weather.mjs');
  const req = new Request('https://blog.adenxie.com.cn/api/visitor-weather');
  Object.defineProperty(req, 'cf', {
    value: { latitude: '-33.8688', longitude: '151.2093', city: 'Sydney', region: 'New South Wales', country: 'AU' }
  });
  let requestedUrl = '';
  const res = await handleVisitorWeather(req, {}, null, async (url) => {
    requestedUrl = url;
    return Response.json({
      timezone: 'Australia/Sydney',
      current: { temperature_2m: 22, apparent_temperature: 21, relative_humidity_2m: 58, weather_code: 1, wind_speed_10m: 12, is_day: 1 },
      daily: { sunrise: ['2026-12-28T05:45'], sunset: ['2026-12-28T20:09'] }
    });
  });
  assert.equal(res.status, 200);
  assert.match(requestedUrl, /latitude=-33\.8688&longitude=151\.2093/);
  const body = await res.json();
  assert.equal(body.location.city, 'Sydney');
  assert.equal(body.location.country, 'AU');
  assert.equal(body.location.source, 'cloudflare-ip');
  assert.equal(body.location.timezone, 'Australia/Sydney');
  assert.match(res.headers.get('cache-control'), /no-store/);
});

test('visitor-weather fails closed when coordinates are missing or non-GET is used', async () => {
  const { handleVisitorWeather } = await import('../worker/api/visitor-weather.mjs');
  const noGeo = await handleVisitorWeather(new Request('https://blog.test/api/visitor-weather'), {}, null, () => assert.fail('must not fetch'));
  assert.equal(noGeo.status, 503);
  assert.equal((await noGeo.json()).error, 'location_unavailable');
  const post = await handleVisitorWeather(new Request('https://blog.test/api/visitor-weather', { method: 'POST' }), {}, null, () => assert.fail('must not fetch'));
  assert.equal(post.status, 405);
});

test('worker entrypoint routes /api/* and falls back to ASSETS for non-API requests', async () => {
  const { default: worker } = await import('../worker/index.mjs');
  const unknownApi = await worker.fetch(new Request('https://blog.test/api/does-not-exist'), {}, {});
  assert.equal(unknownApi.status, 404);
  assert.equal((await unknownApi.json()).error, 'not_found');

  let assetHit = false;
  const staticRes = await worker.fetch(new Request('https://blog.test/build-id.txt'), {
    ASSETS: { fetch: async () => { assetHit = true; return new Response('ok'); } }
  }, {});
  assert.equal(assetHit, true);
  assert.equal(await staticRes.text(), 'ok');
});
