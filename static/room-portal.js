// The room portal on the home page.
//
// 1. Loads the room in the background. /room/warm.json (written by the room build)
//    lists, in the order the room asks for them, the files the room needs before its
//    desk is usable, in three tiers. Low-priority fetches put them in the browser's
//    HTTP cache, so when the visitor steps through, the room comes up from cache.
//    Skipped on phones, on save-data or slow connections and on small-memory devices.
// 2. Cross-fades slowly through frames of the room's projector show (not under
//    reduced motion, save-data or slow connections).
// 3. A click grows the opening to fill the window, then opens /room/.
// The inline script after the arch in layouts/index.html hides it before the first
// paint on devices the room would send straight back here.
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
  const lowMemory = typeof navigator.deviceMemory === 'number' && navigator.deviceMemory < 4;
  const slowNet = !!conn.saveData || /(^|-)2g$|^3g$/.test(conn.effectiveType || '');
  const idle = (fn, timeout) => ('requestIdleCallback' in window
    ? requestIdleCallback(fn, { timeout: timeout || 2000 })
    : setTimeout(fn, 300));

  // ---- Background loading ----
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
    if (!tier || (tablet && warm.tier > 0)) {
      warm.state = 'done';
      portal.dataset.room = 'ready';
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
        portal.dataset.room = 'loading';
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
      img.src = src;
      img.setAttribute('aria-hidden', 'true');
      before.after(img);
      before = img;
      return img;
    }));
    setInterval(() => {
      if (document.hidden || reduce.matches || !inView) return;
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
    // No new background fetches compete with the room page from here on.
    stopWarm();
    if (reduce.matches || !portal.animate) return;
    e.preventDefault();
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
      location.href = href;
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
  // The page may be kept for Back: take the veil down as it is put away, and again
  // when it comes back.
  const dropVeil = () => document.querySelectorAll('.portal-veil').forEach((n) => n.remove());
  addEventListener('pagehide', (e) => { if (e.persisted) dropVeil(); });
  addEventListener('pageshow', (e) => { if (e.persisted) dropVeil(); });

  // ---- Start ----
  const begin = () => {
    idle(() => {
      if (!phone && !slowNet && !lowMemory) startWarm();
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
