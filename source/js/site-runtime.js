/* Shared lifecycle for site widgets. Loaded before page-specific scripts. */
(() => {
  'use strict';
  if (window.AdenSite) return;
  const widgets = new Map(), scripts = new Map();
  let tabSlideDone = Promise.resolve();
  function afterPaint(callback, signal) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (signal.aborted) return;
      tabSlideDone.then(() => {
        if (signal.aborted) return;
        if (window.requestIdleCallback) requestIdleCallback(() => { if (!signal.aborted) callback(); }, { timeout: 1200 });
        else setTimeout(() => { if (!signal.aborted) callback(); }, 0);
      });
    }));
  }
  function destroy(widget) {
    widget.controller?.abort();
    widget.cleanup?.();
    widget.root = null;
    widget.cleanup = null;
  }
  function mount(widget) {
    const root = document.querySelector(widget.selector);
    if (root && root === widget.root && !widget.controller.signal.aborted) return;
    destroy(widget);
    if (!root) return;
    widget.root = root;
    const controller = new AbortController();
    widget.controller = controller;
    const signal = controller.signal;
    widget.cleanup = widget.start(root, {
      signal,
      afterPaint: callback => afterPaint(callback, signal),
      clock(callback) {
        let timer;
        const refresh = () => { clearInterval(timer); timer = null; if (!document.hidden && !signal.aborted) { callback(); timer = setInterval(callback, 1000); } };
        document.addEventListener('visibilitychange', refresh, { signal });
        signal.addEventListener('abort', () => clearInterval(timer), { once: true });
        refresh();
      }
    });
  }
  const mountAll = () => widgets.forEach(mount);
  function register(name, selector, start) {
    if (widgets.has(name)) { mount(widgets.get(name)); return; }
    const widget = { selector, start };
    widgets.set(name, widget);
    if (document.readyState !== 'loading') mount(widget);
  }
  function delay(ms, signal) {
    return new Promise(resolve => {
      if (signal?.aborted) { resolve(); return; }
      const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
      const timer = setTimeout(done, ms);
      signal?.addEventListener('abort', done, { once: true });
    });
  }
  function loadScript(url) {
    if (scripts.has(url)) return scripts.get(url);
    const pending = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const timeout = setTimeout(() => { script.remove(); scripts.delete(url); reject(new Error('Script timeout')); }, 15000);
      script.src = url; script.async = true;
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); script.remove(); scripts.delete(url); reject(new Error('Script unavailable')); };
      document.head.append(script);
    });
    scripts.set(url, pending);
    return pending;
  }
  function loadStyle(url) {
    if (scripts.has(url)) return scripts.get(url);
    const pending = new Promise((resolve, reject) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = url;
      link.onload = resolve;
      link.onerror = () => { link.remove(); scripts.delete(url); reject(new Error('Style unavailable')); };
      document.head.append(link);
    });
    scripts.set(url, pending);
    return pending;
  }
  // Fade in lazy images when their real source arrives; placeholders and cached
  // images that load before this listener simply show as before.
  document.addEventListener('load', event => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.dataset.src && img.src === new URL(img.dataset.src, location.href).href) img.classList.add('aden-image-in');
  }, true);
  function springAnimate({ from = 0, to = 1, velocity = 0, response = 0.32, damping = 0.88, onUpdate, onDone } = {}) {
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame !== 'function') {
      onUpdate?.(to, 0);
      onDone?.();
      return () => {};
    }
    const omega = (2 * Math.PI) / response;
    const stiffness = omega * omega;
    const damp = 2 * damping * omega;
    const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let x = from, v = velocity, last = nowMs(), raf = 0, stopped = false;
    const step = now => {
      if (stopped) return;
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      const accel = -stiffness * (x - to) - damp * v;
      v += accel * dt;
      x += v * dt;
      if (Math.abs(to - x) < 0.002 && Math.abs(v) < 0.005) {
        onUpdate?.(to, 0);
        stopped = true;
        onDone?.();
        return;
      }
      onUpdate?.(x, v);
      raf = requestAnimationFrame(step);
    };
    onUpdate?.(x, v);
    raf = requestAnimationFrame(step);
    return () => {
      stopped = true;
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
    };
  }
  window.AdenSite = { register, loadScript, delay, spring: springAnimate };
  document.addEventListener('DOMContentLoaded', mountAll, { once: true });
  window.addEventListener('pageshow', mountAll);
  window.addEventListener('pagehide', () => widgets.forEach(destroy));
  const briefView = url => new URL(url, location.href).pathname.match(/^\/(en\/)?daily\/(list\/)?$/);
  const slideBrief = (offset, entering) => {
    const daily = document.querySelector('.aden-daily');
    const pane = daily?.querySelector(':scope > :is(.home-content-container, .archive-container)');
    if (!pane?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rest = { transform: 'translateX(0)', opacity: 1 };
    const edge = { transform: `translateX(${offset}px)`, opacity: .35 };
    daily.classList.add('aden-daily-sliding');
    const animation = pane.animate(entering ? [edge, rest] : [rest, edge], {
      duration: entering ? 180 : 100,
      easing: entering ? 'ease-out' : 'ease-in'
    });
    return animation.finished.catch(() => {}).finally(() => daily.classList.remove('aden-daily-sliding'));
  };
  let animateNavPillTo = null;
  let cancelTabEnter = null;
  const normalizeTabPath = url => {
    let p = new URL(url, location.href).pathname.replace(/\/index\.html$/, '/').replace(/^\/en(?=\/|$)/, '') || '/';
    p = p.replace(/^\/daily\/list\/?$/, '/daily/');
    return p.endsWith('/') ? p : `${p}/`;
  };
  const findTab = url => {
    const path = normalizeTabPath(url);
    const links = document.querySelectorAll('.navbar-container .right .desktop .navbar-list > .navbar-item > a[href]');
    for (let i = 0; i < links.length; i += 1) {
      const raw = links[i].getAttribute('href');
      if (!raw || raw.startsWith('#') || raw.startsWith('javascript:')) continue;
      if (normalizeTabPath(raw) === path) return { index: i, link: links[i] };
    }
    return { index: -1, link: null };
  };
  const slideTabPage = (offset, entering) => {
    const root = document.documentElement;
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.remove('aden-tab-sliding');
      return Promise.resolve();
    }
    cancelTabEnter?.();
    cancelTabEnter = null;
    const targets = [document.querySelector('.main-content-body'), document.querySelector('.home-banner-container')].filter(Boolean);
    if (!targets.length) {
      if (entering) root.classList.remove('aden-tab-sliding');
      return Promise.resolve();
    }
    if (!entering) {
      const animatable = targets.filter(el => typeof el.animate === 'function');
      if (!animatable.length) return Promise.resolve();
      root.classList.add('aden-tab-sliding');
      for (const el of animatable) el.style.willChange = 'transform, opacity';
      const animations = animatable.map(el => el.animate(
        [{ transform: 'translate3d(0, 0, 0)', opacity: 1 }, { transform: `translate3d(${offset}px, 0, 0)`, opacity: 0 }],
        { duration: 130, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' }
      ));
      return Promise.all(animations.map(a => a.finished.catch(() => {})));
    }
    if (typeof requestAnimationFrame !== 'function') {
      root.classList.remove('aden-tab-sliding');
      return Promise.resolve();
    }
    root.classList.add('aden-tab-sliding');
    const clearStyles = () => {
      for (const el of targets) {
        el.style.transform = '';
        el.style.opacity = '';
        el.style.willChange = '';
      }
      root.classList.remove('aden-tab-sliding');
    };
    for (const el of targets) {
      el.style.opacity = '0';
      el.style.transform = `translate3d(${offset}px, 0, 0) scale(0.992)`;
      el.style.willChange = 'transform, opacity';
    }
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let stopSpring = null;
    let resolveEnter = null;
    cancelTabEnter = () => {
      cancelled = true;
      if (raf1 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf1);
      if (raf2 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf2);
      stopSpring?.();
      clearStyles();
      cancelTabEnter = null;
      tabSlideDone = Promise.resolve();
      resolveEnter?.();
    };
    return new Promise(resolve => {
      resolveEnter = resolve;
      const finish = () => {
        if (!cancelled) clearStyles();
        cancelTabEnter = null;
        tabSlideDone = Promise.resolve();
        resolve();
      };
      raf1 = requestAnimationFrame(() => {
        if (cancelled) return resolve();
        raf2 = requestAnimationFrame(() => {
          if (cancelled) return resolve();
          stopSpring = springAnimate({
            from: 0,
            to: 1,
            response: 0.32,
            damping: 0.86,
            onUpdate(p) {
              const x = offset * (1 - p);
              const s = 0.992 + 0.008 * p;
              const opacity = Math.min(1, Math.max(0, p * 1.8));
              const tf = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${s.toFixed(4)})`;
              const op = opacity.toFixed(3);
              for (const el of targets) {
                el.style.transform = tf;
                el.style.opacity = op;
              }
            },
            onDone: finish
          });
        });
      });
    });
  };
  let bound;
  const bind = swup => {
    if (!swup?.hooks || bound === swup) return;
    bound = swup;
    const briefSwitches = new WeakMap();
    const tabSwitches = new WeakMap();
    swup.hooks.before('visit:start', visit => {
      const from = briefView(visit.from.url), to = briefView(visit.to.url);
      if (from && to && from[1] === to[1] && from[2] !== to[2]) {
        visit.animation.animate = false;
        visit.scroll.reset = false;
        briefSwitches.set(visit, { direction: to[2] ? 1 : -1, focus: !!visit.trigger.el?.closest('.aden-daily-views') });
        return;
      }
      const fromTab = findTab(visit.from.url), toTab = findTab(visit.to.url);
      if (fromTab.index >= 0 && toTab.index >= 0 && fromTab.index !== toTab.index) {
        const direction = toTab.index > fromTab.index ? 1 : -1;
        visit.animation.animate = false;
        animateNavPillTo?.(toTab.link);
        tabSwitches.set(visit, { direction, exitPromise: slideTabPage(-36 * direction, false) });
      }
    });
    swup.hooks.before('content:replace', async visit => {
      const change = briefSwitches.get(visit);
      const tab = tabSwitches.get(visit);
      if (change) await slideBrief(-24 * change.direction, false);
      else if (tab) await tab.exitPromise;
      widgets.forEach(destroy);
    });
    swup.hooks.on('visit:end', () => {
      if (!cancelTabEnter) document.documentElement.classList.remove('aden-tab-sliding');
    });
    swup.hooks.on('page:view', visit => {
      const change = briefSwitches.get(visit);
      const tab = tabSwitches.get(visit);
      if (!change && tab) {
        if (!location.hash && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
        tabSlideDone = slideTabPage(44 * tab.direction, true);
      }
      mountAll();
      if (!change) {
        if (!tab && !location.hash && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
        return;
      }
      if (change.focus) document.querySelector('.aden-daily-views [aria-current="page"]')?.focus({ preventScroll: true });
      slideBrief(24 * change.direction, true);
    });
  };
  bind(window.swup);
  // Site terminal (terminal.js and css/terminal.css, versioned on <body> by optimize-site): loaded on
  // first use. The backquote key (~ with Shift) opens it outside text fields; so does any
  // [data-terminal-open] control, such as the dock's settings item and the footer hint.
  {
    let pending = null;
    const openTerminal = from => {
      const { terminalScript: script, terminalStyle: style } = document.body?.dataset || {};
      if (!script) return;
      pending ||= Promise.all([loadStyle(style), loadScript(script)]).catch(error => { pending = null; throw error; });
      pending.then(() => window.AdenTerminal?.open(from)).catch(() => {});
    };
    document.addEventListener('keydown', event => {
      if (event.code !== 'Backquote' && event.key !== '`' && event.key !== '~') return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      event.preventDefault();
      openTerminal(document.activeElement);
    });
    document.addEventListener('click', event => {
      const trigger = event.target.closest?.('[data-terminal-open]');
      if (!trigger) return;
      event.preventDefault();
      // Close the dock's settings popover behind the terminal.
      if (trigger.closest('.hidden-tools-list.show')) document.querySelector('.toggle-tools-list')?.click();
      openTerminal(trigger);
    });
  }
  window.addEventListener('redefine:swup:ready', event => bind(event.detail?.swup || window.swup));
  // Every page carries only this button; the chat panel, its styles and the first
  // /api/chat request load when a visitor opens it (or follows an old /chat/ link).
  // Overlay only the document scrollbar. Nested scrollers retain their native bars.
  register('page-scrollbar', '.page-container', (page, { signal }) => {
    if (!window.ResizeObserver || !window.PointerEvent || !document.scrollingElement) return;
    const root = document.documentElement;
    const rail = document.createElement('div');
    const thumb = document.createElement('div');
    rail.className = 'aden-scroll-rail';
    rail.setAttribute('aria-hidden', 'true');
    rail.append(thumb);
    document.body.append(rail);
    root.classList.add('aden-overlay-scroll');
    let max = 0, range = 0, height = 0, offset = 0, grab = null, timeout, frame;
    const paint = () => {
      frame = 0;
      const viewport = root.clientHeight;
      max = Math.max(0, document.scrollingElement.scrollHeight - viewport);
      const track = Math.max(0, viewport - 8);
      height = Math.min(track, Math.max(38, track * viewport / (viewport + max)));
      range = track - height;
      offset = max ? Math.min(1, Math.max(0, scrollY / max)) * range : 0;
      rail.hidden = !max;
      thumb.style.height = height + 'px';
      thumb.style.transform = 'translateY(' + offset + 'px)';
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const show = () => {
      schedule();
      rail.classList.add('is-moving');
      clearTimeout(timeout);
      timeout = setTimeout(() => rail.classList.remove('is-moving'), 850);
    };
    const drag = e => {
      if (grab === null || !range) return;
      window.scrollTo({top: max * Math.min(1, Math.max(0, (e.clientY - 4 - grab) / range)), behavior:'instant'});
    };
    rail.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return;
      e.preventDefault();
      paint();
      const local = e.clientY - 4 - offset;
      grab = local >= 0 && local <= height ? local : height / 2;
      rail.setPointerCapture(e.pointerId);
      rail.classList.add('is-dragging');
      drag(e);
    }, {signal});
    rail.addEventListener('pointermove', drag, {signal});
    rail.addEventListener('lostpointercapture', () => {
      grab = null;
      rail.classList.remove('is-dragging');
      show();
    }, {signal});
    window.addEventListener('scroll', show, {passive:true, signal});
    window.addEventListener('resize', schedule, {signal});
    const observer = new ResizeObserver(schedule);
    observer.observe(page);
    paint();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      observer.disconnect();
      root.classList.remove('aden-overlay-scroll');
      rail.remove();
    };
  });

  // Glass highlights are local to the control under the pointer, including controls
  // mounted after navigation. No continuous animation or per-button listeners.
  register('glass-controls', '.page-container', (root, { signal }) => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)');
    const controls = 'button,[role="button"],[data-glass],.aden-tag-chip,.aden-archive-jump a,.aden-archive-back a,.paginator a,.aden-language-switch a,.aden-daily-views a,.social-contact-item a,.navbar-item a,.aden-drawer-link';
    let frame = 0, active, x, y;
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (active) for (const key of ['x','y','pitch','yaw']) active.style.removeProperty('--light-' + key);
      active = null;
    };
    const update = () => {
      frame = 0;
      if (!active) return;
      const r = active.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const u = (x - r.left) / r.width, v = (y - r.top) / r.height;
      active.style.setProperty('--light-x', (100 * u).toFixed(1) + '%');
      active.style.setProperty('--light-y', (100 * v).toFixed(1) + '%');
      if (active.hasAttribute('data-glass')) {
        active.style.setProperty('--light-yaw', ((u - .5) * 5).toFixed(2) + 'deg');
        active.style.setProperty('--light-pitch', ((.5 - v) * 6).toFixed(2) + 'deg');
      }
    };
    const track = event => {
      if (reduce.matches) return;
      const el = event.target.closest?.('.right-side-tools-container,.aden-language-switch,.wt-views,.aden-daily-views') || event.target.closest?.(controls);
      if (active && active !== el) clear();
      if (!el || el.closest('.aden-home-data') || el.matches(':disabled,[aria-disabled="true"],.wt-globe-label,.blog-activity-grid button')) return;
      active = el; x = event.clientX; y = event.clientY;
      if (!frame) frame = requestAnimationFrame(update);
    };
    for (const name of ['pointermove','pointerdown']) document.addEventListener(name, track, { passive:true, signal });
    document.addEventListener('pointerout', e => { if (active && !active.contains(e.relatedTarget)) clear(); }, { signal });
    document.addEventListener('pointercancel', clear, { signal });
    window.addEventListener('blur', clear, { signal });
    return clear;
  });

  function mountGlass(root, name, selector) {
    if (!window.ResizeObserver || !window.CSS?.supports('backdrop-filter','url(#test)') ||
        matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
    const lenses = selector ? [...root.querySelectorAll(selector)] : [root];
    const ns='http://www.w3.org/2000/svg';
    const defs=document.createElementNS(ns,'svg');
    defs.setAttribute('width','0');defs.setAttribute('height','0');
    defs.style.position='absolute'; defs.setAttribute('aria-hidden','true');
    document.body.append(defs);
    // Signed distance to a rounded rectangle. Encode the surface normal along
    // its bevel in RG, leaving pixels in the optical centre undisplaced.
    function bevel(el,i){
      const w=el.offsetWidth,h=el.offsetHeight;
      if(!w||!h)return;
      const r=parseFloat(getComputedStyle(el).borderRadius)||16;
      const id='aden-bevel-'+name+'-'+i, key=[w,h,r].join('-');
      let filter=defs.querySelector('#'+id);
      if(!filter){
        filter=document.createElementNS(ns,'filter');
        filter.id=id;
        filter.setAttribute('color-interpolation-filters','sRGB');
        filter.setAttribute('x','0%');filter.setAttribute('y','0%');
        filter.setAttribute('width','100%');filter.setAttribute('height','100%');
        filter.innerHTML='<feImage width="100%" height="100%" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>';
        defs.append(filter);
      }
      filter.lastElementChild.setAttribute('scale',el.dataset.glass === 'primary' ? 20 : 14);
      if(filter.dataset.key===key)return;
      filter.dataset.key=key;
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const ctx=c.getContext('2d');
      if(!ctx)return;
      const img=ctx.createImageData(w,h);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        const dx=x+.5-w/2,dy=y+.5-h/2;
        const nx=Math.max(0,Math.abs(dx)-w/2+r),ny=Math.max(0,Math.abs(dy)-h/2+r);
        const length=Math.hypot(nx,ny), depth=Math.max(0,r-length);
        const k=length ? 126*Math.pow(Math.max(0,1-depth/10),1.6)/length : 0;
        const n=4*(y*w+x);
        img.data[n]=128-Math.sign(dx)*nx*k;
        img.data[n+1]=128-Math.sign(dy)*ny*k;
        img.data[n+2]=128;img.data[n+3]=255;
      }
      ctx.putImageData(img,0,0);
      filter.firstElementChild.setAttribute('href',c.toDataURL());
      el.style.setProperty('--glass-refraction','url(#'+id+')');
    }
    const observer = new ResizeObserver(() => lenses.forEach(bevel));
    lenses.forEach(el => observer.observe(el));
    return () => { observer.disconnect(); defs.remove(); };
  }
  register('glass-lenses', '.home-banner-container', root => mountGlass(root,'hero','[data-glass]'));
  register('glass-dock', '.right-side-tools-container', root => mountGlass(root,'dock'));
  register('glass-header', '.navbar-container', root => mountGlass(root,'header','.aden-language-switch'));
  register('glass-world', '.wt-views', root => mountGlass(root,'world'));
  register('glass-daily', '.aden-daily-views', root => mountGlass(root,'daily'));
  // Ask AI in the dock. The field works before the chat script arrives: the first focus loads the chat's
  // script and styles, and a question sent before then waits in the form (data-queued) until the chat
  // script mounts and sends it. On phones a compact button opens the field over the dock; a tap outside
  // the dock and the chat panel, or Escape, closes it again and keeps the draft.
  register('ask', '#aden-ask', (form, scope) => {
    const signal = scope.signal;
    const input = form.querySelector('.aden-ask-input'), send = form.querySelector('.aden-ask-send');
    const dock = form.closest('.right-side-tools-container'), opener = dock?.querySelector('.aden-ask-open');
    if (!input || !send) return;
    const english = document.documentElement.lang.startsWith('en');
    const placeholder = input.placeholder, failed = english ? 'Chat failed to load. Try again.' : '聊天加载失败，请重试';
    let loading = null;
    // After a failed load, a later successful one restores the hint (the chat may set its own on mount).
    const load = () => loading ||= Promise.all([loadStyle(form.dataset.style), loadScript(form.dataset.script)]).then(() => {
      if (input.placeholder === failed) input.placeholder = placeholder;
    }, error => {
      loading = null;
      input.placeholder = failed;
      throw error;
    });
    const sync = () => { if (!form.classList.contains('is-working')) send.disabled = !input.value.trim(); };
    input.addEventListener('input', sync, { signal });
    form.addEventListener('focusin', () => { load().catch(() => {}); }, { signal });
    form.addEventListener('submit', event => {
      if (window.AdenChat) return;
      event.preventDefault();
      if (!input.value.trim()) return;
      form.dataset.queued = '';
      load().catch(() => { delete form.dataset.queued; });
    }, { signal });
    const setAsking = asking => {
      if (!dock) return;
      dock.classList.toggle('is-asking', asking);
      opener?.setAttribute('aria-expanded', String(asking));
      if (asking) input.focus({ preventScroll: true });
    };
    opener?.addEventListener('click', () => setAsking(true), { signal });
    document.addEventListener('pointerdown', event => {
      if (!dock?.classList.contains('is-asking') || dock.contains(event.target) || event.target.closest?.('#aden-chat')) return;
      setAsking(false);
    }, { signal });
    form.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !dock?.classList.contains('is-asking') || document.querySelector('#aden-chat:not([hidden])')) return;
      setAsking(false);
      opener?.focus({ preventScroll: true });
    }, { signal });
    // Phones: lift the dock (and the chat panel, which reads the same variable) above the on-screen
    // keyboard while this field has focus. This runs before chat.js loads, so the first tap is covered;
    // fixed elements otherwise stay behind the keyboard (Safari, and Chrome/Edge on Android).
    const root = document.documentElement, viewport = window.visualViewport;
    const fit = () => {
      const keyboard = viewport && form.contains(document.activeElement) ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
      // Ignore small differences from collapsing browser toolbars.
      root.style.setProperty('--aden-keyboard', `${keyboard > 80 ? Math.round(keyboard) : 0}px`);
    };
    viewport?.addEventListener('resize', fit, { signal });
    viewport?.addEventListener('scroll', fit, { signal });
    form.addEventListener('focusin', fit, { signal });
    form.addEventListener('focusout', () => setTimeout(fit), { signal });
    sync();
    if (new URLSearchParams(location.search).get('chat') === 'open') {
      if (opener?.getClientRects().length) setAsking(true);
      else input.focus({ preventScroll: true });
    }
    return () => { dock?.classList.remove('is-asking'); root.style.removeProperty('--aden-keyboard'); };
  });
  // The menu button mirrors the theme's drawer state; Escape closes the drawer through the
  // theme's own toggle and returns focus to the button, as it does for the search popup.
  register('navbar-menu', '.navbar-container', (header, scope) => {
    const bar = header.querySelector('.navbar-bar'), drawer = header.querySelector('#navbar-drawer');
    if (!bar || !drawer) return;
    // Both the header and the phone Dock can open the drawer.
    const triggers = () => [bar, document.querySelector('.aden-dock-menu')].filter(Boolean);
    const shown = button => typeof button.getClientRects !== 'function' || button.getClientRects().length > 0;
    const visibleTrigger = () => triggers().find(shown) || bar;
    let wasOpen = false;
    const sync = () => {
      const open = document.body.classList.contains('navbar-drawer-show');
      for (const button of triggers()) button.setAttribute('aria-expanded', String(open));
      // The dock's button doubles as the way back out of the drawer on phones.
      const dockMenu = document.querySelector('.aden-dock-menu'), english = document.documentElement?.lang?.startsWith('en');
      dockMenu?.setAttribute('aria-label', open ? (english ? 'Close menu' : '关闭菜单') : (english ? 'Menu' : '菜单'));
      const focusWasInDrawer = drawer.contains(document.activeElement);
      drawer.inert = !open;
      if (open && !wasOpen) drawer.querySelector('a')?.focus({ preventScroll: true });
      if (wasOpen && !open && focusWasInDrawer) visibleTrigger().focus({ preventScroll: true });
      wasOpen = open;
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => {
      if (!triggers().some(shown)) document.body.classList.remove('navbar-drawer-show');
    }, { signal: scope.signal });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !document.body.classList.contains('navbar-drawer-show') || document.querySelector('.search-pop-overlay.active')) return;
      bar.click();
      visibleTrigger().focus({ preventScroll: true });
    }, { signal: scope.signal });
    sync();
    return () => observer.disconnect();
  });
  register('search-popup', '.search-pop-overlay', (overlay, scope) => {
    const input = overlay.querySelector('.search-input');
    const clear = overlay.querySelector('button.search-input-field-pre');
    const close = overlay.querySelector('button.popup-btn-close');
    if (!input || !clear || !close) return;
    const triggers = [...document.querySelectorAll('button.search-popup-trigger')];
    let opener = null;
    let wasOpen = false;
    const syncClear = () => { clear.hidden = !input.value; };
    const sync = () => {
      const open = overlay.classList.contains('active');
      overlay.inert = !open;
      for (const trigger of triggers) trigger.setAttribute('aria-expanded', String(open));
      if (open && !wasOpen) {
        document.body.classList.remove('navbar-drawer-show');
        syncClear();
        input.focus({ preventScroll: true });
      }
      if (!open && wasOpen && opener?.isConnected) opener.focus({ preventScroll: true });
      wasOpen = open;
    };
    for (const trigger of triggers) trigger.addEventListener('click', () => { opener = trigger; }, { signal: scope.signal });
    const observer = new MutationObserver(sync);
    observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
    input.addEventListener('input', syncClear, { signal: scope.signal });
    clear.addEventListener('click', () => { clear.hidden = true; }, { signal: scope.signal });
    overlay.addEventListener('keydown', event => {
      if (!wasOpen || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
      const hits = [...overlay.querySelectorAll('.aden-search-hit')];
      const index = hits.indexOf(document.activeElement);
      if (event.key === 'Tab') {
        const items = [close, input, ...(!clear.hidden ? [clear] : []), ...hits];
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items.at(-1).focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault();
          items[0].focus();
        }
      } else if (event.key === 'ArrowDown' && (event.target === input || index >= 0) && hits[index + 1]) {
        event.preventDefault();
        hits[index + 1].focus();
      } else if (event.key === 'ArrowUp' && index >= 0) {
        event.preventDefault();
        (hits[index - 1] || input).focus();
      }
    }, { signal: scope.signal });
    sync();
    return () => observer.disconnect();
  });
  let lastNavPill = null;
  register('nav-pill', '.navbar-container .right .desktop .navbar-list', (list, scope) => {
    let pill = list.querySelector('.aden-nav-pill');
    if (!pill && typeof document.createElement === 'function') {
      pill = document.createElement('span');
      pill.className = 'aden-nav-pill';
      pill.setAttribute('aria-hidden', 'true');
      list.prepend(pill);
    }
    if (!pill) return;
    let cancelPill = null;
    const findActive = () => {
      const explicit = list.querySelector('.navbar-item > a.active');
      if (explicit) return explicit;
      const path = location.pathname.replace(/\/+$/, '') || '/';
      return [...list.querySelectorAll('.navbar-item > a')].find(a => {
        try {
          const href = new URL(a.href, location.origin).pathname.replace(/\/+$/, '') || '/';
          return href === path || (href !== '/' && href !== '/en' && path.startsWith(href + '/'));
        } catch { return false; }
      });
    };
    const updatePill = (animate = true, overrideActive = null) => {
      const active = overrideActive || findActive();
      if (!active || !active.offsetWidth) {
        pill.style.opacity = '0';
        return;
      }
      const li = active.closest('.navbar-item');
      const target = { left: (li ? li.offsetLeft : 0) + active.offsetLeft - 5, width: active.offsetWidth + 10 };
      if (!animate || !lastNavPill) {
        cancelPill?.();
        pill.style.transform = `translate3d(${target.left}px, -50%, 0)`;
        pill.style.width = `${target.width}px`;
        pill.style.opacity = '1';
        lastNavPill = target;
        return;
      }
      if (Math.abs(lastNavPill.left - target.left) < 0.5 && Math.abs(lastNavPill.width - target.width) < 0.5) {
        pill.style.transform = `translate3d(${target.left}px, -50%, 0)`;
        pill.style.width = `${target.width}px`;
        pill.style.opacity = '1';
        return;
      }
      cancelPill?.();
      const from = { ...lastNavPill };
      cancelPill = springAnimate({
        from: 0, to: 1, response: 0.28, damping: 0.78,
        onUpdate(p, v) {
          const left = from.left + (target.left - from.left) * p;
          const width = from.width + (target.width - from.width) * p;
          const stretchY = Math.max(0.92, 1 - Math.abs(v) * 0.015);
          lastNavPill = { left, width };
          pill.style.transform = `translate3d(${left.toFixed(2)}px, -50%, 0) scaleY(${stretchY.toFixed(3)})`;
          pill.style.width = `${width.toFixed(2)}px`;
          pill.style.opacity = '1';
        },
        onDone() {
          lastNavPill = target;
          pill.style.transform = `translate3d(${target.left}px, -50%, 0)`;
          pill.style.width = `${target.width}px`;
        }
      });
    };
    const triggerPill = targetEl => updatePill(true, targetEl);
    animateNavPillTo = triggerPill;
    const observer = new MutationObserver(() => updatePill(true));
    observer.observe(list, { subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => updatePill(false), { signal: scope.signal });
    document.fonts?.ready?.then(() => { if (!scope.signal.aborted) updatePill(false); });
    updatePill(Boolean(lastNavPill));
    return () => {
      if (animateNavPillTo === triggerPill) animateNavPillTo = null;
      observer.disconnect();
      cancelPill?.();
    };
  });
  // Bottom dock (lib/styles/dock.css). The theme's tool items are <li role="button">: Enter and Space click
  // them. The menu button opens the header drawer through the theme's own toggle. The settings toggle
  // reports the popover state. The dock stays in place on every screen; only the home banner hides it.
  register('dock', '.right-side-tools-container', (dock, scope) => {
    const signal = scope.signal;
    dock.classList.toggle('hide', Boolean(document.querySelector('.home-banner-container')) && window.scrollY <= 100);
    // Keep a one-tap way back to the toolbar during long reads. Never move it
    // away from keyboard focus, a popover, a pending answer or a draft.
    let restore;
    if (document.querySelector('.post-content, .post-toc, .post-page-container')) {
      restore = document.createElement('button');
      restore.type = 'button';
      restore.className = 'aden-dock-restore';
      restore.setAttribute('aria-label', document.documentElement.lang.startsWith('en') ? 'Show reading tools' : '展开阅读工具');
      restore.innerHTML = '<i class="fa-solid fa-ellipsis" aria-hidden="true"></i>';
      dock.append(restore);
      let last = window.scrollY;
      restore.addEventListener('click', () => {
        last = window.scrollY;
        dock.classList.remove('is-reading');
        dock.querySelector('.toggle-tools-list')?.focus({preventScroll:true});
      }, {signal});
      const reading = () => {
        const y = Math.max(0, window.scrollY);
        if (Math.abs(y - last) < 48 && y > 120) return;
        if (y < 120 || y < last) dock.classList.remove('is-reading');
        else if (y > 180 && !dock.contains(document.activeElement) &&
          !document.body.classList.contains('navbar-drawer-show') && !document.querySelector('.aden-toc-sheet, #aden-chat:not([hidden])')) {
          dock.classList.add('is-reading');
        }
        last = y;
      };
      window.addEventListener('scroll', reading, { passive:true, signal });
      reading();
    }
    const settings = dock.querySelector('.toggle-tools-list'), popover = dock.querySelector('.hidden-tools-list');
    dock.addEventListener('keydown', event => {
      const item = event.target.closest?.('li[role="button"]');
      if (!item || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      item.click();
    }, { signal });
    dock.querySelector('.aden-dock-menu')?.addEventListener('click', () => document.querySelector('.navbar-container .navbar-bar')?.click(), { signal });
    let popoverObserver;
    if (settings && popover) {
      const syncSettings = () => {
        const open = popover.classList.contains('show');
        settings.setAttribute('aria-expanded', String(open));
        if (open) dock.querySelector('.aden-ask-input')?.blur();
      };
      popoverObserver = new MutationObserver(syncSettings);
      popoverObserver.observe(popover, { attributes: true, attributeFilter: ['class'] });
      syncSettings();
      dock.querySelector('.aden-ask-input')?.addEventListener('focus', () => {
        if (popover.classList.contains('show')) settings.click();
      }, { signal });
      document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !popover.classList.contains('show')) return;
        settings.click();
        settings.focus({ preventScroll: true });
      }, { signal });
    }
    // Music (phones): the player itself is hidden there, so the settings popover plays or pauses it.
    // APlayer toggles on a click on its cover and marks the state on its play button.
    const music = dock.querySelector('.aden-dock-music');
    let musicObserver;
    if (music) {
      const english = document.documentElement.lang.startsWith('en');
      const button = () => document.querySelector('#aplayer .aplayer-button');
      const syncMusic = () => {
        const playing = Boolean(button()?.classList.contains('aplayer-pause'));
        music.setAttribute('aria-label', playing ? (english ? 'Pause music' : '暂停音乐') : (english ? 'Play music' : '播放音乐'));
        music.querySelector('i')?.classList.replace(playing ? 'fa-play' : 'fa-pause', playing ? 'fa-pause' : 'fa-play');
      };
      music.addEventListener('click', () => { document.querySelector('#aplayer .aplayer-pic')?.click(); }, { signal });
      const player = document.getElementById('aplayer');
      if (player) {
        musicObserver = new MutationObserver(syncMusic);
        musicObserver.observe(player, { subtree: true, attributes: true, attributeFilter: ['class'] });
      }
      syncMusic();
    }
    // Contents (phones and tablets, where the side contents are hidden): a sheet above the dock with the
    // article's headings. It marks the section being read, scrolls to a picked heading and closes; Escape,
    // the close button or a tap on the backdrop closes it and returns focus to the dock button.
    const tocButton = dock.querySelector('.aden-dock-toc'), toc = document.querySelector('.post-toc ol.nav');
    let sheet, backdrop, isOpen = false, progress = 0, springVel = 0, cancelSpring;
    const applySheetProgress = p => {
      if (!sheet || !backdrop) return;
      const clamped = Math.max(0, Math.min(1, p));
      const y = (1 - p) * 20;
      const scale = 0.94 + 0.06 * p;
      sheet.style.opacity = String(clamped);
      sheet.style.transform = `translate(-50%, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      backdrop.style.opacity = String(clamped);
    };
    const cleanupSheet = () => {
      cancelSpring?.(); cancelSpring = null;
      sheet?.remove(); backdrop?.remove(); sheet = backdrop = null;
      isOpen = false; progress = 0; springVel = 0;
    };
    const closeSheet = (returnFocus = true) => {
      if (!sheet || !isOpen) return;
      isOpen = false;
      tocButton.setAttribute('aria-expanded', 'false');
      if (returnFocus) tocButton.focus({ preventScroll: true });
      cancelSpring?.();
      cancelSpring = springAnimate({
        from: progress, to: 0, velocity: springVel, response: 0.26, damping: 0.95,
        onUpdate(p, v) { progress = p; springVel = v; applySheetProgress(p); },
        onDone() { if (!isOpen) cleanupSheet(); }
      });
    };
    if (tocButton && toc) {
      const english = document.documentElement.lang.startsWith('en');
      const headingOf = link => document.getElementById(decodeURIComponent((link.getAttribute('href') || '').slice(1)));
      tocButton.addEventListener('click', () => {
        if (isOpen) { closeSheet(); return; }
        if (!sheet) {
          backdrop = document.createElement('div'); backdrop.className = 'aden-toc-backdrop';
          sheet = document.createElement('section');
          sheet.className = 'aden-toc-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'aden-toc-title');
          sheet.innerHTML = `<header><h2 id="aden-toc-title">${english ? 'Contents' : '目录'}</h2><button type="button" class="aden-toc-close" aria-label="${english ? 'Close contents' : '关闭目录'}"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></header><nav></nav>`;
          const list = toc.cloneNode(true);
          sheet.querySelector('nav').append(list);
          const links = [...list.querySelectorAll('a.nav-link')];
          // The section being read: the last heading above the upper third of the window.
          const current = links.filter(link => (headingOf(link)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight / 3).pop() || links[0];
          current?.setAttribute('aria-current', 'location');
          list.addEventListener('click', event => {
            const link = event.target.closest('a.nav-link');
            if (!link) return;
            event.preventDefault();
            const heading = headingOf(link);
            closeSheet(false);
            if (!heading) return;
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: heading.getBoundingClientRect().top + window.scrollY - 76, behavior: reduce ? 'auto' : 'smooth' });
            heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true });
          });
          sheet.querySelector('.aden-toc-close').addEventListener('click', () => closeSheet());
          backdrop.addEventListener('click', () => closeSheet());
          sheet.addEventListener('keydown', event => {
            if (event.key === 'Escape') { event.stopPropagation(); closeSheet(); return; }
            if (event.key !== 'Tab') return;
            // Keep Tab inside the sheet while it is open.
            const items = [...sheet.querySelectorAll('button, a')], first = items[0], last = items.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
          });
          document.body.append(backdrop, sheet);
          (current || sheet.querySelector('.aden-toc-close')).focus({ preventScroll: true });
          current?.scrollIntoView({ block: 'center' });
        }
        isOpen = true;
        tocButton.setAttribute('aria-expanded', 'true');
        cancelSpring?.();
        cancelSpring = springAnimate({
          from: progress, to: 1, velocity: springVel, response: 0.3, damping: 0.84,
          onUpdate(p, v) { progress = p; springVel = v; applySheetProgress(p); }
        });
      }, { signal });
    }
    return () => { restore?.remove(); dock.classList.remove('is-reading'); popoverObserver?.disconnect(); musicObserver?.disconnect(); cleanupSheet(); };
  });
  // APlayer draws its icon-only buttons without names. Name them in the page language; the play
  // button says "Pause" while playing (APlayer marks the container with aplayer-play / aplayer-pause).
  const APLAYER_NAMES = {
    'volume-down': ['音量', 'Volume'],
    'volume-up': ['音量', 'Volume'],
    order: ['播放顺序', 'Play order'],
    loop: ['循环', 'Loop'],
    menu: ['播放列表', 'Playlist'],
    lrc: ['歌词', 'Lyrics'],
    forward: ['下一首', 'Next track'],
    back: ['上一首', 'Previous track'],
  };
  register('aplayer-names', '#aplayer', (player, scope) => {
    const en = document.documentElement.lang.startsWith('en');
    const name = () => {
      for (const button of player.querySelectorAll('button.aplayer-icon')) {
        const kind = [...button.classList].find(item => item.startsWith('aplayer-icon-'))?.slice('aplayer-icon-'.length);
        const label = kind ? APLAYER_NAMES[kind] : (player.classList.contains('aplayer-play') ? ['暂停', 'Pause'] : ['播放', 'Play']);
        if (label) button.setAttribute('aria-label', en ? label[1] : label[0]);
      }
    };
    const observer = new MutationObserver(name);
    observer.observe(player, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    name();
    return () => observer.disconnect();
  });
  register('comments', '#twikoo-comment', (root, scope) => {
    let started = false;
    const start = async () => {
      if (started || scope.signal.aborted) return;
      started = true;
      try {
        await loadScript('/vendor/twikoo/twikoo.all.min.js');
        if (!scope.signal.aborted && root.isConnected) await window.twikoo.init({ el: '#twikoo-comment', envId: root.dataset.env, region: root.dataset.region || undefined, path: location.pathname });
      } catch {
        if (scope.signal.aborted) return;
        started = false;
        root.replaceChildren();
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = document.documentElement.lang.startsWith('en') ? 'Retry loading comments' : '重新加载评论';
        retry.addEventListener('click', start, { signal: scope.signal });
        root.append(retry);
      }
    };
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { observer.disconnect(); start(); } }, { rootMargin: '300px' });
      observer.observe(root);
      return () => observer.disconnect();
    }
    scope.afterPaint(start);
  });
})();
