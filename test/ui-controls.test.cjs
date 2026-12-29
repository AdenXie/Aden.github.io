const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

class FakeElement extends EventTarget {
  constructor(tag, { classes = [], attrs = {}, left = 0, width = 80 } = {}) {
    super();
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.parentElement = null;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.offsetLeft = left;
    this.offsetWidth = width;
    this._classes = new Set(classes);
    this._attrs = new Map(Object.entries(attrs));
    this.classList = {
      add: (...names) => names.forEach(n => this._classes.add(n)),
      remove: (...names) => names.forEach(n => this._classes.delete(n)),
      contains: name => this._classes.has(name),
    };
  }
  set className(value) {
    this._classes = new Set(String(value || '').split(/\s+/).filter(Boolean));
  }
  get className() {
    return [...this._classes].join(' ');
  }
  setAttribute(name, value) {
    this._attrs.set(name, String(value));
  }
  getAttribute(name) {
    return this._attrs.has(name) ? this._attrs.get(name) : null;
  }
  hasAttribute(name) {
    return this._attrs.has(name);
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }
  prepend(...nodes) {
    for (const node of [...nodes].reverse()) {
      node.parentElement = this;
      this.children.unshift(node);
    }
  }
  remove() {
    if (!this.parentElement) return;
    const idx = this.parentElement.children.indexOf(this);
    if (idx >= 0) this.parentElement.children.splice(idx, 1);
    this.parentElement = null;
  }
  matches(selector) {
    return selector.split(',').map(s => s.trim()).filter(Boolean).some(part => {
      if (part === 'a') return this.tagName === 'A';
      if (part === 'button') return this.tagName === 'BUTTON';
      if (part === '.mi-segments') return this._classes.has('mi-segments');
      if (part === '[data-mi-segments]') return this._attrs.has('data-mi-segments');
      if (part === '.aden-language-switch') return this._classes.has('aden-language-switch');
      if (part === '[aria-current=page]') return this.getAttribute('aria-current') === 'page';
      if (part === '[aria-selected=true]') return this.getAttribute('aria-selected') === 'true';
      if (part === '[aria-pressed=true]') return this.getAttribute('aria-pressed') === 'true';
      if (part === ':focus-visible') return false;
      return false;
    });
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = node => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function createHarness(page) {
  const registrations = [];
  const mutationCallbacks = [];
  const resizeObservers = [];
  const document = new EventTarget();
  document.createElement = tag => new FakeElement(tag);
  const window = new EventTarget();
  window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.disconnected = false; resizeObservers.push(this); }
    observe() {}
    disconnect() { this.disconnected = true; }
  };
  window.AdenSite = {
    register(name, selector, start) {
      registrations.push({ name, selector, start });
    },
    spring({ onUpdate }) {
      onUpdate(1);
      return () => {};
    },
  };
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; this.disconnected = false; mutationCallbacks.push(this); }
    observe(target, opts) { this.target = target; this.opts = opts; }
    disconnect() { this.disconnected = true; }
  }
  const context = vm.createContext({
    window,
    document,
    ResizeObserver: window.ResizeObserver,
    MutationObserver: FakeMutationObserver,
    AbortController,
    queueMicrotask,
  });
  const code = fs.readFileSync(path.join(__dirname, '../lib/ui-controls.js'), 'utf8');
  vm.runInContext(code, context);

  const controllers = [];
  const mountAll = () => {
    for (const reg of registrations) {
      const target = reg.selector === '.page-container'
        ? page
        : page.querySelector(reg.selector);
      if (!target) continue;
      const controller = new AbortController();
      controllers.push({ controller, cleanup: reg.start(target, { signal: controller.signal }) });
    }
  };
  const destroyAll = () => {
    for (const item of controllers.splice(0)) {
      item.controller.abort();
      item.cleanup?.();
    }
  };
  return { mountAll, destroyAll, mutationCallbacks, resizeObservers };
}

test('auto-mounts multiple generic .mi-segments and [data-mi-segments] without duplicating built-in tracks', () => {
  const page = new FakeElement('div', { classes: ['page-container'] });
  const lang = new FakeElement('div', { classes: ['aden-language-switch'] });
  lang.append(
    new FakeElement('a', { attrs: { 'aria-current': 'page' }, left: 4, width: 40 }),
    new FakeElement('a', { left: 46, width: 52 })
  );
  const first = new FakeElement('div', { classes: ['mi-segments'] });
  first.append(
    new FakeElement('button', { attrs: { 'aria-pressed': 'false' }, left: 4, width: 60 }),
    new FakeElement('button', { attrs: { 'aria-pressed': 'true' }, left: 66, width: 70 })
  );
  const second = new FakeElement('div', { attrs: { 'data-mi-segments': '' } });
  second.append(
    new FakeElement('button', { attrs: { 'aria-selected': 'true' }, left: 4, width: 50 }),
    new FakeElement('button', { attrs: { 'aria-selected': 'false' }, left: 56, width: 64 })
  );
  page.append(lang, first, second);

  const h = createHarness(page);
  h.mountAll();

  for (const track of [lang, first, second]) {
    const thumbs = track.children.filter(c => c.classList.contains('mi-thumb'));
    assert.equal(thumbs.length, 1);
    assert.equal(track.classList.contains('mi-segments'), true);
  }
  assert.equal(first.children[0].style.transform, 'translateX(66px)');
  assert.equal(first.children[0].style.width, '70px');
  assert.equal(second.children[0].style.transform, 'translateX(4px)');
  assert.equal(second.children[0].style.width, '50px');

  // Async segmented control inserted after initial mount also mounts automatically.
  const asyncTrack = new FakeElement('div', { attrs: { 'data-mi-segments': '' } });
  asyncTrack.append(
    new FakeElement('button', { attrs: { 'aria-pressed': 'false' }, left: 4, width: 48 }),
    new FakeElement('button', { attrs: { 'aria-pressed': 'true' }, left: 54, width: 62 })
  );
  page.append(asyncTrack);
  const pageObserver = h.mutationCallbacks.find(obs => obs.target === page);
  assert.ok(pageObserver);
  pageObserver.cb([{ addedNodes: [asyncTrack] }]);
  assert.equal(asyncTrack.children.filter(c => c.classList.contains('mi-thumb')).length, 1);
  assert.equal(asyncTrack.children[0].style.transform, 'translateX(54px)');

  // Cleanup removes all injected thumbs and allows clean remount after navigation.
  h.destroyAll();
  for (const track of [lang, first, second, asyncTrack]) {
    assert.equal(track.children.filter(c => c.classList.contains('mi-thumb')).length, 0);
  }
  h.mountAll();
  for (const track of [lang, first, second, asyncTrack]) {
    assert.equal(track.children.filter(c => c.classList.contains('mi-thumb')).length, 1);
  }
});
