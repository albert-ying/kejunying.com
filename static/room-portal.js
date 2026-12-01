// The room portal on the home page.
//
// 1. Loads the room in the background. /room/warm.json (written by the room build)
//    lists, in the order the room asks for them, the files the room needs before its
//    desk is usable, in three tiers. Low-priority fetches put them in the browser's
//    HTTP cache, so when the visitor steps through, the room comes up from cache.
//    Skipped on phones, on save-data or slow connections and on small-memory devices.
// 2. Shows what the room is doing: the view behind the arch brightens as the room
//    loads, and cycles through the frames the projector is showing (slowly, and not
//    at all under reduced motion).
// 3. Hides itself on devices the room would send straight back to this page.
// 4. A click grows the opening to fill the window, then opens /room/.
(() => {
  'use strict';
  const portal = document.querySelector('.room-portal');
  if (!portal) return;
  const view = portal.querySelector('.portal-view');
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

  // ---- Light: --lit runs 0..1 and drives brightness in CSS ----
  let lit = 1;
  const setLit = (v) => {
    lit = Math.max(0, Math.min(1, v));
    portal.style.setProperty('--lit', lit.toFixed(3));
  };

  // ---- Would the room accept this device? Mirrors the gates in room/index.html ----
  const hasWebGL2 = () => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (!gl) return false;
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  };
  const phoneMarker = () => {
    try {
      return /^(started|fallback)$/.test(sessionStorage.getItem('room.phoneBoot35') || '');
    } catch (e) {
      return false;
    }
  };
  const roomRefuses = () => {
    if (!hasWebGL2()) return true;
    if (phone && (conn.saveData || lowMemory || phoneMarker())) return true;
    return false;
  };

  // ---- Background loading ----
  const warm = {
    state: 'idle', // idle | running | paused | done | off
    queue: [],
    total: 0,
    loaded: 0,
    active: 0,
    limit: 2,
    tier: -1,
    tiers: [],
    aborter: typeof AbortController === 'function' ? new AbortController() : null,
    started: false,
  };
  const progress = () => (warm.total ? warm.loaded / warm.total : 1);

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
      const init = { priority: 'low', credentials: 'same-origin' };
      if (warm.aborter) init.signal = warm.aborter.signal;
      // Files without a version in their name are checked against the server, so the
      // cache holds the copy of this deploy rather than one from an earlier visit.
      if (item.r) init.cache = 'no-cache';
      fetch(item.url, init)
        .then((r) => (r.ok ? drain(r) : null))
        .catch(() => null)
        .finally(() => {
          warm.active--;
          warm.loaded += item.bytes;
          setLit(0.78 + 0.22 * progress());
          if (!warm.queue.length && !warm.active) nextTier();
          else pump();
        });
    }
  };

  const nextTier = () => {
    if (warm.state === 'off') return;
    warm.tier++;
    const tier = warm.tiers[warm.tier];
    if (!tier || (tablet && warm.tier > 0)) {
      warm.state = 'done';
      setLit(1);
      portal.dataset.room = 'ready';
      return;
    }
    // Later tiers wait until the visitor has stayed a while or reached for the portal.
    const go = () => {
      if (warm.state === 'off') return;
      warm.queue = tier.files.map(([url, bytes, r]) => ({ url, bytes, r }));
      warm.state = document.hidden ? 'paused' : 'running';
      pump();
    };
    if (warm.tier === 0) go();
    else waitFor(tier.after || 0, go);
  };

  let engaged = false;
  const engagedWaiters = [];
  const engage = () => {
    if (engaged) return;
    engaged = true;
    engagedWaiters.splice(0).forEach((fn) => fn());
  };
  const waitFor = (seconds, fn) => {
    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      fn();
    };
    // `seconds` counts from page load: a tier waits until the visitor has stayed that long.
    const wait = seconds * 1000 - performance.now();
    if (engaged || wait <= 0) return fire();
    engagedWaiters.push(fire);
    setTimeout(fire, wait);
  };
  ['pointerenter', 'focus', 'touchstart'].forEach((ev) =>
    portal.addEventListener(ev, engage, { passive: true, once: true }));

  const startWarm = () => {
    if (warm.started) return;
    warm.started = true;
    fetch('/room/warm.json', { priority: 'low', cache: 'no-cache', credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no manifest'))))
      .then((plan) => {
        if (!plan || !Array.isArray(plan.tiers) || !plan.tiers.length) throw new Error('empty manifest');
        warm.tiers = plan.tiers.filter((t) => Array.isArray(t.files) && t.files.length);
        const counted = tablet ? warm.tiers.slice(0, 1) : warm.tiers;
        warm.total = counted.reduce((n, t) => n + t.files.reduce((m, f) => m + (f[1] || 0), 0), 0);
        portal.dataset.room = 'loading';
        setLit(0.78);
        nextTier();
      })
      .catch(() => {
        warm.state = 'off';
        setLit(1);
      });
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
    warm.state = 'off';
    if (warm.aborter) warm.aborter.abort();
  });

  // ---- Frames: the projector's current show, seen through the arch ----
  const frames = (portal.dataset.frames || '').split(/\s+/).filter(Boolean);
  let frameTimer = 0;
  let frameIndex = 0;
  let layers = [view];
  const loadFrames = () => {
    if (frames.length < 2 || reduce.matches) return;
    layers = [view].concat(frames.slice(1).map((src) => {
      const img = view.cloneNode();
      img.removeAttribute('fetchpriority');
      img.src = src;
      img.classList.add('portal-frame');
      img.setAttribute('aria-hidden', 'true');
      portal.insertBefore(img, view.nextSibling);
      return img;
    }));
    const tick = () => {
      if (document.hidden || reduce.matches || !inView) return;
      const next = (frameIndex + 1) % layers.length;
      if (!layers[next].complete) return;
      layers.forEach((l, i) => l.classList.toggle('is-shown', i === next));
      frameIndex = next;
    };
    frameTimer = setInterval(tick, 7000);
  };
  let inView = true;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries.some((e) => e.isIntersecting);
    }).observe(portal);
  }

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
    if (reduce.matches || !portal.animate) return;
    e.preventDefault();
    const href = portal.href;
    const r = portal.getBoundingClientRect();
    const shown = layers[frameIndex] || view;
    const W = innerWidth;
    const H = innerHeight;
    const veil = document.createElement('div');
    veil.className = 'portal-veil';
    const img = document.createElement('img');
    img.alt = '';
    img.src = shown.currentSrc || shown.src;
    // Start exactly where the visible picture sits inside the arch.
    const s = shown.getBoundingClientRect();
    img.style.cssText = `position:absolute;left:${s.left}px;top:${s.top}px;width:${s.width}px;height:${s.height}px;object-fit:cover;object-position:${getComputedStyle(shown).objectPosition};max-width:none`;
    veil.appendChild(img);
    document.body.appendChild(veil);
    // The opening and the picture grow on the same curve: the opening from the arch to
    // the window, the picture from its place behind the arch to the same overscan around
    // the window, so the picture always covers the opening.
    // Top corners of the arch in px (CSS gives them in % of the arch's own box).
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
    img.animate([
      { left: s.left + 'px', top: s.top + 'px', width: s.width + 'px', height: s.height + 'px', filter: 'brightness(1)' },
      { left: -ox * W + 'px', top: -oy * H + 'px', width: W * (1 + 2 * ox) + 'px', height: H * (1 + 2 * oy) + 'px', filter: 'brightness(0.3)' },
    ], timing).finished.then(go, go);
    setTimeout(go, 1100);
  });
  // Back from the room restores this page from the cache: take the veil down.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    document.querySelectorAll('.portal-veil').forEach((n) => n.remove());
    if (warm.state === 'paused' && !document.hidden) {
      warm.state = 'running';
      pump();
    }
  });

  // ---- Start ----
  const begin = () => {
    idle(() => {
      if (roomRefuses()) {
        portal.hidden = true;
        portal.closest('.hero-section')?.classList.remove('has-portal');
        return;
      }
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
