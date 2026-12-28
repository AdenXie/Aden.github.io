import { handleAudCny } from './api/aud-cny.mjs';
import { handleAudCnyHistory } from './api/aud-cny-history.mjs';
import { handleVisitorWeather } from './api/visitor-weather.mjs';
import { handleChat } from './api/chat.mjs';

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/chat') return await handleChat(request, env, ctx);
      if (pathname === '/api/aud-cny') return await handleAudCny(request, env, ctx);
      if (pathname === '/api/aud-cny-history') return await handleAudCnyHistory(request, env, ctx);
      if (pathname === '/api/visitor-weather') return await handleVisitorWeather(request, env, ctx);
      if (pathname.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'not_found' }), {
          status: 404,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
      if (env?.ASSETS) return await env.ASSETS.fetch(request);
      return new Response('Not found', { status: 404 });
    } catch (error) {
      console.error(JSON.stringify({
        event: 'worker_unhandled_error',
        path: pathname,
        error: error instanceof Error ? error.message : String(error)
      }));
      return new Response(JSON.stringify({ error: 'internal_error' }), {
        status: 500,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }
  }
};
