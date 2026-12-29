// Native links keep navigation, context menus and keyboard activation.
(() => {
  'use strict';
  const { register, spring } = window.AdenSite;
  const mounted = new WeakSet();
  function segments(track, signal) {
    if (!track || mounted.has(track) || !window.ResizeObserver) return;
    const items = [...track.querySelectorAll('a,button')];
    const find = () => items.find(a=>a.matches('[aria-current=page],[aria-selected=true],[aria-pressed=true]'));
    let selected = find();
    if (!items.length) return;
    mounted.add(track);
    track.classList.add('mi-segments');
    selected ||= items[0];
    const thumb = document.createElement('i');
    thumb.className = 'mi-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    track.prepend(thumb);
    let x, width, stop, active;
    const move = (item, snap = false) => {
      if (!snap && active === item) return;
      active = item;
      stop?.();
      const start = x, w = width, left = item.offsetLeft, end = item.offsetWidth;
      const paint = (pos, size) => {
        x = pos; width = size;
        thumb.style.transform = 'translateX('+pos+'px)';
        thumb.style.width = size+'px';
      };
      if (snap || start == null) return paint(left,end);
      stop = spring({onUpdate:t=>paint(start+(left-start)*t,w+(end-w)*t)});
    };
    const reset = () => {
      if (!signal.aborted) move(items.find(a => a.matches(':focus-visible')) || selected);
    };
    for (const item of items) {
      item.dataset.mi = 'segment';
      item.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse') move(item)}, {signal});
      item.addEventListener('focus',()=>move(item),{signal});
      item.addEventListener('pointerdown',()=>move(item),{signal});
    }
    track.addEventListener('pointerleave',reset,{signal});
    track.addEventListener('pointercancel',reset,{signal});
    track.addEventListener('focusout',()=>queueMicrotask(reset),{signal});
    const resize = new ResizeObserver(()=>move(active || selected,true));
    items.forEach(item=>resize.observe(item));
    const changes = new MutationObserver(()=>{
      selected = find() || selected;
      move(selected);
    });
    changes.observe(track,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-selected','aria-pressed','hidden']});
    move(selected,true);
    signal.addEventListener('abort',()=>{mounted.delete(track);stop?.();resize.disconnect();changes.disconnect();thumb.remove()},{once:true});
  }
  for (const selector of ['.aden-language-switch','.wt-views','.aden-daily-views']) {
    register('mi'+selector,selector,(el,{signal})=>{
      el.classList.add('mi-segments');
      segments(el,signal);
    });
  }
  // The range picker is inserted asynchronously after the data arrives.
  register('mi-ranges','.aden-home-data',(root,{signal})=>{
    const attach = ()=>{
      const track=root.querySelector('.fx-trend-ranges');
      if(!track || !track.children.length) return;
      observer.disconnect();
      track.classList.add('mi-segments');
      segments(track,signal);
    };
    const observer=new MutationObserver(attach);
    observer.observe(root,{childList:true});
    attach();
    return ()=>observer.disconnect();
  });
  // Auto-mount generic segmented controls (.mi-segments or [data-mi-segments]) on any page,
  // including multiple tracks on one page and asynchronously inserted tracks.
  register('mi-segments','.page-container',(page,{signal})=>{
    const query = '.mi-segments, [data-mi-segments]';
    const attach = node => {
      const host = node.closest?.(query);
      if (host) segments(host, signal);
      if (node.querySelectorAll) {
        for (const track of node.querySelectorAll(query)) segments(track, signal);
      }
    };
    attach(page);
    if (typeof MutationObserver !== 'function') return;
    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) attach(node);
        }
      }
    });
    observer.observe(page, { childList: true, subtree: true });
    return () => observer.disconnect();
  });
  let held;
  const release = () => {held?.classList.remove('mi-down');held=null};
  document.addEventListener('keydown', e=>{
    if(e.repeat || !['Enter',' '].includes(e.key) || !e.target.matches?.('button,[role=button],a[href],summary') || (e.key===' ' && e.target.matches('a'))) return;
    release();
    held=e.target;
    held.classList.add('mi-down');
  });
  document.addEventListener('keyup',release);
  window.addEventListener('blur',release);

  register('mi-dock','.right-side-tools-container',(dock,{signal})=>{
    const settings = dock.querySelector('.toggle-tools-list');
    const panel = dock.querySelector('.hidden-tools-list');
    const progress = dock.querySelector('.tool-scroll-to-top');
    if (!settings || !panel || !progress) return;
    const visibleButtons = () => [...panel.querySelectorAll('[role=button]')].filter(item => item.offsetWidth && !item.matches('[aria-disabled=true]'));
    panel.classList.add('mi-tray');
    const update = () => {
      const value = parseInt(progress.querySelector('.percent')?.textContent, 10) || 0;
      progress.style.setProperty('--read', Math.min(100,Math.max(0,value))+'%');
    };
    const observer = new MutationObserver(update);
    observer.observe(progress,{childList:true,subtree:true,characterData:true});
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    update();
    // Expand with Up. Cursor keys follow the two-column layout.
    dock.addEventListener('keydown',e=>{
      if(e.target===settings && e.key==='ArrowUp') {
        e.preventDefault();
        if(!panel.classList.contains('show')) settings.click();
        visibleButtons()[0]?.focus({preventScroll:true});
        return;
      }
      if (!panel.contains(e.target)) return;
      const buttons = visibleButtons();
      const i = buttons.indexOf(e.target);
      if(i<0) return;
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2}[e.key];
      if(step){
        e.preventDefault();
        buttons[(i+step+buttons.length)%buttons.length].focus({preventScroll:true});
      }
    },{signal});
  });
})();
