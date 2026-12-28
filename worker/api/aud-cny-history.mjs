import { loadQuote, historyOf, jsonResponse } from './aud-cny.mjs';

// Daily Bank of China closes for the AUD/CNY card's trend line, read from the same GitHub
// snapshot as /api/aud-cny and cached for the same window.
export async function handleAudCnyHistory(request, _env, _ctx, fetchImpl = fetch, timeoutMs = 2000) {
  if (request.method && request.method !== 'GET') {
    return jsonResponse(405, { error: 'method_not_allowed' }, false, { Allow: 'GET' });
  }
  const quote = await loadQuote(fetchImpl, timeoutMs);
  if (!quote) {
    console.warn(JSON.stringify({ event: 'aud_cny_history_snapshot_unavailable' }));
    return jsonResponse(502, { error: 'snapshot_unavailable' });
  }
  return jsonResponse(200, {
    currency: 'AUD',
    quoteCurrency: 'CNY',
    officialUnit: quote.officialUnit,
    source: quote.source,
    publishedAt: quote.publishedAt,
    fetchedAt: quote.fetchedAt,
    stale: quote.stale,
    // [date (Beijing trading day), spotBuy, spotSell], oldest first.
    days: historyOf(quote)
  }, quote.stale === false);
}
