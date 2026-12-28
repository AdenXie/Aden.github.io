const BOC_RATES_URL = 'https://www.bankofchina.com/sourcedb/whpj/';
const SNAPSHOT_URL = 'https://raw.githubusercontent.com/AdenXie/Aden.github.io/exchange-rates/aud-cny.json';
const CACHE_SECONDS = 3 * 60 * 60;
const STALE_SECONDS = 7 * 24 * 60 * 60;

// Immutable last-known-good public snapshot fallback within this isolate.
let lastSuccessfulQuote = null;

export function resetQuoteCache() {
  lastSuccessfulQuote = null;
}

export function validSnapshot(quote) {
  const age = Date.now() - Date.parse(quote?.fetchedAt);
  return quote?.currency === 'AUD' && quote.quoteCurrency === 'CNY' &&
    quote.officialUnit === 'CNY per 100 AUD' && quote.source?.url === BOC_RATES_URL &&
    Number.isFinite(quote.spotBuy) && quote.spotBuy > 0 &&
    Number.isFinite(quote.spotSell) && quote.spotSell >= quote.spotBuy && quote.spotSell < 10000 &&
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(quote.publishedAt) &&
    age >= 0 && age < STALE_SECONDS * 1000 && quote.stale === false;
}

async function fetchSnapshot(fetchImpl, timeoutMs = 2000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // GitHub Raw may retain an older branch response for several minutes after
    // Actions writes a new snapshot. Each origin fetch should revalidate it.
    const response = await fetchImpl(`${SNAPSHOT_URL}?t=${Date.now()}`, { signal: controller.signal });
    if (!response.ok) return null;
    const quote = await response.json();
    return validSnapshot(quote) ? quote : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// The latest usable quote: fresh when fetched in the last 3 hours, otherwise the last good one
// marked stale. Shared with the chat's exchange-rate tool (worker/api/chat.mjs).
export async function loadQuote(fetchImpl = fetch, timeoutMs = 2000) {
  const snapshot = await fetchSnapshot(fetchImpl, timeoutMs);
  if (snapshot) lastSuccessfulQuote = snapshot;
  const quote = snapshot || lastSuccessfulQuote;
  if (!quote || !validSnapshot(quote)) return null;
  const fresh = Boolean(snapshot) && Date.now() - Date.parse(quote.fetchedAt) < CACHE_SECONDS * 1000;
  return fresh ? quote : { ...quote, stale: true, fetchError: snapshot ? 'snapshot_stale' : 'snapshot_unavailable' };
}

// Daily closes carried in the snapshot as [date, spotBuy, spotSell], oldest first (written by
// tools/collect-exchange.cjs). Anything malformed is dropped rather than drawn.
export function historyOf(quote) {
  if (!Array.isArray(quote?.history)) return [];
  return quote.history.filter(day => Array.isArray(day) && day.length === 3 &&
    /^\d{4}-\d{2}-\d{2}$/.test(day[0]) && Number.isFinite(day[1]) && Number.isFinite(day[2]) &&
    day[1] > 0 && day[2] >= day[1] && day[2] < 10000);
}

export function jsonResponse(status, payload, cacheable = false, extraHeaders = {}) {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });

  if (cacheable) {
    const freshSeconds = Math.max(0, Math.min(CACHE_SECONDS,
      Math.floor((Date.parse(payload.fetchedAt) + CACHE_SECONDS * 1000 - Date.now()) / 1000)));
    const edgeDirective = `public, s-maxage=${freshSeconds}, stale-while-revalidate=60`;
    headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    headers.set('CDN-Cache-Control', edgeDirective);
    headers.set('Cloudflare-CDN-Cache-Control', edgeDirective);
  } else {
    headers.set('Cache-Control', 'private, no-store, max-age=0');
  }

  return new Response(JSON.stringify(payload), { status, headers });
}

export async function handleAudCny(request, _env, _ctx, fetchImpl = fetch, timeoutMs = 2000) {
  if (request.method && request.method !== 'GET') {
    return jsonResponse(405, { error: 'method_not_allowed' }, false, { Allow: 'GET' });
  }

  // The Worker only reads the GitHub snapshot; bank access belongs to GitHub Actions.
  const quote = await loadQuote(fetchImpl, timeoutMs);
  if (quote) {
    // The card only needs the quote; history has its own endpoint (/api/aud-cny-history).
    const { history: _history, ...current } = quote;
    return jsonResponse(200, current, quote.stale === false);
  }
  console.warn(JSON.stringify({ event: 'aud_cny_snapshot_unavailable' }));
  return jsonResponse(502, { error: 'snapshot_unavailable' });
}
