/* Shared presentation layer; native selects retain their form and application semantics. */
(() => {
  'use strict';
  const SELECT = 'select:not([multiple]):not([data-native-picker])';
  const mounted = new Map();
  let sequence = 0, scheduled = false, open = null;
  const optionNodes = state => Array.from(state.list.children);
  const enabled = (s, i) => {
    const option = s.options[i];
    return option && !option.hidden && !option.disabled && !option.closest('optgroup[disabled],optgroup[hidden]');
  };
  function labelText(n) {
    if (!n || n.nodeType === 1 && n.matches('select,.hub-picker')) return '';
    return n.nodeType === 3 ? n.textContent : Array.from(n.childNodes).map(labelText).join('');
  }
  function refresh(state) {
    const {s, wrap, trigger, list} = state;
    const option = s.selectedOptions[0];
    const text = option ? option.label : '';
    if (trigger.textContent !== text) trigger.textContent = text;
    const names = s.labels?.length ? Array.from(s.labels) :
      s.previousElementSibling?.matches('label') ? [s.previousElementSibling] : [];
    const description = s.getAttribute('aria-describedby');
    if (description) trigger.setAttribute('aria-describedby', description);
    else trigger.removeAttribute('aria-describedby');
    const by = s.getAttribute('aria-labelledby');
    const label = s.getAttribute('aria-label') || names.map(labelText).join(' ').trim() || s.title;
    if (by) trigger.setAttribute('aria-labelledby', by);
    else trigger.removeAttribute('aria-labelledby');
    if (label) trigger.setAttribute('aria-label', label);
    else trigger.removeAttribute('aria-label');
    if (by) list.setAttribute('aria-labelledby',by);
    else list.removeAttribute('aria-labelledby');
    if (label) list.setAttribute('aria-label',label);
    else list.removeAttribute('aria-label');
    const disabled = s.matches(':disabled');
    trigger.setAttribute('aria-disabled', String(disabled));
    trigger.tabIndex = disabled ? -1 : state.oldTab !== null ? Number(state.oldTab) : 0;
    if (s.required) trigger.setAttribute('aria-required', 'true');
    else trigger.removeAttribute('aria-required');
    const hidden = s.hidden || state.oldAria === 'true' || getComputedStyle(s).display === 'none' || getComputedStyle(s).visibility === 'hidden';
    wrap.hidden = hidden;
    if (open === state) {
      if (hidden || disabled || !wrap.getClientRects().length) close(state);
      else if (state.paintedSelected !== s.selectedIndex) fill(state, s.selectedIndex);
    }
  }
  function close(state) {
    if (open !== state) return;
    open = null;
    state.list.hidden = true;
    state.trigger.setAttribute('aria-expanded', 'false');
    state.trigger.removeAttribute('aria-activedescendant');
  }
  function highlight(state, i, scroll = true) {
    const {list, trigger} = state;
    state.active = i;
    let target;
    for (const row of optionNodes(state)) {
      const active = +row.dataset.index === i;
      row.classList.toggle('is-active', active);
      if (active) target = row;
    }
    if (!target) {
      trigger.removeAttribute('aria-activedescendant');
      return;
    }
    trigger.setAttribute('aria-activedescendant', target.id);
    if (scroll) {
      const y = target.offsetTop;
      if (y < list.scrollTop) list.scrollTop = y;
      else if (y + target.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = y + target.offsetHeight - list.clientHeight;
    }
  }
  function fill(state, i) {
    const {s, list, trigger} = state;
    state.paintedSelected = s.selectedIndex;
    list.replaceChildren();
    for (const [index, opt] of Array.from(s.options).entries()) {
      if (opt.hidden || opt.closest('optgroup[hidden]')) continue;
      const row = document.createElement('div');
      row.id = list.id + '-' + index;
      row.dataset.index = index;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', String(index === s.selectedIndex));
      if (!enabled(s, index)) row.setAttribute('aria-disabled', 'true');
      row.textContent = opt.label;
      list.append(row);
    }
    trigger.setAttribute('aria-expanded', 'true');
    const target = enabled(s, i) ? i : Array.from(s.options).findIndex((_, j) => enabled(s, j));
    place(trigger,list);
    highlight(state, target);
  }
  // Keep the beginning of an opened control above the Hub's fixed navigation.
  // Catalogs can live inside auto-height, same-origin frames, so each viewport
  // has its own usable bottom edge. Scroll only the view that hides the content.
  function reveal(anchor, panel, height, stillOpen) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!stillOpen() || !anchor.isConnected || !panel.getClientRects().length) return;
      let view = window, offset = 0;
      while (view) {
        const doc = view.document;
        const viewport = view.visualViewport;
        const top = viewport?.offsetTop ?? 0;
        let bottom = top + (viewport?.height ?? view.innerHeight);
        const nav = doc.querySelector('.at-nav');
        if (nav?.getClientRects().length && view.getComputedStyle(nav).position === 'fixed') {
          bottom = Math.min(bottom, nav.getBoundingClientRect().top);
        }
        const lead = anchor.getBoundingClientRect();
        const rect = panel.getBoundingClientRect();
        const desiredBottom = rect.top + offset + Math.min(rect.height, height);
        const over = Math.ceil(desiredBottom - bottom + 8);
        const available = Math.max(0, doc.scrollingElement.scrollHeight - doc.scrollingElement.clientHeight - view.scrollY);
        const keepAnchor = Math.max(0, Math.floor(lead.top + offset - top - 8));
        const delta = Math.min(over, keepAnchor, available);
        if (delta > 1) {
          view.scrollBy({top:delta, behavior:view.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
          break;
        }
        // A nested catalog usually cannot scroll on its own. Continue in the
        // parent document, or stop at an inaccessible frame boundary.
        try {
          const frame = view.frameElement;
          if (!frame) break;
          offset += frame.getBoundingClientRect().top + frame.clientTop;
          view = view.parent;
        } catch {break;}
      }
    }));
  }
  // The list overlays the calculator rather than changing document height.
  let custom = null, positionFrame = 0;
  function place(anchor, panel) {
    const parent = panel.offsetParent;
    if (!parent || !anchor.getClientRects().length) return;
    let view = window, offset = 0, top = 0, bottom = Infinity;
    while (view) {
      const vv = view.visualViewport, y = vv?.offsetTop ?? 0;
      let edge = y + (vv?.height ?? view.innerHeight);
      const nav = view.document.querySelector('.at-nav');
      if (nav?.getClientRects().length && view.getComputedStyle(nav).position === 'fixed')
        edge = Math.min(edge, nav.getBoundingClientRect().top);
      top = Math.max(top, y - offset);
      bottom = Math.min(bottom, edge - offset);
      try {
        const frame = view.frameElement;
        if (!frame || frame.ownerDocument.defaultView !== view.parent) break;
        offset += frame.getBoundingClientRect().top + frame.clientTop;
        view = view.parent;
      } catch { break; }
    }
    const a = anchor.getBoundingClientRect(), p = parent.getBoundingClientRect();
    const gap = 5, end = Math.floor(bottom - a.bottom - gap - 5);
    const start = Math.floor(a.top - top - gap - 5);
    const desired = Math.min(280, Math.round((bottom-top)*.4), panel.scrollHeight + 2);
    const above = end < desired && start > end;
    panel.style.setProperty('--hub-list-max', Math.max(1, Math.min(280, Math.round((bottom-top)*.4), above ? start : end))+'px');
    panel.style.top = (above ? a.top-gap-panel.offsetHeight : a.bottom+gap)-p.top-parent.clientTop+parent.scrollTop+'px';
  }
  function positionOpen() {
    if (positionFrame) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = 0;
      if (open) place(open.trigger,open.list);
      if (custom) {
        if (!custom.panel.isConnected || custom.panel.hidden) custom = null;
        else place(custom.anchor,custom.panel);
      }
    });
  }
  function watchViewport() {
    let view=window;
    while (view) {
      const viewport=view.visualViewport;
      view.addEventListener('scroll',positionOpen,{passive:true,signal:viewportWatch.signal});
      view.addEventListener('resize',positionOpen,{passive:true,signal:viewportWatch.signal});
      viewport?.addEventListener('resize',positionOpen,{passive:true,signal:viewportWatch.signal});
      try { if (!view.frameElement) break; view = view.parent; } catch {break;}
    }
  }
  let viewportWatch=new AbortController();
  watchViewport();
  window.addEventListener('pagehide',()=>viewportWatch.abort());
  window.addEventListener('pageshow',()=>{
    if (viewportWatch.signal.aborted) {viewportWatch=new AbortController();watchViewport();}
  });
  window.HubReveal = Object.freeze({
    opened(event, anchor, panel, dismiss) {
      if (!event?.isTrusted || !anchor || !panel) return;
      custom = {anchor,panel,dismiss};
      place(anchor,panel);
    }
  });
  function dismissCustom(entry, reason) {
    if (custom !== entry) return;
    custom = null;
    if (entry.panel.isConnected && !entry.panel.hidden) entry.dismiss(reason);
  }
  document.addEventListener('click', event => {
    const entry = custom;
    if (!entry?.dismiss || !event.isTrusted || entry.anchor.contains(event.target) || entry.panel.contains(event.target)) return;
    // Let the outside control use the click before a dismissal redraws its document.
    setTimeout(() => dismissCustom(entry, 'outside'), 0);
  }, true);
  document.addEventListener('keydown', event => {
    const entry = custom;
    if (event.key !== 'Escape' || event.defaultPrevented || !entry?.dismiss || !entry.panel.isConnected || entry.panel.hidden) return;
    event.preventDefault();
    dismissCustom(entry, 'escape');
  });
  document.addEventListener('click', e => {
    if (!e.isTrusted || e.defaultPrevented) return;
    const summary = e.target.closest?.('summary');
    const box = summary?.parentElement;
    if (!box?.matches('details') || box.open || summary !== box.querySelector(':scope > summary')) return;
    // Estimate only the first part under the summary, not the full long body.
    reveal(summary, box, summary.offsetHeight + 128, () => box.open);
  });
  function show(state) {
    refresh(state);
    if (state.wrap.hidden || state.s.matches(':disabled')) return;
    if (open) close(open);
    open = state;
    state.list.hidden = false;
    fill(state, state.s.selectedIndex);

  }
  function choose(state, i) {
    const {s, trigger} = state;
    if (!enabled(s, i) || s.matches(':disabled')) return;
    close(state);
    if (s.selectedIndex === i) return;
    const picks = trigger.closest('.art-plan-pair');
    const pos = picks && Array.from(picks.querySelectorAll('.hub-picker-trigger')).indexOf(trigger);
    const focused = document.activeElement === trigger;
    s.selectedIndex = i;
    trigger.removeAttribute('aria-invalid');
    s.dispatchEvent(new Event('input', {bubbles: true}));
    s.dispatchEvent(new Event('change', {bubbles: true}));
    if (s.isConnected) refresh(state);
    // The artifact planner replaces its stage controls after committing a change.
    if (focused && picks && !trigger.isConnected) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) document.querySelectorAll('.art-plan-pair .hub-picker-trigger')[pos]?.focus({preventScroll:true});
      });
    }
  }
  function keyboard(e, state) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key;
    if (key === 'Escape' && open === state) {
      e.preventDefault(); e.stopPropagation(); close(state); return;
    }
    if (key === 'Tab') {close(state); return;}
    if (key === ' ' || key === 'Enter') {
      e.preventDefault();
      if (open === state) choose(state, state.active);
      else show(state);
      return;
    }
    const movement = ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key);
    const typeahead = key.length === 1;
    if (!movement && !typeahead) return;
    e.preventDefault();
    if (open !== state) show(state);
    if (open !== state) return;
    const opts = Array.from(state.s.options);
    const allowed = opts.map((_, i) => i).filter(i => enabled(state.s, i));
    if (!allowed.length) return;
    const at = allowed.indexOf(state.active);
    if (movement) {
      const i = key === 'Home' ? 0 : key === 'End' ? allowed.length - 1 :
        Math.max(0, Math.min(allowed.length - 1, at + (key === 'ArrowDown' ? 1 : -1)));
      highlight(state, allowed[i]);
    } else {
      const now = Date.now();
      state.typed = (now - (state.lastType || 0) < 600 ? state.typed : '') + key.toLocaleLowerCase();
      state.lastType = now;
      const rotated = [...allowed.slice(at + 1), ...allowed.slice(0, at + 1)];
      const match = rotated.find(i => opts[i].label.trim().toLocaleLowerCase().startsWith(state.typed));
      if (match !== undefined) highlight(state, match);
    }
  }
  function mount(s) {
    if (mounted.has(s) || !s.matches(SELECT) || s.size > 1 || s.getAttribute('aria-hidden') === 'true') return;
    const wrap = document.createElement('div'), trigger = document.createElement('div'), list = document.createElement('div');
    const state = {s, wrap, trigger, list, oldTab:s.getAttribute('tabindex'), oldAria:s.getAttribute('aria-hidden')};
    wrap.className = 'hub-picker';
    trigger.className = 'hub-picker-trigger';
    list.className = 'hub-picker-list';
    list.id = 'hub-picker-options-' + ++sequence;
    list.hidden = true;
    list.setAttribute('role','listbox');
    trigger.setAttribute('role','combobox');
    trigger.setAttribute('aria-haspopup','listbox');
    trigger.setAttribute('aria-expanded','false');
    trigger.setAttribute('aria-controls',list.id);
    wrap.append(trigger, list);
    s.after(wrap);
    mounted.set(s, state);
    s.classList.add('hub-picker-source');
    s.tabIndex = -1;
    s.setAttribute('aria-hidden', 'true');
    for (const property of ['value', 'selectedIndex']) {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, property);
      if (Object.hasOwn(s, property) || !descriptor?.set) continue;
      Object.defineProperty(s, property, {configurable:true, get:descriptor.get, set(v) {
        descriptor.set.call(this,v); schedule();
      }});
    }
    trigger.addEventListener('click', e => {
      e.preventDefault();
      trigger.focus({preventScroll:true});
      if (open === state) close(state); else show(state);
    });
    trigger.addEventListener('keydown', e => keyboard(e,state));
    list.addEventListener('pointerdown', e => {
      // Keep focus when a mouse clicks an option; do not block touch scrolling.
      if (e.pointerType === 'mouse') e.preventDefault();
    });
    list.addEventListener('click', e => {
      const row = e.target.closest('[data-index]');
      if (row) {e.preventDefault(); choose(state, +row.dataset.index);}
    });
    s.addEventListener('invalid', () => {
      trigger.setAttribute('aria-invalid','true');
      requestAnimationFrame(() => {
        if (document.activeElement === s || document.activeElement === document.body) trigger.focus();
      });
    });
    s.addEventListener('focus', () => {if (!wrap.hidden) trigger.focus({preventScroll:true});});
    refresh(state);
  }
  function sync() {
    scheduled = false;
    for (const [s,state] of mounted) {
      if (!s.isConnected) {
        close(state);
        state.wrap.remove();
        mounted.delete(s);
      } else refresh(state);
    }
    document.querySelectorAll(SELECT).forEach(mount);
  }
  function schedule() {
    if (!scheduled) {scheduled = true; requestAnimationFrame(sync);}
  }
  document.addEventListener('pointerdown', e => {
    if (open && !open.wrap.contains(e.target)) close(open);
  }, true);
  document.addEventListener('click', e => {
    const label = e.target.closest?.('label');
    const state = label && mounted.get(label.control);
    if (state && !state.wrap.contains(e.target) && !state.wrap.hidden && !/^(A|INPUT|BUTTON)$/.test(e.target.tagName)) {
      e.preventDefault();
      state.trigger.focus({preventScroll:true});
      show(state);
    }
  });
  document.addEventListener('focusin', e => {
    if (open && !open.wrap.contains(e.target)) close(open);
  });
  document.addEventListener('change', schedule);
  document.addEventListener('reset', () => setTimeout(schedule, 0));
  // Ignore mutations from the presentation layer itself; option/label/section mutations still sync.
  new MutationObserver(records => {
    const active = open;
    if (active && records.some(({target}) => active.s.contains(target))) {
      refresh(active);
      if (active === open) fill(active, active.active);
    }
    if (records.some(({target}) => !(target.nodeType === 1 ? target : target.parentElement)?.closest('.hub-picker'))) schedule();
  }).observe(document.documentElement,{childList:true, subtree:true, characterData:true, attributes:true,
    attributeFilter:['disabled','hidden','selected','label','value','class','style','aria-label','aria-labelledby','aria-describedby','required']});
  sync();
})();
