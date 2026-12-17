// The room portal on the home page.
//
// 1. On a desktop, starts the room itself behind the page as soon as the page has
//    loaded: /room/ runs in a hidden frame, types its welcome and assembles the room
//    unseen, then stops drawing until it is wanted. Phones, save-data or slow
//    connections and small-memory devices are left alone; they, tablets and desktops
//    that cannot host the room warm its files from /room/warm.json instead.
// 2. Cross-fades slowly through frames of the room's projector show (not under
//    reduced motion, save-data or slow connections).
// 3. A click grows the opening to fill the window. If the room is behind the page, it
//    is shown in place and, when its welcome has finished, stepped into; the address
//    becomes the room's own (/room/...), so Reload and shared links open the room page.
//    Otherwise /room/ opens as a page.
// The inline script after the arch in layouts/index.html hides it before the first
// paint on devices the room would send straight back here.
//
// The hidden room is read through what /room/ exposes on its window: roomLoading
// (the welcome: snapshot.welcomeCompletedAt, welcomeWaiting, ready), benchProof
// (roomReady, entered, frames, renderSuspended26b, which the room's frame loop
// honours), roomSound.recording(), the #room-skip button (steps in once the room is
// ready) and the room's #error line. window.roomParked, set here, pauses the room
// welcome's repaint while it waits, and the room's pages reload themselves when
// Back lands on this page's entry (both in the room build, round 38). If any of
// this is missing, the click opens /room/ as a page, as before.
(() => {
  'use strict';
  const portal = document.querySelector('.room-portal');
  if (!portal || portal.hidden) return;
  const view = portal.querySelector('.portal-view');
  const label = portal.querySelector('.portal-label');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const shortSide = Math.min(screen.width || innerWidth, screen.height || innerHeight);
  const phone = coarse && shortSide < 820;
  const tablet = coarse && !phone;
  const conn = navigator.connection || {};
  const memory = navigator.deviceMemory;
  const lowMemory = typeof memory === 'number' && memory < 4;
  const slowNet = !!conn.saveData || /(^|-)2g$|^3g$/.test(conn.effectiveType || '');
  const framed = window.top !== window;
  // The running room takes one to two gigabytes in this tab, so it is hosted only
  // where the browser reports 8 GB or more (or does not say).
  const hostRoom = !coarse && !slowNet && !framed && !(typeof memory === 'number' && memory < 8) &&
    'inert' in HTMLElement.prototype && typeof history.pushState === 'function';
  // The room sets up its desktop entrance (the rising newspaper) only in a window at
  // least 801 px wide, once, when it loads; a narrower window waits until it is wider.
  const wide = matchMedia('(min-width: 801px)');
  const ROOM = portal.getAttribute('href') || '/room/';
  const HOME = location.pathname;
  const idle = (fn, timeout) => ('requestIdleCallback' in window
    ? requestIdleCallback(fn, { timeout: timeout || 2000 })
    : setTimeout(fn, 300));

  // ---- Warming the cache (where the room is not hosted) ----
  // /room/warm.json lists, in the order the room asks for them, the files the room
  // needs before its desk is usable, in three tiers; low-priority fetches put them in
  // the HTTP cache so /room/ comes up from it.
  const warm = {
    state: 'idle', // idle | running | paused | done | off
    queue: [],
    active: 0,
    limit: 2,
    tier: -1,
    tiers: [],
    aborter: typeof AbortController === 'function' ? new AbortController() : null,
    started: false,
  };
  const signal = warm.aborter ? warm.aborter.signal : undefined;

  const drain = async (response) => {
    if (!response.body || !response.body.getReader) {
      await response.arrayBuffer();
      return;
    }
    const reader = response.body.getReader();
    for (;;) {
      const { done } = await reader.read();
      if (done) return;
    }
  };

  const pump = () => {
    if (warm.state !== 'running') return;
    while (warm.active < warm.limit && warm.queue.length) {
      const item = warm.queue.shift();
      warm.active++;
      const init = { priority: 'low', credentials: 'same-origin', signal };
      // Files without a version in their name are checked against the server, so the
      // cache holds the copy of this deploy rather than one from an earlier visit.
      if (item.r) init.cache = 'no-cache';
      fetch(item.url, init)
        .then((r) => (r.ok ? drain(r) : null))
        .catch(() => null)
        .finally(() => {
          warm.active--;
          if (!warm.queue.length && !warm.active) nextTier();
          else pump();
        });
    }
  };

  let engaged = false;
  const engagedWaiters = [];
  const engage = () => {
    if (engaged) return;
    engaged = true;
    engagedWaiters.splice(0).forEach((fn) => fn());
  };
  ['pointerenter', 'focus', 'touchstart'].forEach((ev) =>
    portal.addEventListener(ev, engage, { passive: true, once: true }));
  // `seconds` counts from page load: a tier waits until the visitor has stayed that
  // long, or reaches for the portal.
  const waitFor = (seconds, fn) => {
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      fn();
    };
    const wait = seconds * 1000 - performance.now();
    if (engaged || wait <= 0) return fire();
    engagedWaiters.push(fire);
    setTimeout(fire, wait);
  };

  const nextTier = () => {
    if (warm.state === 'off') return;
    warm.tier++;
    const tier = warm.tiers[warm.tier];
    // Tablets take the first tier (the room's shell) only.
    if (!tier || (tablet && warm.tier > 0)) {
      warm.state = 'done';
      return;
    }
    const go = () => {
      if (warm.state === 'off') return;
      warm.queue = tier.files.map(([url, bytes, r]) => ({ url, bytes, r }));
      warm.state = document.hidden ? 'paused' : 'running';
      pump();
    };
    if (warm.tier === 0) go();
    else waitFor(tier.after || 0, go);
  };

  const startWarm = () => {
    if (warm.started) return;
    warm.started = true;
    fetch('/room/warm.json', { priority: 'low', cache: 'no-cache', credentials: 'same-origin', signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no manifest'))))
      .then((plan) => {
        if (!plan || !Array.isArray(plan.tiers)) throw new Error('empty manifest');
        warm.tiers = plan.tiers.filter((t) => Array.isArray(t.files) && t.files.length);
        if (!warm.tiers.length) throw new Error('empty manifest');
        nextTier();
      })
      .catch(() => {
        warm.state = 'off';
      });
  };
  const stopWarm = () => {
    warm.state = 'off';
    warm.queue = [];
  };

  document.addEventListener('visibilitychange', () => {
    if (warm.state === 'running' && document.hidden) warm.state = 'paused';
    else if (warm.state === 'paused' && !document.hidden) {
      warm.state = 'running';
      pump();
    }
  });
  addEventListener('pagehide', (e) => {
    if (e.persisted) {
      if (warm.state === 'running') warm.state = 'paused';
      return;
    }
    stopWarm();
    if (warm.aborter) warm.aborter.abort();
  });

  // ---- The room behind the page (desktops) ----
  // none -> booting (loading, typing its welcome) -> waiting (ready, not drawing)
  // -> entering (stepping in under the grown opening) -> shown (on screen)
  // <-> away (behind the page again after Back); or failed (dropped; plain link).
  const room = {
    frame: null, state: 'none', watch: 0, parked: false, muted: false, homeTitle: '', shows: 0,
    byKeyboard: false,
  };
  const inRoom = (path) => path === '/room' || path.indexOf('/room/') === 0;
  const roomWindow = () => {
    try {
      return room.frame ? room.frame.contentWindow : null;
    } catch (e) {
      return null;
    }
  };
  // What the room exposes, or null while the frame holds no room page.
  const peek = () => {
    const w = roomWindow();
    if (!w) return null;
    try {
      if (w.location.href === 'about:blank') return null;
      return {
        w,
        doc: w.document,
        path: w.location.pathname,
        loading: w.roomLoading || null,
        proof: w.benchProof || null,
      };
    } catch (e) {
      return { w, foreign: true };
    }
  };
  // The room could not come up: its runtime or files reported an error, or the page
  // could not fetch its runtime at all (it then writes #error and benchProof never
  // appears).
  const failed = (g) => {
    if (!g || g.foreign) return false;
    if (g.proof) return !!(g.proof.error || g.proof.roomLoadError);
    const err = g.doc.getElementById('error');
    return !!(err && err.textContent);
  };
  const usable = (g) => !!(g && !g.foreign && g.loading && inRoom(g.path) && !failed(g));
  const readyToStepIn = (g) => {
    if (!usable(g)) return false;
    const s = g.loading.snapshot;
    const reading = g.w.earlyReading25;
    return !!(s && s.welcomeCompletedAt && s.welcomeWaiting && s.ready && !s.skipped &&
      !s.entryRequested && g.proof && g.proof.roomReady && !g.proof.entered &&
      !(reading && reading.visible));
  };
  // The room's own animation-frame loops are held while it waits: engines that keep
  // giving a hidden frame its frames would otherwise run them at the display's rate.
  // Held callbacks run on the first frame after the room is wanted again.
  const holdFrames = (w) => {
    if (w.roomHeldFrames) return;
    const request = w.requestAnimationFrame;
    const cancel = w.cancelAnimationFrame;
    const held = new Map();
    let next = -1;
    w.requestAnimationFrame = (fn) => {
      const id = next--;
      held.set(id, fn);
      return id;
    };
    w.cancelAnimationFrame = (id) => {
      if (!held.delete(id)) cancel.call(w, id);
    };
    w.roomHeldFrames = { request, cancel, held };
  };
  const releaseFrames = (w) => {
    const h = w.roomHeldFrames;
    if (!h) return;
    w.roomHeldFrames = null;
    w.requestAnimationFrame = h.request;
    w.cancelAnimationFrame = h.cancel;
    h.held.forEach((fn) => h.request.call(w, fn));
  };
  // A waiting room draws nothing (benchProof.renderSuspended26b), repaints nothing
  // (window.roomParked), takes no animation frames and, where content-visibility
  // works, is not rendered at all.
  const park = (g) => {
    if (!g || g.foreign || !g.proof) return;
    if (!g.proof.renderSuspended26b) {
      g.proof.renderSuspended26b = true;
      room.parked = true;
    }
    if (room.parked) {
      g.w.roomParked = true;
      holdFrames(g.w);
      room.frame.style.contentVisibility = 'hidden';
    }
  };
  const unpark = (g) => {
    if (room.frame) room.frame.style.contentVisibility = '';
    if (g && !g.foreign) {
      g.w.roomParked = false;
      releaseFrames(g.w);
      if (room.parked && g.proof) g.proof.renderSuspended26b = false;
    }
    room.parked = false;
  };

  // Silences the room behind the page: its sound engine and radio through
  // roomSound.recording(true), which keeps the visitor's sound setting, and any talk
  // playing on the projector through the YouTube player's pause command.
  const quiet = (g) => {
    if (!g || g.foreign) return;
    try {
      if (g.w.roomSound && typeof g.w.roomSound.recording === 'function') {
        g.w.roomSound.recording(true);
        room.muted = true;
      }
    } catch (e) {}
    try {
      g.doc.querySelectorAll('iframe').forEach((f) => {
        if (/youtube(-nocookie)?\.com\/embed\//.test(f.src)) {
          f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*');
        }
      });
    } catch (e) {}
  };
  const unquiet = (g) => {
    if (!room.muted) return;
    room.muted = false;
    try {
      g.w.roomSound.recording(false);
    } catch (e) {}
  };

  // Keys stay with the page while the room is behind it. The room focuses its own
  // canvas or newspaper when a move it started finishes, sometimes after Back has hidden
  // it; focus is handed back, to the arch if it was lost.
  const pageFocus = () => {
    if (room.state === 'shown' || room.state === 'entering') return;
    const g = peek();
    try {
      const a = g && !g.foreign && g.doc.activeElement;
      if (a && a !== g.doc.body && a.blur) a.blur();
    } catch (e) {}
    const here = document.activeElement;
    if (here && here !== document.body && here !== room.frame) return;
    // A visitor who came in from the keyboard gets the arch back; anyone else just
    // gets the page (a script focus would draw the arch's focus ring in Safari).
    if (room.byKeyboard) portal.focus({ preventScroll: true });
    else {
      if (here === room.frame) room.frame.blur();
      window.focus();
    }
  };

  const dropRoom = (state) => {
    clearInterval(room.watch);
    if (room.frame) room.frame.remove();
    room.frame = null;
    room.state = state || 'failed';
    room.parked = false;
    room.muted = false;
    delete portal.dataset.room;
  };
  const leaveTo = (href) => {
    location.href = href || '/';
  };

  const mirrorTitle = () => {
    if (room.state !== 'shown') return;
    const g = peek();
    if (g && g.doc && g.doc.title && document.title !== g.doc.title) document.title = g.doc.title;
  };
  // The address bar follows the room's own address while it is on screen.
  const mirror = () => {
    if (room.state !== 'shown') return;
    const g = peek();
    if (!g || g.foreign || !inRoom(g.path)) return;
    const l = g.w.location;
    const here = l.pathname + l.search + l.hash;
    if (location.pathname + location.search + location.hash !== here) {
      history.replaceState({ room: true }, '', here);
    }
    mirrorTitle();
  };

  const watch = () => {
    const g = peek();
    if (!g) return;
    if (g.foreign || !inRoom(g.path)) {
      // The room sent itself somewhere else (one of its own device gates).
      if (room.state === 'shown') leaveTo(g.foreign ? '/' : g.w.location.href);
      else dropRoom();
      return;
    }
    if (failed(g) && room.state !== 'shown') {
      dropRoom();
      return;
    }
    if (room.state === 'booting' && readyToStepIn(g) && (g.proof.frames || []).length >= 30) {
      // The welcome has finished and the room has drawn a moment, so its pictures
      // and programs are on the graphics card. It waits without drawing.
      room.state = 'waiting';
      portal.dataset.room = 'ready';
    }
    if (room.state === 'waiting' || room.state === 'away') park(g);
    // A room left during its welcome can come in later on its own; it stays silent.
    if (room.state === 'away' && !room.muted && g.w.roomSound) quiet(g);
    if (room.state === 'shown') mirror();
  };

  // Each document the frame loads: follow its address, keep its history and focus to
  // itself while it is behind the page, and send anything that leaves the room to the
  // whole window.
  const hook = () => {
    const g = peek();
    if (!g) return;
    if (g.foreign || !inRoom(g.path)) {
      watch();
      return;
    }
    const h = g.w.history;
    const push = h.pushState;
    const replace = h.replaceState;
    if (typeof push === 'function' && typeof replace === 'function') {
      // While the room is not on screen, its own late steps replace its entry rather
      // than add one, so the visitor's Back and Forward stay as they were.
      h.pushState = function () {
        const result = (room.state === 'shown' ? push : replace).apply(this, arguments);
        mirror();
        return result;
      };
      h.replaceState = function () {
        const result = replace.apply(this, arguments);
        mirror();
        return result;
      };
    }
    g.w.addEventListener('popstate', mirror);
    g.w.addEventListener('hashchange', mirror);
    g.w.addEventListener('focus', () => {
      if (room.state !== 'shown' && room.state !== 'entering') setTimeout(pageFocus, 0);
    }, true);
    g.w.addEventListener('room-ready', () => {
      if (room.state === 'away' && !room.muted) quiet(peek());
    });
    const nav = g.w.navigation;
    if (nav && typeof nav.addEventListener === 'function') {
      nav.addEventListener('navigate', (e) => {
        let url;
        try {
          url = new URL(e.destination.url);
        } catch (x) {
          return;
        }
        if (url.origin === location.origin && inRoom(url.pathname)) return;
        if (e.downloadRequest != null || !e.cancelable) return;
        e.preventDefault();
        if (room.state !== 'shown') dropRoom();
        else if (url.origin === location.origin && url.pathname === HOME && !url.search) goHome(url.hash);
        else leaveTo(url.href);
      });
    } else if (!g.doc.querySelector('base')) {
      // Without the Navigation API, plain links at least open in the whole window.
      const base = g.doc.createElement('base');
      base.target = '_top';
      g.doc.head.appendChild(base);
    }
    // Links to this page ("Text version", "Text site"): back to the page in place.
    g.w.addEventListener('click', (e) => {
      if (room.state !== 'shown' || e.defaultPrevented || e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self' && a.target !== '_top')) return;
      let url;
      try {
        url = new URL(a.href);
      } catch (x) {
        return;
      }
      if (url.origin !== location.origin || url.pathname !== HOME || url.search) return;
      e.preventDefault();
      goHome(url.hash);
    });
    try {
      new g.w.MutationObserver(mirrorTitle).observe(g.doc.head, {
        childList: true, characterData: true, subtree: true,
      });
    } catch (e) {}
  };

  const startRoom = () => {
    if (room.frame || room.state === 'failed') return;
    stopWarm();
    const f = document.createElement('iframe');
    f.className = 'room-frame';
    f.title = 'The room';
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    f.inert = true;
    f.addEventListener('load', hook);
    f.src = ROOM;
    document.body.appendChild(f);
    room.frame = f;
    room.state = 'booting';
    portal.dataset.room = 'loading';
    room.watch = setInterval(watch, 500);
  };

  // While the room is on screen, the page behind it takes no focus, clicks or scrolling.
  const pageInert = (on) => {
    Array.prototype.forEach.call(document.body.children, (el) => {
      if (el === room.frame || el.tagName === 'SCRIPT' || el.classList.contains('portal-veil')) return;
      if (on && !el.inert) {
        el.inert = true;
        el.setAttribute('data-room-inert', '');
      } else if (!on && el.hasAttribute('data-room-inert')) {
        el.inert = false;
        el.removeAttribute('data-room-inert');
      }
    });
    document.documentElement.classList.toggle('room-open', on);
  };

  // Keys go to the room; its canvas takes them for walking about (WASD, arrows).
  const focusRoom = () => {
    try {
      room.frame.focus({ preventScroll: true });
      const w = roomWindow();
      w.focus();
      const canvas = w.document.querySelector('canvas[tabindex]');
      if (canvas && w.document.activeElement === w.document.body) canvas.focus({ preventScroll: true });
    } catch (e) {}
  };

  // The click on the arch counts as the visitor's first touch of the room, as the click
  // on the welcome's "come in" did, so the room's sound may start as it comes in.
  const gesture = (g) => {
    try {
      g.w.roomGestureSeen = true;
      g.w.dispatchEvent(new g.w.Event('room-gesture'));
    } catch (e) {}
  };

  // Asks the room to come in from its finished welcome (the welcome's own Enter).
  const stepInNow = (g) => {
    room.state = 'entering';
    unpark(g);
    unquiet(g);
    const enter = g.doc.getElementById('room-skip');
    if (enter) enter.click();
  };

  // Shows the room in place. `veil` is the grown opening, faded out over the room;
  // `stepIn` asks a room that has finished its welcome to come in.
  const showRoom = (veil, stepIn) => {
    const g = peek();
    if (!usable(g)) {
      location.href = ROOM;
      return;
    }
    const f = room.frame;
    const show = ++room.shows;
    room.state = 'shown';
    unpark(g);
    unquiet(g);
    if (g.w.roomGestureSeen) gesture(g);
    f.inert = false;
    f.removeAttribute('aria-hidden');
    f.tabIndex = 0;
    f.classList.add('is-shown');
    pageInert(true);
    if (!room.homeTitle) room.homeTitle = document.title;
    if (!inRoom(location.pathname)) history.pushState({ room: true }, '', ROOM);
    mirror();
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      // Back may have hidden the room again before its frames came.
      if (room.state === 'shown' && room.shows === show) {
        if (stepIn && readyToStepIn(g)) stepInNow(g);
        room.state = 'shown';
        focusRoom();
      }
      if (veil) {
        const done = () => veil.remove();
        veil.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: reduce.matches ? 0 : 300, easing: 'ease-out', fill: 'forwards',
        }).finished.then(done, done);
      }
    };
    // Two of the room's own frames first, so its picture is on screen under the veil.
    try {
      g.w.requestAnimationFrame(() => g.w.requestAnimationFrame(settle));
    } catch (e) {
      settle();
    }
    setTimeout(settle, 250);
  };

  // Back from the room to this page: the room stays behind it, quiet and not drawing.
  const hideRoom = () => {
    if (room.state !== 'shown' && room.state !== 'entering') return;
    const g = peek();
    room.shows++;
    room.state = 'away';
    const f = room.frame;
    f.classList.remove('is-shown');
    f.inert = true;
    f.setAttribute('aria-hidden', 'true');
    f.tabIndex = -1;
    pageInert(false);
    if (room.homeTitle) document.title = room.homeTitle;
    if (g && !g.foreign) {
      park(g);
      quiet(g);
    }
    pageFocus();
    setTimeout(pageFocus, 0);
  };

  // A recording playing on the projector is closed by the room through its own history
  // entry; it is ended here first so the room's later Esc does not undo this page's.
  const endPlayback = (g) => {
    try {
      if (g && !g.foreign && g.doc.documentElement.hasAttribute('data-projection-playback')) {
        g.w.history.replaceState(Object.assign({}, g.w.history.state, { projectionPlayback: null }), '', g.w.location.href);
        g.w.dispatchEvent(new g.w.PopStateEvent('popstate', { state: g.w.history.state }));
      }
    } catch (e) {}
  };

  // The room's "Text version" (this page): back to the page at once, with the room
  // kept behind it, and Back returns to the room.
  const goHome = (hash) => {
    endPlayback(peek());
    hideRoom();
    history.pushState(null, '', HOME + (hash || ''));
  };

  // A room state left on this page's own address (Safari can keep one across a
  // reload) is not a room entry.
  if (!inRoom(location.pathname) && history.state && history.state.room) {
    history.replaceState(null, '', location.href);
  }
  addEventListener('popstate', (e) => {
    const wantRoom = !!(e.state && e.state.room) && inRoom(location.pathname);
    if (!wantRoom) {
      if (room.state === 'shown' || room.state === 'entering') hideRoom();
      return;
    }
    if (room.state === 'shown' || room.state === 'entering') return;
    // A room entry reached in this page: show the room behind it if it is there (also
    // after this page was reloaded), otherwise open the room page at this address.
    if (usable(peek())) showRoom(null, room.state === 'waiting');
    else location.reload();
  });

  // ---- Frames: the projector's current show, seen through the arch ----
  const frames = (portal.dataset.frames || '').split(/\s+/).filter(Boolean);
  let layers = [view];
  let shown = 0;
  let inView = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
    }).observe(portal);
  }
  const loadFrames = () => {
    if (frames.length < 2 || reduce.matches || slowNet) return;
    view.classList.add('portal-frame', 'is-shown');
    view.style.zIndex = '1';
    let before = view;
    layers = [view].concat(frames.slice(1).map((src) => {
      const img = view.cloneNode();
      img.classList.remove('is-shown');
      img.removeAttribute('style');
      img.removeAttribute('fetchpriority'); // only the first frame is the page's largest paint
      img.src = src;
      img.setAttribute('aria-hidden', 'true');
      before.after(img);
      before = img;
      return img;
    }));
    setInterval(() => {
      if (document.hidden || reduce.matches || !inView || room.state === 'shown') return;
      const next = (shown + 1) % layers.length;
      const incoming = layers[next];
      const outgoing = layers[shown];
      if (!incoming.complete || !incoming.naturalWidth) return;
      // The incoming frame fades in above the outgoing one (z-index 2 over 1; the arch's
      // shading and words sit at 3 and 4); once it is opaque, the outgoing frame is taken
      // away underneath it without a transition and the incoming one settles at 1.
      incoming.style.zIndex = '2';
      incoming.classList.add('is-shown');
      shown = next;
      setTimeout(() => {
        outgoing.style.transition = 'none';
        outgoing.classList.remove('is-shown');
        outgoing.style.zIndex = '0';
        void outgoing.offsetWidth;
        outgoing.style.transition = '';
        incoming.style.zIndex = '1';
      }, 1900);
    }, 7000);
  };

  // ---- Depth: the room behind the opening shifts against the pointer ----
  let raf = 0;
  let tx = 0;
  let ty = 0;
  addEventListener('pointermove', (e) => {
    if (reduce.matches || !finePointer.matches) return;
    const r = portal.getBoundingClientRect();
    const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
    const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
    tx = -dx * 6;
    ty = -dy * 5;
    if (!raf) {
      raf = requestAnimationFrame(() => {
        raf = 0;
        portal.style.setProperty('--px', tx.toFixed(1) + 'px');
        portal.style.setProperty('--py', ty.toFixed(1) + 'px');
      });
    }
  }, { passive: true });

  // ---- Step through ----
  portal.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // One step through at a time.
    if (document.querySelector('.portal-veil') || room.state === 'entering' || room.state === 'shown') {
      e.preventDefault();
      return;
    }
    // No new background fetches compete with the room from here on.
    stopWarm();
    room.byKeyboard = e.detail === 0;
    const g = room.frame ? peek() : null;
    const behind = usable(g);
    const stepIn = behind && readyToStepIn(g);
    if (behind) gesture(g);
    if (reduce.matches || !portal.animate) {
      if (!behind) return;
      e.preventDefault();
      if (!stepIn) {
        showRoom(null, false);
        return;
      }
      // Under reduced motion the room comes in at once, unseen, and is shown once in.
      stepInNow(g);
      let revealed = false;
      const reveal = () => {
        if (revealed) return;
        revealed = true;
        showRoom(null, false);
      };
      g.w.addEventListener('room-established', reveal, { once: true });
      setTimeout(reveal, 700);
      return;
    }
    e.preventDefault();
    // A room that has finished its welcome starts coming in now, unseen, so the opening
    // dissolves into the room already on its way in rather than into the welcome.
    if (stepIn) stepInNow(g);
    const href = portal.href;
    const r = portal.getBoundingClientRect();
    const picture = layers[shown] || view;
    const s = picture.getBoundingClientRect();
    const W = innerWidth;
    const H = innerHeight;
    const veil = document.createElement('div');
    veil.className = 'portal-veil';
    const img = document.createElement('img');
    img.alt = '';
    img.src = picture.currentSrc || picture.src;
    img.style.cssText = `position:absolute;left:${s.left}px;top:${s.top}px;width:${s.width}px;height:${s.height}px;object-fit:cover;object-position:${getComputedStyle(picture).objectPosition};max-width:none`;
    // The arch's floor shading and its words leave gently instead of vanishing.
    const floor = document.createElement('div');
    floor.className = 'portal-veil-floor';
    floor.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;right:auto;bottom:auto;border-radius:${getComputedStyle(portal).borderRadius}`;
    const words = label ? label.cloneNode(true) : null;
    if (words) {
      const lr = label.getBoundingClientRect();
      const ls = getComputedStyle(label);
      // Keep the words exactly as they look under the pointer while they fade.
      words.style.cssText = `position:absolute;left:${lr.left}px;top:${lr.top}px;width:${lr.width}px;right:auto;bottom:auto;color:${ls.color};letter-spacing:${ls.letterSpacing};transition:none`;
    }
    veil.append(img, floor);
    if (words) veil.append(words);
    document.body.appendChild(veil);
    // The opening and the picture grow on the same curve: the opening from the arch to
    // the window, the picture from its place behind the arch to the same overscan around
    // the window, so the picture always covers the opening.
    const corner = getComputedStyle(portal).borderTopLeftRadius.split(' ');
    const toPx = (v, ref) => (/%$/.test(v) ? (parseFloat(v) / 100) * ref : parseFloat(v)) || 0;
    const rx = toPx(corner[0], r.width);
    const ry = toPx(corner[1] || corner[0], r.height);
    const ox = (s.width - r.width) / 2 / r.width;
    const oy = (s.height - r.height) / 2 / r.height;
    const timing = { duration: 760, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' };
    let left = false;
    const go = () => {
      if (left) return;
      left = true;
      if (behind && room.frame) showRoom(veil, false);
      else location.href = href;
    };
    veil.animate([
      { clipPath: `inset(${r.top}px ${W - r.right}px ${H - r.bottom}px ${r.left}px round ${rx}px ${rx}px 6px 6px / ${ry}px ${ry}px 6px 6px)` },
      { clipPath: 'inset(0px 0px 0px 0px round 0px 0px 0px 0px / 0px 0px 0px 0px)' },
    ], timing);
    const fadeOut = { duration: 260, easing: 'ease-out', fill: 'forwards' };
    floor.animate([{ opacity: 1 }, { opacity: 0 }], fadeOut);
    if (words) words.animate([{ opacity: 1 }, { opacity: 0 }], fadeOut);
    img.animate([
      { left: s.left + 'px', top: s.top + 'px', width: s.width + 'px', height: s.height + 'px', filter: 'brightness(1)' },
      { left: -ox * W + 'px', top: -oy * H + 'px', width: W * (1 + 2 * ox) + 'px', height: H * (1 + 2 * oy) + 'px', filter: 'brightness(0.3)' },
    ], timing).finished.then(go, go);
    setTimeout(go, 950);
  });

  // The page may be kept for Back, with the room as it was; the browser frees it under
  // memory pressure. Take a leftover veil down as the page is put away and again when
  // it comes back, unless the room is on screen.
  const dropVeil = () => document.querySelectorAll('.portal-veil').forEach((n) => n.remove());
  addEventListener('pagehide', (e) => { if (e.persisted && room.state !== 'shown') dropVeil(); });
  addEventListener('pageshow', (e) => { if (e.persisted && room.state !== 'shown') dropVeil(); });

  // ---- Start ----
  const whenRoomy = (fn) => {
    const ok = () => !document.hidden && wide.matches;
    if (ok()) return fn();
    const check = () => {
      if (!ok()) return;
      document.removeEventListener('visibilitychange', check);
      wide.removeEventListener('change', check);
      fn();
    };
    document.addEventListener('visibilitychange', check);
    wide.addEventListener('change', check);
  };
  const begin = () => {
    idle(() => {
      if (hostRoom) {
        // Too narrow for the room for now: warm its files meanwhile.
        if (!wide.matches) startWarm();
        whenRoomy(startRoom);
      } else if (!framed && !phone && !slowNet && !lowMemory) startWarm();
      loadFrames();
    }, 1500);
  };
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', begin, { once: true });
  } else if (document.readyState === 'complete') {
    begin();
  } else {
    addEventListener('load', begin, { once: true });
  }
})();
