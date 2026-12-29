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
