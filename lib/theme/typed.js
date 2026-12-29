// Redefine invokes this with a fresh page signal on each Swup visit.
export default function initTyped(id, signal) {
  const el = document.getElementById(id);
  const config = window.theme.home_banner.subtitle;
  const feed = config.hitokoto || {};
  const english = document.documentElement.lang.startsWith('en');
  const fallback = el.textContent.trim();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let timer, current, next;
  const render = text => {
    if (signal.aborted || !text) return;
    current = text;
    clearTimeout(timer);
    el.replaceChildren();
    if (motion.matches) {
      el.textContent = text;
      return;
    }
    // The complete line sets the layout and is read once by screen readers.
    const full = document.createElement('span');
    const visual = document.createElement('span');
    full.className = 'subtitle-full';
    full.textContent = text;
    visual.className = 'subtitle-typing';
    visual.setAttribute('aria-hidden', 'true');
    el.append(full, visual);
    const chars = Array.from(text);
    let index = 0, deleting = false;
    function tick() {
      if (signal.aborted) return;
      index += deleting ? -1 : 1;
      visual.textContent = chars.slice(0, index).join('');
      let delay = deleting ? config.backing_speed : config.typing_speed;
      if (index === chars.length) {
        if (!config.loop) return;
        deleting = true;
        delay = config.backing_delay;
      } else if (index === 0) {
        if (next) {
          const text = next;
          next = null;
          return render(text);
        }
        deleting = false;
        delay = config.starting_delay;
      }
      timer = setTimeout(tick, delay);
    }
    timer = setTimeout(tick, config.starting_delay);
  };
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  motion.addEventListener('change', () => { render(next || current || fallback); next = null; }, { signal });
  const format = data => {
    const quote = typeof data?.hitokoto === 'string' && data.hitokoto.trim();
    if (!quote) return '';
    const author = feed.show_author && typeof data.from_who === 'string' && data.from_who.trim();
    return author ? quote + (english ? ' — ' : '——') + author : quote;
  };
  if (!feed.enable) return render(fallback);
  if (english) {
    const quotes = JSON.parse(el.dataset.quotes || '[]').map(format).filter(s => /[a-z]/i.test(s) && !/\p{Script=Han}/u.test(s));
    return render(quotes[Math.floor(Math.random() * quotes.length)] || fallback);
  }
  if (!feed.api) return render(fallback);
  const request = new AbortController();
  signal.addEventListener('abort', () => request.abort(), { once: true });
  const timeout = setTimeout(() => request.abort(), 8000);
  // Start the local line on slow networks. Finish typing it before switching.
  const pending = setTimeout(() => render(fallback), config.starting_delay);
  fetch(feed.api, {signal: request.signal})
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (signal.aborted) return;
      const quote = format(data);
      if (quote && current && config.loop && !motion.matches) next = quote;
      else if (quote || !current) render(quote || fallback);
    })
    .catch(() => { if (!current) render(fallback); })
    .finally(() => { clearTimeout(timeout); clearTimeout(pending); });
}
