const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function harness() {
  const document = new EventTarget(), window = new EventTarget();
  const roots = new Map();
  Object.assign(document, { readyState: 'complete', hidden: false, querySelector: selector => roots.get(selector) });
  let intervals = 0;
  const context = vm.createContext({ window, document, AbortController, console, requestAnimationFrame: fn => fn(), setTimeout, clearTimeout,
    setInterval: () => { intervals++; return intervals; }, clearInterval: id => { if (id) intervals--; } });
  vm.runInContext(fs.readFileSync('source/js/site-runtime.js', 'utf8'), context);
  return { document, window, roots, api: window.AdenSite, intervals: () => intervals };
}
test('repeat registrations mount once; pagehide cancels work and pageshow remounts', () => {
  const h = harness(); let mounts = 0, cleanups = 0, signal;
  h.roots.set('#widget', {});
  const start = (_, scope) => { mounts++; signal = scope.signal; return () => cleanups++; };
  h.api.register('widget', '#widget', start); h.api.register('widget', '#widget', start);
  assert.equal(mounts, 1);
  h.window.dispatchEvent(new Event('pagehide')); assert.equal(signal.aborted, true); assert.equal(cleanups, 1);
  h.window.dispatchEvent(new Event('pageshow')); assert.equal(mounts, 2); assert.equal(signal.aborted, false);
});
test('clocks pause while hidden and update immediately when visible', () => {
  const h = harness(); let renders = 0;
  h.roots.set('#widget', {});
  h.api.register('widget', '#widget', (_, scope) => scope.clock(() => renders++));
  assert.equal(renders, 1); assert.equal(h.intervals(), 1);
  h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.intervals(), 0); assert.equal(renders, 1);
  h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(renders, 2); assert.equal(h.intervals(), 1);
  h.window.dispatchEvent(new Event('pagehide')); assert.equal(h.intervals(), 0);
});
test('retry delay resolves immediately when navigation cancels it', async () => {
  const h = harness(), controller = new AbortController();
  const pending = h.api.delay(10000, controller.signal);
  controller.abort(); await pending;
});

test('same-page anchor clicks intercept in capture phase, stop APlayer/Swup collisions, and focus after scroll settles', async () => {
  const document = new EventTarget();
  const window = new EventTarget();
  const scrollCalls = [];
  const pushed = [];
  let focused = null;
  const attrs = new Map();
  const target = {
    isConnected: true,
    getBoundingClientRect: () => ({ top: 1131 }),
    hasAttribute: k => attrs.has(k),
    setAttribute: (k, v) => attrs.set(k, v),
    focus: opts => { focused = opts; },
  };
  const link = {
    getAttribute: k => (k === 'href' ? '#home-articles' : null),
    hasAttribute: () => false,
    closest: sel => (sel === 'a[href]' ? link : null),
  };
  const location = { href: 'https://blog.adenxie.com.cn/', origin: 'https://blog.adenxie.com.cn', pathname: '/', search: '', hash: '' };
  const history = { state: { source: 'swup' }, pushState: (...args) => { pushed.push(args); location.hash = '#home-articles'; } };
  Object.assign(document, {
    readyState: 'complete',
    hidden: false,
    documentElement: { scrollHeight: 6000 },
    querySelector: () => null,
    getElementById: id => (id === 'home-articles' ? target : null),
  });
  let resolveScroll;
  Object.assign(window, {
    scrollY: 0,
    innerHeight: 800,
    matchMedia: () => ({ matches: false }),
    scrollTo: opts => {
      scrollCalls.push(opts);
      return new Promise(r => { resolveScroll = r; });
    },
  });
  const context = vm.createContext({
    window,
    document,
    location,
    history,
    URL,
    AbortController,
    console,
    getComputedStyle: () => ({ scrollMarginTop: '84px' }),
    requestAnimationFrame: fn => fn(),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  });
  vm.runInContext(fs.readFileSync('source/js/site-runtime.js', 'utf8'), context);

  let prevented = false, stopped = false;
  const clickEvent = new Event('click', { cancelable: true });
  Object.defineProperties(clickEvent, {
    button: { value: 0 },
    metaKey: { value: false },
    ctrlKey: { value: false },
    shiftKey: { value: false },
    altKey: { value: false },
    target: { value: link },
    defaultPrevented: { get: () => prevented },
  });
  clickEvent.preventDefault = () => { prevented = true; };
  clickEvent.stopPropagation = () => { stopped = true; };
  document.dispatchEvent(clickEvent);

  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(pushed.length, 1);
  assert.equal(pushed[0][2], '/#home-articles');
  assert.equal(scrollCalls.length, 1);
  assert.equal(scrollCalls[0].top, 1047);
  assert.equal(scrollCalls[0].behavior, 'smooth');
  assert.equal(focused, null, 'focus waits until smooth scroll completes');
  resolveScroll();
  await new Promise(r => setImmediate(r));
  assert.equal(focused?.preventScroll, true);
  assert.equal(attrs.get('tabindex'), '-1');
});

function createLocaleHarness() {
  const cheerio = require('cheerio');
  const { serializeSiteConfig, SITE_CONFIG_BOOTSTRAP } = require('../tools/lib/site-config.cjs');
  const wrapHead = $doc => ({
    querySelector(sel) {
      const el = $doc('head').find(sel).first();
      return el.length ? { textContent: el.text() } : null;
    },
    querySelectorAll(sel) {
      return $doc('head').find(sel).toArray().map(node => ({
        outerHTML: $doc.html(node),
        remove() { $doc(node).remove(); },
      }));
    },
    append(...nodes) {
      for (const node of nodes) $doc('head').append(node.outerHTML);
    },
  });
  class FakeDOMParser {
    parseFromString(markup) {
      const $doc = cheerio.load(markup);
      return {
        head: wrapHead($doc),
        querySelectorAll(sel) {
          return $doc(sel).toArray().map(node => ({
            getAttribute(name) { return $doc(node).attr(name) ?? null; },
          }));
        },
      };
    }
  }
  const initialPayload = {
    config: { hostname: 'blog.adenxie.com.cn', root: '/', language: 'zh-CN', path: 'search.xml' },
    theme: { footer: { icon: '<i class="fa-solid fa-bolt"></i>' } },
    lang_ago: { second: '%s 秒前' },
    i18n: { search: '站内搜索' },
    data: { masonry: false },
  };
  const $live = cheerio.load(
    `<!doctype html><html lang="zh-CN"><head>` +
    `<link rel="canonical" href="https://blog.adenxie.com.cn/">` +
    `<link rel="alternate" hreflang="zh-CN" href="https://blog.adenxie.com.cn/">` +
    `<meta name="description" content="中文描述">` +
    `<meta property="og:url" content="https://blog.adenxie.com.cn/">` +
    `<meta name="twitter:title" content="中文标题">` +
    `<script id="aden-site-config" type="application/json">${serializeSiteConfig(initialPayload)}</script>` +
    `<script id="hexo-configurations">${SITE_CONFIG_BOOTSTRAP}</script>` +
    `</head><body></body></html>`
  );
  const liveConfigNode = {
    get textContent() { return $live('script#aden-site-config').text(); },
    set textContent(v) { $live('script#aden-site-config').text(v); },
  };
  const beforeHooks = new Map();
  const onHooks = new Map();
  let classesCleared = 0;
  const swup = {
    classes: { clear() { classesCleared++; } },
    hooks: {
      before(name, fn) { beforeHooks.set(name, fn); },
      replace(name, fn) { beforeHooks.set(name, (visit, args, swap = () => {}) => fn(visit, args, swap)); },
      on(name, fn) { onHooks.set(name, fn); },
    },
  };
  const navigations = [];
  const replacedStates = [];
  const warnings = [];
  const document = new EventTarget();
  const window = new EventTarget();
  const persistedStageEl = {
    id: '.aden-sky-stage',
    closest(sel) { return sel === '[data-swup-persist]' ? this : null; },
    getAttribute(name) { return name === 'data-swup-persist' ? 'home-sky' : null; },
  };
  const regularWidgetEl = {
    id: '#article-widget',
    closest() { return null; },
    getAttribute() { return null; },
  };
  const roots = new Map([
    ['.aden-sky-stage', persistedStageEl],
    ['#article-widget', regularWidgetEl],
  ]);
  Object.assign(document, {
    readyState: 'complete',
    hidden: false,
    documentElement: {
      lang: 'zh-CN',
      classList: { add() {}, remove() {} },
    },
    head: wrapHead($live),
    getElementById: id => (id === 'aden-site-config' ? liveConfigNode : null),
    querySelector: sel => roots.get(sel) || null,
    querySelectorAll: () => [],
  });
  Object.assign(window, {
    ...initialPayload,
    swup,
    scrollY: 0,
    matchMedia: () => ({ matches: true }),
  });
  const location = {
    href: 'https://blog.adenxie.com.cn/',
    origin: 'https://blog.adenxie.com.cn',
    pathname: '/',
    search: '',
    hash: '',
    setUrl(raw) {
      const next = new URL(raw, this.href);
      this.href = next.href;
      this.origin = next.origin;
      this.pathname = next.pathname;
      this.search = next.search;
      this.hash = next.hash;
    },
    reload() { navigations.push({ type: 'reload', href: this.href }); },
    replace(url) {
      const next = new URL(url, this.href);
      const sameDocWithHash = next.origin === this.origin && next.pathname === this.pathname && next.search === this.search && Boolean(next.hash);
      navigations.push({ type: 'replace', href: next.href, networkLoad: !sameDocWithHash });
    },
    assign(url) {
      const next = new URL(url, this.href);
      const sameDocWithHash = next.origin === this.origin && next.pathname === this.pathname && next.search === this.search && Boolean(next.hash);
      navigations.push({ type: 'assign', href: next.href, networkLoad: !sameDocWithHash });
    },
  };
  const history = {
    state: { source: 'swup' },
    replaceState(state, _, url) {
      replacedStates.push(url);
      location.setUrl(url);
    },
  };
  const context = vm.createContext({
    window,
    document,
    location,
    history,
    DOMParser: FakeDOMParser,
    URL,
    AbortController,
    console: { ...console, warn: (...args) => warnings.push(args) },
    requestAnimationFrame: fn => fn(),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  });
  vm.runInContext(fs.readFileSync('source/js/site-runtime.js', 'utf8'), context);
  return { $live, window, document, location, roots, beforeHooks, onHooks, navigations, replacedStates, warnings, classesCleared: () => classesCleared, serializeSiteConfig };
}

test('applyLocale keeps #swup as single container, preserves matching [data-swup-persist] widgets, and disposes them when leaving', async () => {
  const h = createLocaleHarness();
  let stageMounts = 0, stageDestroyed = 0, articleDestroyed = 0;
  h.window.AdenSite.register('custom-stage', '.aden-sky-stage', () => {
    stageMounts++;
    return () => { stageDestroyed++; };
  });
  h.window.AdenSite.register('article-widget', '#article-widget', () => () => { articleDestroyed++; });
  assert.equal(stageMounts, 1);

  const enPayload = {
    config: { hostname: 'blog.adenxie.com.cn', root: '/', language: 'en', path: 'en/search.xml' },
    theme: { footer: { icon: '<i class="fa-solid fa-bolt"></i></script>' } },
    lang_ago: { second: '%s seconds ago' },
    i18n: { search: 'Search...' },
    data: { masonry: true },
  };
  const rawJson = JSON.stringify({ ...enPayload, injected: { ignored: true } }).replace(/</g, '\\u003c');
  const minifiedEnHtml =
    `<!doctype html><html lang="en"><head><title>Aden's Space</title>` +
    `<link rel="canonical" href="https://blog.adenxie.com.cn/en/">` +
    `<link rel="alternate" hreflang="zh-CN" href="https://blog.adenxie.com.cn/">` +
    `<link rel="alternate" hreflang="en" href="https://blog.adenxie.com.cn/en/">` +
    `<meta name="description" content="English summary">` +
    `<meta property="og:url" content="https://blog.adenxie.com.cn/en/">` +
    `<meta name="twitter:title" content="English title">` +
    `<script id="aden-site-config" type="application/json">${rawJson}</script>` +
    `</head><body><main id="swup"><div data-swup-persist="home-background"></div>` +
    `<div class="home-banner-container"><div class="aden-sky-stage" data-swup-persist="home-sky"></div></div></main></body></html>`;

  const visit = {
    from: { url: '/' },
    to: { url: '/en/', hash: '' },
    animation: { animate: true },
    scroll: { reset: true },
    containers: ['#swup'],
    trigger: {},
  };
  h.beforeHooks.get('visit:start')(visit);
  assert.equal(visit.animation.animate, false);
  assert.equal(visit.scroll.reset, false);
  assert.deepEqual(visit.containers, ['#swup'], 'single #swup container is never split into homeParts');

  await h.beforeHooks.get('content:replace')(visit, { page: { html: minifiedEnHtml } });
  h.onHooks.get('page:view')(visit);
  assert.equal(h.document.documentElement.lang, 'en');
  assert.equal(h.window.config.path, 'en/search.xml');
  assert.equal(h.window.theme.footer.icon, '<i class="fa-solid fa-bolt"></i></script>');
  assert.equal(h.window.i18n.search, 'Search...');
  assert.equal(h.window.data.masonry, true);
  assert.equal('injected' in h.window, false);
  assert.equal(h.$live('script#aden-site-config').text(), rawJson);
  assert.equal(h.$live('link[rel="canonical"]').attr('href'), 'https://blog.adenxie.com.cn/en/');
  assert.equal(h.$live('link[hreflang]').length, 2);
  assert.equal(h.$live('meta[name="description"]').attr('content'), 'English summary');
  assert.equal(h.$live('meta[property="og:url"]').attr('content'), 'https://blog.adenxie.com.cn/en/');
  assert.equal(h.$live('meta[name="twitter:title"]').attr('content'), 'English title');
  assert.equal(stageDestroyed, 0, 'persisted [data-swup-persist] widget stays alive across home locale switch');
  assert.equal(stageMounts, 1, 'persisted widget is not remounted on page:view');
  assert.equal(articleDestroyed, 1, 'non-persistent widgets are torn down');
  assert.deepEqual(h.navigations, []);

  // Leaving the homepage for a page without [data-swup-persist="home-sky"] disposes the widget cleanly.
  const leaveVisit = {
    from: { url: '/en/' },
    to: { url: '/en/archives/', hash: '' },
    animation: { animate: true },
    scroll: { reset: true },
    containers: ['#swup'],
    trigger: {},
  };
  h.beforeHooks.get('visit:start')(leaveVisit);
  await h.beforeHooks.get('content:replace')(leaveVisit, {
    page: { html: '<!doctype html><html lang="en"><head></head><body><main id="swup"></main></body></html>' },
  });
  h.roots.delete('.aden-sky-stage');
  h.onHooks.get('page:view')(leaveVisit);
  assert.equal(stageDestroyed, 1, 'persisted widget is disposed once destination omits its data-swup-persist slot');
});

test('missing or malformed #aden-site-config forces real reload even after Swup pushState with #hash', async () => {
  const cases = [
    {
      badHtml: '<!doctype html><html lang="en"><head><title>No config</title></head><body></body></html>',
      pushedLocation: 'https://blog.adenxie.com.cn/en/#home-articles',
      expectedNav: { type: 'reload', href: 'https://blog.adenxie.com.cn/en/#home-articles' },
      expectedReplacedStates: [],
    },
    {
      badHtml: '<!doctype html><html lang="en"><head><script id="aden-site-config" type="application/json">{corrupt</script></head><body></body></html>',
      pushedLocation: 'https://blog.adenxie.com.cn/en/',
      expectedNav: { type: 'reload', href: 'https://blog.adenxie.com.cn/en/#home-articles' },
      expectedReplacedStates: ['/en/#home-articles'],
    },
    {
      badHtml: '<!doctype html><html lang="en"><head><script id="aden-site-config" type="application/json">{"config":{}}</script></head><body></body></html>',
      pushedLocation: 'https://blog.adenxie.com.cn/#home-articles',
      expectedNav: { type: 'replace', href: 'https://blog.adenxie.com.cn/en/#home-articles', networkLoad: true },
      expectedReplacedStates: [],
    },
  ];

  for (const { badHtml, pushedLocation, expectedNav, expectedReplacedStates } of cases) {
    const h = createLocaleHarness();
    let widgetDestroyed = 0;
    h.window.AdenSite.register('article-widget', '#article-widget', () => () => { widgetDestroyed++; });
    const visit = {
      from: { url: '/' },
      to: { url: '/en/', hash: '#home-articles' },
      animation: { animate: true },
      scroll: { reset: true },
      containers: ['#swup'],
      trigger: {},
    };
    h.beforeHooks.get('visit:start')(visit);
    // Simulate browser URL state right before Swup enters content:replace.
    h.location.setUrl(pushedLocation);
    let abortedWithUndefined = false;
    try {
      await h.beforeHooks.get('content:replace')(visit, { page: { html: badHtml } });
    } catch (err) {
      abortedWithUndefined = err === undefined;
    }
    assert.equal(abortedWithUndefined, true, 'must throw undefined to trigger Swup silent abort without DOM replacement');
    assert.deepEqual(h.replacedStates, expectedReplacedStates);
    assert.deepEqual(h.navigations, [expectedNav]);
    assert.equal(h.classesCleared(), 1);
    assert.equal(h.warnings.length, 1);
    assert.equal(h.document.documentElement.lang, 'zh-CN');
    assert.equal(h.window.config.path, 'search.xml');
    assert.equal(widgetDestroyed, 0, 'widgets must not tear down before full-page fallback');
  }
});

test('route snapshots protect the old page and discard superseded loads and captures', async () => {
  const { beforeHooks, onHooks, document, window } = createLocaleHarness();
  window.matchMedia = () => ({ matches: false });
  const start = url => {
    const visit = { from: { url: '/' }, to: { url }, animation: {}, trigger: {} };
    const args = {};
    beforeHooks.get('visit:start')(visit);
    beforeHooks.get('page:load')(visit, args);
    return { visit, args };
  };
  let capture, skipped = 0, swaps = 0;
  document.documentElement.setAttribute = document.documentElement.removeAttribute = () => {};
  document.startViewTransition = callback => {
    const updateCallbackDone = new Promise(resolve => { capture = resolve; }).then(callback);
    return { updateCallbackDone, ready: updateCallbackDone, finished: updateCallbackDone,
      skipTransition() { skipped++; } };
  };
  const stale = start('/archives/');
  const next = start('/categories/');
  assert.equal(capture, undefined);
  assert.throws(() => onHooks.get('page:load')(next.visit, stale.args), error => error === undefined);
  onHooks.get('page:load')(next.visit, next.args);
  const replace = beforeHooks.get('content:replace');
  const leaving = replace(next.visit, {}, () => swaps++);
  assert.equal(swaps, 0);
  const last = start('/tags/');
  assert.equal(skipped, 1);
  capture();
  await assert.rejects(leaving, error => error === undefined);
  assert.equal(swaps, 0);
  window.matchMedia = () => ({ matches: true });
  await replace(last.visit, {}, () => swaps++);
  assert.equal(swaps, 1, 'reduced motion swaps immediately');
});

test('route direction follows menu order, detail depth and localized home, including history visits', async () => {
  const { beforeHooks, document, window } = createLocaleHarness();
  window.matchMedia = () => ({ matches: false });
  window.CSS = { supports: () => true };
  const types = [];
  document.startViewTransition = options => {
    types.push(...options.types);
    options.update();
    return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve() };
  };
  for (const prefix of ['', '/en']) {
    document.documentElement.lang = prefix ? 'en' : 'zh-CN';
    const links = ['/', '/daily/', '/tags/'].map(path => ({ getAttribute: () => prefix + path }));
    document.querySelectorAll = selector => selector.includes('.navbar-list') ? links : [];
    const paths = ['/', '/daily/', '/tags/', '/daily/', '/2026/12/29/brief/', '/daily/', '/'];
    for (let i = 1; i < paths.length; i++) {
      const visit = { from: { url: prefix + paths[i - 1] }, to: { url: prefix + paths[i] },
        animation: {}, history: { popstate: i === 5 }, trigger: {} };
      beforeHooks.get('visit:start')(visit);
      await beforeHooks.get('content:replace')(visit, {});
    }
    assert.deepEqual(types.splice(0), ['forward', 'forward', 'back', 'detail', 'return', 'home']);
  }
});
