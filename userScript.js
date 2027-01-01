/* 7Movies TV — a TizenBrew module that opens 7movies.mn inside TizenBrew.
   Two ways to control the page with the TV remote:
     - Selection mode (default): arrow keys move a highlight from one link/button to the next,
       OK opens it — like a normal TV app (Netflix/YouTube). No cursor needed.
     - Pointer mode: arrow keys move an on-screen cursor (press Red to toggle).
   Plus an on-screen address bar (CH up), home (CH down) and an ad/pop-up blocker.
   ES5 only (works on older Tizen Chromium too). Ad-block approach adapted from FZ-Labz/tv-browser (MIT). */
(function () {
  'use strict';
  if (window.__sevenMoviesTv) return;
  window.__sevenMoviesTv = true;

  var HOME = 'https://7movies.mn/';
  var SEARCH = 'https://www.google.com/search?q=';
  var TOP = window.top === window;
  var ui = {};

  /* ---------- Ad blocking ---------- */

  // Hosts of common ad, pop-under and tracking networks. A host matches itself and its subdomains.
  var AD_HOSTS = [
    'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com',
    'pagead2.googlesyndication.com', 'googletagservices.com', 'amazon-adsystem.com', 'adnxs.com',
    'taboola.com', 'outbrain.com', 'criteo.com', 'criteo.net', 'pubmatic.com', 'rubiconproject.com',
    'openx.net', 'adform.net', 'smartadserver.com', 'casalemedia.com', 'yieldmo.com', 'media.net',
    'moatads.com', 'adsrvr.org', 'bidswitch.net', 'sharethrough.com', 'teads.tv', 'zedo.com',
    'revcontent.com', 'mgid.com', 'popads.net', 'popcash.net', 'propellerads.com', 'propellerclick.com',
    'adsterra.com', 'adsterratech.com', 'exoclick.com', 'exosrv.com', 'juicyads.com', 'onclickads.net',
    'onclckmn.com', 'hilltopads.net', 'hilltopads.com', 'a-ads.com', 'adcash.com', 'clickadu.com',
    'trafficjunky.net', 'trafficstars.com', 'adspyglass.com', 'popmyads.com', 'admaven.com',
    'ad-maven.com', 'richpush.co', 'pushame.com', 'monetag.com', 'galaksion.com', 'clickaine.com',
    'bidvertiser.com', 'infolinks.com', 'adsco.re', 'yllix.com', 'adskeeper.com', 'adskeeper.co.uk',
    'realsrv.com', 'tsyndicate.com', 'magsrv.com', 'acint.net', 'highperformanceformat.com',
    'profitablegatecpm.com', 'effectivecpmnetwork.com', 'effectiveratecpm.com', 'highcpmgate.com',
    'scorecardresearch.com', 'quantserve.com', 'zergnet.com', 'adition.com', 'serving-sys.com',
    'unrulymedia.com', 'spotxchange.com', 'springserve.com'
  ];

  var blocked = 0;

  function hostOf(url) {
    if (!url) return '';
    try { return new URL(String(url), location.href).hostname.toLowerCase(); } catch (e) { return ''; }
  }

  function isAdUrl(url) {
    var host = hostOf(url);
    if (!host) return false;
    for (var i = 0; i < AD_HOSTS.length; i++) {
      var d = AD_HOSTS[i];
      if (host === d || host.slice(-d.length - 1) === '.' + d) return true;
    }
    return false;
  }

  function noteBlocked(what, url) {
    blocked++;
    try { console.info('[7movies-tv] blocked ' + what + ': ' + url); } catch (e) {}
    if (TOP) {
      if (ui.count) ui.count.textContent = blocked;
    } else {
      try { window.top.postMessage({ sevenMoviesBlocked: 1 }, '*'); } catch (e) {}
    }
  }

  // Scripts and frames from ad hosts never load.
  function guardElement(el) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName;
    if (tag !== 'SCRIPT' && tag !== 'IFRAME' && tag !== 'IMG' && tag !== 'LINK' && tag !== 'EMBED' && tag !== 'OBJECT') return false;
    var src = el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('data') || '';
    if (!isAdUrl(src)) return false;
    if (tag === 'SCRIPT') el.type = 'javascript/blocked';
    el.removeAttribute('src');
    noteBlocked(tag.toLowerCase(), src);
    return true;
  }

  function patchInsert(proto, name) {
    var original = proto[name];
    if (!original) return;
    proto[name] = function () {
      for (var i = 0; i < arguments.length; i++) {
        var node = arguments[i];
        if (node && node.nodeType === 1 && guardElement(node)) {
          // Insert a harmless placeholder so callers that expect a return value do not fail.
          return node;
        }
      }
      return original.apply(this, arguments);
    };
  }
  patchInsert(Node.prototype, 'appendChild');
  patchInsert(Node.prototype, 'insertBefore');
  patchInsert(Node.prototype, 'replaceChild');
  if (window.Element) {
    patchInsert(Element.prototype, 'append');
    patchInsert(Element.prototype, 'prepend');
    patchInsert(Element.prototype, 'before');
    patchInsert(Element.prototype, 'after');
  }

  function patchSrc(Ctor) {
    if (!Ctor) return;
    var desc = Object.getOwnPropertyDescriptor(Ctor.prototype, 'src');
    if (!desc || !desc.set) return;
    Object.defineProperty(Ctor.prototype, 'src', {
      configurable: true, enumerable: desc.enumerable,
      get: desc.get,
      set: function (value) {
        if (isAdUrl(value)) { noteBlocked('src', value); return; }
        desc.set.call(this, value);
      }
    });
  }
  patchSrc(window.HTMLScriptElement);
  patchSrc(window.HTMLIFrameElement);
  patchSrc(window.HTMLImageElement);

  var setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    var n = String(name).toLowerCase();
    if ((n === 'src' || n === 'href' || n === 'data') && /^(SCRIPT|IFRAME|IMG|EMBED|OBJECT)$/.test(this.tagName) && isAdUrl(value)) {
      noteBlocked(this.tagName.toLowerCase(), value);
      return;
    }
    return setAttribute.apply(this, arguments);
  };

  if (window.fetch) {
    var realFetch = window.fetch;
    window.fetch = function (input) {
      var url = input && input.url ? input.url : input;
      if (isAdUrl(url)) { noteBlocked('fetch', url); return Promise.reject(new TypeError('Blocked by 7Movies TV')); }
      return realFetch.apply(this, arguments);
    };
  }
  var xhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    if (isAdUrl(url)) { noteBlocked('xhr', url); arguments[1] = 'about:blank'; }
    return xhrOpen.apply(this, arguments);
  };
  if (navigator.sendBeacon) {
    var beacon = navigator.sendBeacon;
    navigator.sendBeacon = function (url) {
      if (isAdUrl(url)) { noteBlocked('beacon', url); return true; }
      return beacon.apply(navigator, arguments);
    };
  }

  // A TV has no tabs, so window.open is only ever a pop-up or pop-under. Our own UI never calls it.
  var fakeWindow = {
    closed: true, opener: null, location: { href: '' },
    focus: function () {}, blur: function () {}, close: function () {}, postMessage: function () {},
    document: { write: function () {}, writeln: function () {}, close: function () {}, open: function () {} }
  };
  window.open = function (url) { noteBlocked('pop-up', url || '(blank)'); return fakeWindow; };

  // Parser-inserted ad scripts and frames: neutralise them.
  // Work is batched once per animation frame. A flat subtree observer on a busy
  // Next.js site calls back on every DOM change, and scanning each node right away
  // makes the page feel sluggish on a TV, so nodes are queued and scanned in
  // small slices instead (max 80 nodes per frame).
  var pendingScan = [];
  var scanScheduled = false;
  var seenNodes = typeof WeakSet === 'function' ? new WeakSet() : null;

  function scanAdded(node) {
    if (!node || node.nodeType !== 1) return;
    if (seenNodes) {
      if (seenNodes.has(node)) return;
      seenNodes.add(node);
    }
    if (guardElement(node) && node.parentNode) { node.parentNode.removeChild(node); return; }
    if (!node.querySelectorAll) return;
    var inner = node.querySelectorAll('script[src],iframe[src],img[src],embed[src],object[data]');
    for (var k = 0; k < inner.length; k++) {
      if (guardElement(inner[k]) && inner[k].parentNode) inner[k].parentNode.removeChild(inner[k]);
    }
  }

  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(flushScan);
  }

  function flushScan() {
    scanScheduled = false;
    var batch = pendingScan;
    pendingScan = [];
    var limit = Math.min(batch.length, 80);
    for (var i = 0; i < limit; i++) scanAdded(batch[i]);
    if (batch.length > limit) {
      for (var j = limit; j < batch.length; j++) pendingScan.push(batch[j]);
      scheduleScan();
    }
  }

  var scanObserver = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        if (added[j].nodeType === 1) pendingScan.push(added[j]);
      }
    }
    if (pendingScan.length) scheduleScan();
  });
  scanObserver.observe(document, { childList: true, subtree: true });

  // Element hiding for common ad slots, like a content blocker's generic cosmetic rules.
  var HIDE = [
    'ins.adsbygoogle', '[id^="google_ads_"]', '[id^="div-gpt-ad"]', '[id^="taboola-"]', '.OUTBRAIN',
    '.trc_related_container', 'iframe[src*="doubleclick.net"]', 'iframe[id^="google_ads_iframe"]',
    'a[href*="doubleclick.net"]', 'a[href*="popads.net"]', 'a[href*="propellerads.com"]',
    'a[href*="adsterra.com"]', 'a[href*="exoclick.com"]', '.adsbox', '.ad-banner', '.ad-container',
    '.ad-slot', '.ad-wrapper', '.adunit', '.advert', '.advertisement', '.sponsored-ad',
    '[data-ad-slot]', '[data-ad-unit]', '[aria-label="Advertisement"]', '#ad-banner', '#ad_banner'
  ];
  function injectHideStyle() {
    var style = document.createElement('style');
    style.textContent = HIDE.join(',\n') + ' { display: none !important; }';
    (document.head || document.documentElement).appendChild(style);
  }
  if (document.documentElement) injectHideStyle();
  else document.addEventListener('DOMContentLoaded', injectHideStyle);

  // Highlight ring for the item currently selected with the arrow keys.
  // The ring is drawn with a class (not only :focus) so it also appears on player
  // buttons that are plain divs and cannot take real keyboard focus. The outline is
  // drawn inside the box (negative offset) so clipped player panels cannot cut it off.
  function injectFocusStyle() {
    var style = document.createElement('style');
    style.textContent = 'a:focus, button:focus, input:focus, select:focus, textarea:focus, [tabindex]:focus, [role="button"]:focus, [role="link"]:focus, [role="tab"]:focus, [role="menuitem"]:focus, [role="option"]:focus, video:focus {' +
      ' outline: 4px solid #e50914 !important; outline-offset: 3px !important; box-shadow: 0 0 0 6px rgba(229,9,20,.35) !important; border-radius: 6px; }' +
      ' .sevenmovies-hot {' +
      ' outline: 4px solid #e50914 !important; outline-offset: -4px !important; box-shadow: inset 0 0 0 6px rgba(229,9,20,.35) !important; border-radius: 4px !important; }' +
      ' iframe.sevenmovies-hot, frame.sevenmovies-hot, iframe:focus {' +
      ' outline: 4px solid #e50914 !important; outline-offset: -4px !important; border-radius: 0; }';
    (document.head || document.documentElement).appendChild(style);
  }
  if (document.documentElement) injectFocusStyle();
  else document.addEventListener('DOMContentLoaded', injectFocusStyle);

  // 7movies' watch page (/movie/<id>/watch) sizes its player with modern CSS (100dvh,
  // aspect-ratio, inset). The TV's browser (Tizen 5.5, old Chromium) does not understand
  // those, so the player box collapsed to a ~100px-tall strip and only filled the screen
  // after pressing the player's own Fullscreen button. These fallbacks are wrapped in
  // @supports so browsers that do understand the modern units keep the site's own layout.
  function injectPlayerLayoutFallback() {
    if (!TOP) return;
    if (document.getElementById('sevenmovies-layout-fallback')) return;
    var host = document.head || document.documentElement;
    if (!host) return;
    var style = document.createElement('style');
    style.id = 'sevenmovies-layout-fallback';
    style.textContent =
      '@supports not (aspect-ratio: 1 / 1) {' +
        // Any 16:9 player box that relied on aspect-ratio: hold it open with padding instead.
        '.unified-player-frame{height:0 !important;padding-top:56.25% !important;}' +
        '.unified-player-frame>iframe{position:absolute !important;top:0 !important;left:0 !important;width:100% !important;height:100% !important;}' +
        // Watch page player: the site wants it at 100dvh (whole screen). 100vh is the old-browser equivalent.
        '.wp-stage .unified-watch-player .unified-player-frame,.unified-watch-player .unified-player-frame{height:100vh !important;min-height:0 !important;max-height:none !important;padding-top:0 !important;}' +
        '.unified-watch-player{min-height:100vh !important;}' +
        // Full-viewport ("player-fills") mode used when the player itself asks for fullscreen.
        'html.player-fills .unified-watch-player .unified-player-frame{position:fixed !important;top:0 !important;right:0 !important;bottom:0 !important;left:0 !important;width:auto !important;height:100vh !important;max-height:none !important;padding-top:0 !important;border-radius:0 !important;}' +
        // The site positions both with inset:0; give them the four sides explicitly.
        '.unified-watch-player .unified-watch-overlays{top:0 !important;right:0 !important;bottom:0 !important;left:0 !important;}' +
        '.unified-player-frame>.unified-download-error{top:0 !important;right:0 !important;bottom:0 !important;left:0 !important;}' +
      '}';
    host.appendChild(style);
  }
  if (document.head || document.documentElement) injectPlayerLayoutFallback();
  else document.addEventListener('DOMContentLoaded', injectPlayerLayoutFallback);

  // Links that would open a new tab open here instead; links to ad hosts go nowhere.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (isAdUrl(a.href)) { e.preventDefault(); e.stopImmediatePropagation(); noteBlocked('link', a.href); return; }
    if (a.target && a.target !== '_self' && /^https?:/.test(a.href)) { e.preventDefault(); location.href = a.href; }
  }, true);

  /* ---------- Remote keys ---------- */

  var KEY = {
    LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, OK: 13, BACK: 10009, BACK_ALT: 8, ESC: 27,
    CH_UP: 427, CH_DOWN: 428, PLAY_PAUSE: 10252, PLAY: 415, PAUSE: 19, RED: 403, GREEN: 404,
    REW: 412, FF: 417
  };

  function editing() {
    var a = document.activeElement;
    if (!a) return false;
    var tag = a.tagName;
    return tag === 'TEXTAREA' || a.isContentEditable || (tag === 'INPUT' && !/^(button|submit|checkbox|radio|range|color|file|image|reset)$/i.test(a.type));
  }

  function togglePlayback() {
    var videos = document.querySelectorAll('video');
    for (var i = 0; i < videos.length; i++) {
      var v = videos[i];
      try {
        if (v.readyState > 0 || v.currentSrc) {
          if (v.paused) v.play(); else v.pause();
          return true;
        }
      } catch (e) {}
    }
    return false;
  }

  /* ---------- Seeking helpers (work in the page and inside the player frame) ---------- */

  var SEEK_SELECTOR = '[role="slider"], #progressTrack, [class*="progress-track" i], [class*="progressTrack" i], [class*="progress-bar" i], [class*="progressBar" i], [class*="seek-bar" i], [class*="seekbar" i], [class*="seek-track" i], [class*="seekTrack" i], [class*="scrubber" i], [class*="timeline" i]';
  var scrubState = null;

  function notify(text) {
    if (TOP) { if (ui.toast) toast(text); }
    else { try { window.top.postMessage({ sevenToast: text }, '*'); } catch (e) {} }
  }

  // Seek on-screen display. It lives in the top window so it stays visible in fullscreen
  // (7movies' player makes the page fullscreen, not the frame); frames ask for it by message.
  function sendOsd(info) {
    if (TOP) { showSeekOsd(info); return; }
    try { window.top.postMessage({ sevenOsd: info }, '*'); } catch (e) {}
  }

  function showSeekOsd(info) {
    if (!TOP) return;
    buildUI();
    if (!ui.seek) return;
    clearTimeout(ui.osdTimer);
    if (!info) { ui.seek.style.display = 'none'; return; }
    var ratio = Math.max(0, Math.min(1, info.ratio || 0));
    var base = Math.max(0, Math.min(1, info.base == null ? ratio : info.base));
    ui.seekTitle.textContent = info.title || 'Jump to';
    ui.seekTime.textContent = timeText(info.time || 0) + '  /  ' + timeText(info.duration || 0);
    ui.seekBase.style.width = (base * 100) + '%';
    ui.seekFill.style.width = (ratio * 100) + '%';
    ui.seekHint.textContent = info.hint || 'Left/Right: aim   OK: jump   Back: cancel';
    ui.seek.style.display = 'block';
    if (info.transient) {
      ui.osdTimer = setTimeout(function () { if (ui.seek) ui.seek.style.display = 'none'; }, info.transient);
    }
  }

  function broadcastToFrames(msg) {
    var frames = document.querySelectorAll('iframe, frame');
    for (var i = 0; i < frames.length; i++) {
      try { if (frames[i].contentWindow) frames[i].contentWindow.postMessage(msg, '*'); } catch (e) {}
    }
  }

  function findVideo() {
    var vids = document.querySelectorAll('video');
    var best = null, bestArea = 0;
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      var r = v.getBoundingClientRect();
      var area = r.width * r.height;
      if (area > bestArea && isVisible(v)) { best = v; bestArea = area; }
    }
    return best;
  }

  function seekInFrame(delta) {
    var v = findVideo();
    if (!v) return false;
    if (!isFinite(v.duration) || v.duration <= 0) { notify('Video not ready yet'); return true; }
    var t = Math.max(0, Math.min(v.duration - 0.5, (v.currentTime || 0) + delta));
    try { v.currentTime = t; } catch (e) {}
    sendOsd({
      title: (delta >= 0 ? 'Forward ' : 'Back ') + Math.abs(Math.round(delta)) + ' s',
      ratio: t / v.duration, base: t / v.duration, time: t, duration: v.duration,
      hint: 'On the timeline, Left/Right aims at any exact point', transient: 1600
    });
    return true;
  }

  function seekAnywhere(delta) {
    if (seekInFrame(delta)) return true;
    if (TOP) broadcastToFrames({ sevenSeek: delta });
    else { try { window.top.postMessage({ sevenCmd: 'seek', delta: delta }, '*'); } catch (e) {} }
    return false;
  }

  function timeText(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return (h > 0 ? h + ':' + p(m) : m) + ':' + p(s);
  }

  function isNativeRange(el) {
    return !!el && el.tagName === 'INPUT' && String(el.type || '').toLowerCase() === 'range';
  }

  function isScrubTrack(el) {
    if (!el || el.nodeType !== 1 || isNativeRange(el) || isFrame(el)) return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.tagName === 'BUTTON' || el.tagName === 'A') return false;
    var role = String(el.getAttribute('role') || '').toLowerCase();
    var idc = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
    if (role !== 'slider' && !/progress-?track|progresstrack|progress-?bar|progressbar|seek-?bar|seekbar|seek-?track|seektrack|scrubber|timeline/.test(idc)) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 2 || r.height > 160) return false;
    if (el.querySelector && el.querySelector('button, a[href], input, select, textarea')) return false;
    return true;
  }

  function adjustRange(el, dir) {
    var min = parseFloat(el.min); if (isNaN(min)) min = 0;
    var max = parseFloat(el.max); if (isNaN(max)) max = 100;
    var step = parseFloat(el.step); if (isNaN(step) || step <= 0) step = 1;
    var v = parseFloat(el.value); if (isNaN(v)) v = min;
    v = Math.max(min, Math.min(max, v + dir * step));
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    notify(String(Math.round(v * 100) / 100));
  }

  function pointerLike(el, type, x, y, extra) {
    var init = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0 };
    if (extra) for (var key in extra) if (extra.hasOwnProperty(key)) init[key] = extra[key];
    var ev;
    try {
      ev = (window.PointerEvent && type.indexOf('pointer') === 0) ? new PointerEvent(type, init) : new MouseEvent(type, init);
    } catch (e) { ev = new MouseEvent(type, init); }
    el.dispatchEvent(ev);
  }

  function scrubPoint(el, ratio) {
    var r = el.getBoundingClientRect();
    return { x: r.left + Math.max(0.005, Math.min(0.995, ratio)) * r.width, y: r.top + r.height / 2 };
  }

  // The timeline (progress bar) currently showing in this document: the one being scrubbed,
  // the one highlighted, or the widest visible timeline on the page.
  function findScrubTrack(includeHidden) {
    if (scrubState && scrubState.el && scrubState.el.isConnected) return scrubState.el;
    if (virtualEl && isScrubTrack(virtualEl) && virtualEl.isConnected) return virtualEl;
    var nodes = document.querySelectorAll(SEEK_SELECTOR);
    var best = null, bestW = 0;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (ui.root && ui.root.contains(n)) continue;
      if (!isScrubTrack(n)) continue;
      if (!includeHidden && !isVisible(n)) continue;
      var r = n.getBoundingClientRect();
      if (r.width > bestW) { best = n; bestW = r.width; }
    }
    return best;
  }

  // "Jump mode": our own big on-screen jump box is open. It does not depend on the player's
  // own tiny controls at all — the video element in this frame is seeked directly.
  // Left/Right = 2%, Rewind/Fast-Forward = 10 s, OK = jump there, Back = close the box.
  var jumpMode = false;

  // Move the pending seek position (step is a fraction of the whole movie, e.g. 0.02 = 2%)
  // and show the player's own preview plus our OSD with the target time.
  function adjustScrub(el, step) {
    var v = findVideo();
    if (!v || !isFinite(v.duration) || v.duration <= 0) { notify('Video not ready yet'); return; }
    if (el && (!scrubState || scrubState.el !== el)) scrubState = null;
    if (!scrubState) {
      var start = Math.max(0, Math.min(1, (v.currentTime || 0) / v.duration));
      scrubState = { el: el || null, ratio: start, base: start };
    }
    jumpMode = true;
    if (step) scrubState.ratio = Math.max(0, Math.min(1, scrubState.ratio + step));
    var track = el || scrubState.el;
    if (track && track.isConnected) {
      var pt = scrubPoint(track, scrubState.ratio);
      pointerLike(track, 'pointermove', pt.x, pt.y, { pointerId: 1, pointerType: 'mouse', isPrimary: true });
    }
    sendOsd({
      title: 'JUMP TO', ratio: scrubState.ratio, base: scrubState.base,
      time: scrubState.ratio * v.duration, duration: v.duration,
      hint: 'Left/Right: 2%    Rewind/Fast-Forward: 10 s    OK: jump    Back: close'
    });
  }

  function cancelScrub() {
    jumpMode = false;
    if (!scrubState) { sendOsd(null); return; }
    scrubState = null;
    sendOsd(null);
    wake();
  }

  function commitScrub(el) {
    var v = findVideo();
    if (!v || !isFinite(v.duration) || v.duration <= 0) { notify('Video not ready yet'); return; }
    if (!scrubState) { notify('Press Left/Right to pick a point, then OK to jump'); return; }
    var ratio = scrubState.ratio;
    var target = ratio * v.duration;
    var track = el || scrubState.el;
    if (track && track.isConnected) {
      var pt = scrubPoint(track, ratio);
      var savedCapture = track.setPointerCapture;
      try { track.setPointerCapture = function () {}; } catch (e) {}
      pointerLike(track, 'pointermove', pt.x, pt.y, { pointerId: 1, pointerType: 'mouse', isPrimary: true });
      pointerLike(track, 'pointerdown', pt.x, pt.y, { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 1 });
      pointerLike(track, 'pointerup', pt.x, pt.y, { pointerId: 1, pointerType: 'mouse', isPrimary: true });
      try {
        if (savedCapture) track.setPointerCapture = savedCapture; else delete track.setPointerCapture;
      } catch (e) {}
    }
    // The player's own handlers normally seek on pointerup; set the time directly as well.
    try { v.currentTime = target; } catch (e) {}
    scrubState = null;
    jumpMode = false;
    sendOsd({
      title: 'JUMPED TO', ratio: ratio, base: ratio, time: target, duration: v.duration,
      hint: 'Green button: jump again    Down: player buttons', transient: 1800
    });
    wake();
  }

  // Open the jump box at the current playback position (press OK on the player area, or Green).
  function openJumpMode(quiet) {
    var v = findVideo();
    if (!v || !isFinite(v.duration) || v.duration <= 0) {
      if (!quiet) notify('Video not ready yet - press OK on the player area again in a second');
      return false;
    }
    if (!jumpMode || !scrubState) {
      var track = findScrubTrack(true);
      var start = Math.max(0, Math.min(1, (v.currentTime || 0) / v.duration));
      scrubState = { el: track || null, ratio: start, base: start };
      jumpMode = true;
      adjustScrub(scrubState.el, 0);
    }
    var vis = findScrubTrack(false);
    if (vis) focusEl(vis);
    return true;
  }

  // Left/Right while the highlight is on a slider or timeline: aim along it instead of moving away.
  function handleHorizontal(dir) {
    var sign = dir === 'right' ? 1 : -1;
    var track = null;
    if (scrubState && scrubState.el && scrubState.el.isConnected) track = scrubState.el;
    else if (virtualEl && isScrubTrack(virtualEl) && virtualEl.isConnected) track = virtualEl;
    if (track) {
      var tv = findVideo();
      if (tv && isFinite(tv.duration) && tv.duration > 0) {
        wake();
        adjustScrub(track, sign * 0.02);
        return true;
      }
      // Video length is not known yet: let Left/Right move off the timeline normally.
      return false;
    }
    var cur = currentElement();
    if (cur && isNativeRange(cur.el)) { adjustRange(cur.el, sign); return true; }
    if (cur && cur.el.tagName === 'VIDEO') { seekInFrame(sign * 10); return true; }
    // Inside the player with nothing highlighted yet: Left/Right seek ±10 s straight away.
    if (!TOP && !cur) { wake(); seekInFrame(sign * 10); return true; }
    return false;
  }

  /* ---------- Selection mode (arrow-key highlight navigation) ---------- */

  // <video>/<audio> are deliberately not selectable: a native video element covers the
  // whole player, steals Left/Right (they seek instead of moving) and makes the highlight
  // vanish. Player buttons, the timeline and the Jump box do the job instead.
  var SELECTOR = 'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex], [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], summary, [onclick], iframe[src], frame[src]';
  var lastFocus = null;
  var lastHovered = null;
  // The element currently wearing the red ring. It is tracked separately from
  // document.activeElement because player controls are often plain <div>s that cannot
  // take real focus at all.
  var hotEl = null;
  // Last known rectangle of the highlight. Used to find the same button again when the
  // player re-renders its control bar and replaces the DOM node under the highlight.
  var lastRect = null;
  // Identity (id / aria-label / data-attribute / text) of the highlighted control, used to
  // find it again after the player replaces its DOM nodes.
  var lastSig = null;
  // Floating box (popup / menu / settings panel) that contains the highlight, if any. While
  // the highlight is inside one, arrows stay inside it instead of wandering off to controls
  // sitting behind or beside the popup.
  var lastScope = null;
  // Screen box of that popup, so a re-rendered popup (a brand-new node at the same spot)
  // can still be recognised as the same one.
  var lastScopeBox = null;
  var focusGen = 0;
  // Element that opened a site dialog (Download / Trailer etc.); Back restores the ring to it
  // once the dialog is closed.
  var modalReturnEl = null;

  function rememberScope(sc) {
    lastScope = sc || null;
    lastScopeBox = null;
    if (lastScope && lastScope.getBoundingClientRect) {
      try {
        var sr = lastScope.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0) lastScopeBox = { left: sr.left, top: sr.top, right: sr.right, bottom: sr.bottom };
      } catch (e) {}
    }
  }

  function nearScopeBox(r, b) {
    if (!r || !b) return false;
    return Math.abs(r.left - b.left) < 120 && Math.abs(r.right - b.right) < 120 && Math.abs(r.top - b.top) < 120;
  }
  // An <iframe> (e.g. the video player) is highlighted "virtually": we draw the ring on it
  // without moving keyboard focus inside, so arrow keys can still walk past it. OK enters it.
  var virtualEl = null;
  var topReturnEl = null;
  var frameHintShown = false;
  var lastActivity = 0;
  var wakeFlip = 0;

  // Wake up hover-driven controls (like a video player's auto-hiding control bar) by
  // dispatching a synthetic mouse move with changing coordinates. The point is near the
  // middle of the video (away from buttons and the timeline) so it shows the controls
  // without triggering a button's tooltip or hover menu.
  function wake() {
    try {
      wakeFlip = wakeFlip ? 0 : 1;
      var w = window.innerWidth || 640, h = window.innerHeight || 360;
      var x = Math.round(w * 0.5) + (wakeFlip ? 2 : -2), y = Math.round(h * 0.42);
      var target = (document.elementFromPoint && document.elementFromPoint(x, y)) || document.body || document.documentElement;
      if (!target) return;
      var init = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, movementX: wakeFlip ? 2 : -2, movementY: 0 };
      target.dispatchEvent(new MouseEvent('mousemove', init));
    } catch (e) {}
  }

  function isFrame(el) {
    return !!el && (el.tagName === 'IFRAME' || el.tagName === 'FRAME');
  }

  // A player frame that covers the whole viewport and therefore "contains" the site's
  // overlay buttons (server switcher, etc.) drawn on top of it.
  function fillsViewport(el, r) {
    if (!isFrame(el) || !r) return false;
    // Use the layout viewport (excludes the scrollbar): the watch page has a small vertical
    // scrollbar, so getBoundingClientRect().right is documentElement.clientWidth, not innerWidth.
    var de = document.documentElement || {};
    var vw = de.clientWidth || window.innerWidth || 0, vh = de.clientHeight || window.innerHeight || 0;
    return vw > 0 && vh > 0 && r.left <= 2 && r.top <= 2 && r.right >= vw - 2 && r.bottom >= vh - 2;
  }

  // Site dialogs on the normal page (Download "Pick a quality", Trailer player, ...) are
  // navigation scopes too: while the ring is inside one, arrows stay inside it and Back
  // closes it instead of leaving the page.
  var MODAL_SEL = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';

  function modalOf(el) {
    var node = el;
    while (node && node.nodeType === 1) {
      try { if (node.matches && node.matches(MODAL_SEL)) return node; } catch (e) {}
      node = node.parentElement;
    }
    return null;
  }

  function visibleModal() {
    if (!TOP) return null;
    var nodes;
    try { nodes = document.querySelectorAll(MODAL_SEL); } catch (e) { return null; }
    for (var i = 0; i < nodes.length; i++) {
      var m = nodes[i];
      if (ui.root && ui.root.contains(m)) continue;
      if (!m.isConnected) continue;
      var r = m.getBoundingClientRect();
      if (r.width < 80 || r.height < 40) continue;
      var st;
      try { st = getComputedStyle(m); } catch (e2) { continue; }
      if (!st || st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) < 0.05) continue;
      return m;
    }
    return null;
  }

  // Computed styles are cached for the duration of one collect() pass: on the TV's older
  // Chromium every getComputedStyle call is costly and an element's ancestors would
  // otherwise be measured again and again.
  var styleCache = null;
  function styleOf(node) {
    if (!node) return null;
    if (styleCache) {
      var hit = styleCache.get(node);
      if (hit) return hit;
    }
    var st;
    try { st = getComputedStyle(node); } catch (e) { return null; }
    if (styleCache) { try { styleCache.set(node, st); } catch (e) {} }
    return st;
  }

  // The part of the element's box that is actually on screen inside the player frame:
  // intersected with the viewport and every clipping ancestor (hidden / clip / auto / scroll).
  // Returns null when the element is hidden or only a tiny sliver is visible and no scroll
  // container can bring it back. Items parked outside a scrollable list (e.g. rows further
  // up in a settings panel) keep their full box, so arrow keys can still step onto them and
  // focusEl's scrollIntoView reveals them; partially clipped items (a row half under the
  // panel edge) use only their visible part so they do not compete as false neighbours.
  // On the normal site page (TOP) the plain box is returned: carousel cards sitting just
  // off-screen must stay reachable.
  function shownRect(el, r) {
    if (TOP || !r) return r;
    var left = Math.max(r.left, 0), top = Math.max(r.top, 0);
    var right = Math.min(r.right, window.innerWidth || r.right);
    var bottom = Math.min(r.bottom, window.innerHeight || r.bottom);
    var scrolledOut = false, inScroller = false;
    var node = el.parentElement, depth = 0;
    while (node && node !== document.body && node !== document.documentElement && depth < 16) {
      var st = styleOf(node);
      if (st) {
        var ox = st.overflowX, oy = st.overflowY;
        var clipX = ox === 'hidden' || ox === 'clip' || ox === 'auto' || ox === 'scroll';
        var clipY = oy === 'hidden' || oy === 'clip' || oy === 'auto' || oy === 'scroll';
        if (clipX || clipY) {
          var nr = node.getBoundingClientRect();
          if (clipY) {
            var scrollY = /(auto|scroll)/.test(oy) && node.scrollHeight > node.clientHeight + 1;
            if (scrollY) inScroller = true;
            var nt = Math.max(top, nr.top), nb = Math.min(bottom, nr.bottom);
            if (nb - nt < 1) { if (scrollY) scrolledOut = true; else return null; }
            else { top = nt; bottom = nb; }
          }
          if (clipX) {
            var scrollX = /(auto|scroll)/.test(ox) && node.scrollWidth > node.clientWidth + 1;
            if (scrollX) inScroller = true;
            var nl = Math.max(left, nr.left), nrr = Math.min(right, nr.right);
            if (nrr - nl < 1) { if (scrollX) scrolledOut = true; else return null; }
            else { left = nl; right = nrr; }
          }
        }
      }
      node = node.parentElement; depth++;
    }
    if (scrolledOut || right - left < 4 || bottom - top < 3) return inScroller ? r : null;
    var full = r.width * r.height;
    var shown = (right - left) * (bottom - top);
    if (full > 0 && shown < full * 0.2 && !inScroller) return null;
    return { left: left, top: top, right: right, bottom: bottom, width: right - left, height: bottom - top };
  }

  // True when everything at the element's on-screen position belongs to some other element
  // (e.g. a tab behind an open settings panel, or a button under a modal popup). Such items
  // must never be arrow-key targets: the highlight would vanish behind the overlay and the
  // next arrow press would seem to jump at random. Items that are simply scrolled outside a
  // scroll container are kept (scrollIntoView brings them back when highlighted).
  function isCovered(el, r) {
    if (!document.elementFromPoint || !r) return false;
    if (isFrame(el)) return false;
    var left = Math.max(r.left, 0), top = Math.max(r.top, 0);
    var right = Math.min(r.right, window.innerWidth || r.right), bottom = Math.min(r.bottom, window.innerHeight || r.bottom);
    var node = el.parentElement, depth = 0, scrollable = false;
    while (node && node !== document.body && node !== document.documentElement && depth < 18) {
      var st = styleOf(node);
      if (st) {
        var ox = st.overflowX, oy = st.overflowY;
        var clipX = ox === 'hidden' || ox === 'clip' || ox === 'auto' || ox === 'scroll';
        var clipY = oy === 'hidden' || oy === 'clip' || oy === 'auto' || oy === 'scroll';
        if (clipX || clipY) {
          var nr = node.getBoundingClientRect();
          if (clipY) {
            top = Math.max(top, nr.top); bottom = Math.min(bottom, nr.bottom);
            if (node.scrollHeight > node.clientHeight + 1) scrollable = true;
          }
          if (clipX) {
            left = Math.max(left, nr.left); right = Math.min(right, nr.right);
            if (node.scrollWidth > node.clientWidth + 1) scrollable = true;
          }
        }
      }
      node = node.parentElement; depth++;
    }
    var w = right - left, h = bottom - top;
    // Nothing of the item is inside the viewport (e.g. a card below the fold on the site
    // page): it cannot be covered by anything, arrow keys should be able to scroll to it.
    if (w < 2 || h < 2) return false;
    // Hit-test a few points inside the visible part; if every successful hit lands on an
    // unrelated element (not the item, one of its children, or our own overlay) the item is
    // covered by an open panel / modal.
    var fx = [0.5, 0.25, 0.75], fy = [0.5, 0.3, 0.7], tested = 0;
    for (var i = 0; i < fx.length; i++) {
      for (var j = 0; j < fy.length; j++) {
        var x = left + w * fx[i], y = top + h * fy[j];
        var hit = null;
        try { hit = document.elementFromPoint(x, y); } catch (e) {}
        if (!hit) continue;
        tested++;
        if (hit === el || (el.contains && el.contains(hit))) return false;
        if (ui.root && ui.root.contains(hit)) continue;
      }
    }
    return tested > 0;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el.disabled) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    if (!TOP) {
      // Inside the player frame: ignore anything inside an inert/hidden subtree.
      try { if (el.closest('[inert]')) return false; } catch (e) {}
    }
    if (el.checkVisibility) {
      try {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
      } catch (e) {}
    }
    var r = el.getBoundingClientRect();
    // 3px is deliberate: the player's timeline track is a thin 3px bar.
    if (r.width < 4 || r.height < 3) return false;
    if (TOP) {
      // Drop off-canvas elements (menus parked far outside the page) but keep items
      // sitting off-screen inside horizontal carousels, so they can be scrolled into view.
      if (r.right < -400 || r.bottom < -400 || r.left > window.innerWidth + 4000 || r.top > window.innerHeight + 4000) return false;
    } else {
      // In the player a hidden control bar is parked just outside the viewport. Allow a
      // small margin so a bar sliding in still counts, but forget far-away elements.
      if (r.right < -120 || r.bottom < -120 || r.left > window.innerWidth + 120 || r.top > window.innerHeight + 120) return false;
    }
    // Visibility/opacity can come from any ancestor: a control bar with opacity:0 on its
    // wrapper still gives every button inside a non-zero rectangle on older Chromium.
    var node = el, depth = 0;
    while (node && node.nodeType === 1 && depth < 18) {
      var st2;
      try { st2 = styleOf(node); } catch (e) { break; }
      if (st2) {
        if (st2.display === 'none' || st2.visibility === 'hidden' || st2.visibility === 'collapse') return false;
        var op = parseFloat(st2.opacity);
        if (!isNaN(op) && op < 0.05) return false;
        // pointer-events is inherited, so only the element itself matters: a wrapper
        // with pointer-events:none usually has clickable children set back to auto.
        if (node === el && st2.pointerEvents === 'none') return false;
      }
      if (node === document.documentElement) break;
      node = node.parentElement; depth++;
    }
    // Only the player frame filters clipped items; on the normal site page off-screen
    // carousel cards are kept so they can be focused and scrolled into view.
    if (!TOP && !shownRect(el, r)) return false;
    return true;
  }

  // Player menus are often built from plain <div>/<li> rows with a click listener and
  // cursor:pointer, without any role/tabindex/onclick attribute, so the normal SELECTOR
  // never sees them. Inside player frames, add the outermost element of every clickable
  // region (an element whose cursor is pointer while its parent's cursor is not).
  function addClickableRoots(out, seen) {
    if (TOP) return;
    var all;
    try { all = document.querySelectorAll('div, li, span, a, button, label, i, b, p, dt, dd, td'); } catch (e) { return; }
    var added = 0;
    var maxW = window.innerWidth * 0.92, maxH = window.innerHeight * 0.45;
    for (var i = 0; i < all.length && added < 160; i++) {
      var el = all[i];
      if (seen && seen.has(el)) continue;
      if (ui.root && ui.root.contains(el)) continue;
      if (el.tagName === 'A' || el.tagName === 'BUTTON') continue; // already handled by SELECTOR
      var st = styleOf(el);
      if (!st || st.cursor !== 'pointer') continue;
      if (st.pointerEvents === 'none') continue;
      var p = el.parentElement;
      if (p) {
        var pst = styleOf(p);
        if (pst && pst.cursor === 'pointer') continue; // not the root of this clickable region
      }
      // If the clickable wrapper contains a real control, that control is the better target.
      // Exception: a <label> whose checkbox/switch input is visually hidden (0x0, opacity 0)
      // is itself the only clickable thing for that toggle.
      try {
        if (el.querySelector) {
          var real = el.querySelector('button, a[href], input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="option"], [role="menuitem"], [tabindex]');
          if (real) {
            var labelForHidden = el.tagName === 'LABEL' && /^(checkbox|radio)$/i.test(String(real.type || '')) && !isVisible(real);
            if (!labelForHidden) continue;
          }
        }
      } catch (e) {}
      if (!isVisible(el)) continue;
      var r0 = el.getBoundingClientRect();
      // Ignore big click overlays (the whole-video "tap to play/pause" surface): they would
      // swallow every arrow move because they overlap every other control.
      if (r0.width > maxW && r0.height > 60) continue;
      if (r0.width * r0.height > window.innerWidth * window.innerHeight * 0.35) continue;
      var r = shownRect(el, r0) || r0;
      if (r.width < 8 || r.height < 8) continue;
      if (isCovered(el, r)) continue;
      if (seen) seen.add(el);
      out.push({ el: el, r: r });
      added++;
    }
  }

  function collect() {
    styleCache = (typeof WeakMap === 'function') ? new WeakMap() : null;
    var out = [];
    var seen = (typeof WeakSet === 'function') ? new WeakSet() : null;
    try {
      var nodes = document.querySelectorAll(SELECTOR);
      for (var i = 0; i < nodes.length && out.length < 700; i++) {
        var el = nodes[i];
        if (ui.root && ui.root.contains(el)) continue;
        if (seen) seen.add(el);
        if (isFrame(el)) {
          var fsrc = el.getAttribute('src') || '';
          if (!/^https?:/i.test(fsrc)) continue;
          var fr = el.getBoundingClientRect();
          if (fr.width < 160 || fr.height < 90) continue;
        } else if (TOP && el.getAttribute('tabindex') === '-1' && !(el.matches && el.matches('[role="button"], [role="link"], [onclick]'))) {
          // On the normal site page keep excluding tabindex=-1 decoration.
          continue;
        }
        // (Inside the player frame tabindex="-1" controls are allowed: the player focuses
        // them programmatically and they are real, visible menu rows.)
        if (!isVisible(el)) continue;
        var r = el.getBoundingClientRect();
        if (!isFrame(el) && r.width * r.height > window.innerWidth * window.innerHeight * 0.5) {
          // A huge clickable overlay is not a useful arrow-key target.
          continue;
        }
        // Use only the part that is really on screen (clipped rows keep their visible part),
        // and skip items hidden behind an open panel / modal / sticky bar.
        var ar = shownRect(el, r) || r;
        if (isCovered(el, ar)) continue;
        out.push({ el: el, r: ar });
      }
      addClickableRoots(out, seen);
      // Player timelines / sliders that are plain <div>s are selectable too. On the site's own
      // pages only when a video is playing right there, so page decorations are never picked up.
      var tracks = document.querySelectorAll(SEEK_SELECTOR);
      if (tracks.length && (!TOP || findVideo())) {
        for (var t = 0; t < tracks.length; t++) {
          var tr = tracks[t];
          if (ui.root && ui.root.contains(tr)) continue;
          if (seen && seen.has(tr)) continue;
          if (!isScrubTrack(tr) || !isVisible(tr)) continue;
          var tr0 = tr.getBoundingClientRect();
          var trr = shownRect(tr, tr0) || tr0;
          if (isCovered(tr, trr)) continue;
          if (seen) seen.add(tr);
          out.push({ el: tr, r: trr });
        }
      }
    } finally {
      styleCache = null;
    }
    return out;
  }

  // Put the red ring on exactly one element at a time. Works for real focusable
  // controls and for plain clickable divs alike.
  function setHot(el) {
    if (hotEl && hotEl !== el) {
      try { hotEl.classList.remove('sevenmovies-hot'); } catch (e) {}
    }
    hotEl = el || null;
    if (hotEl) {
      try { hotEl.classList.add('sevenmovies-hot'); } catch (e) {}
    }
  }

  // Identity of the highlighted element that survives the player replacing its DOM nodes
  // (control bars are often re-rendered while navigating, which used to make the ring
  // vanish and the selection restart from the top of the screen).
  function sigOf(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return null;
    if (el.id && !/\s/.test(el.id)) return { k: 'id', v: el.id };
    var al = el.getAttribute('aria-label');
    if (al) return { k: 'aria', v: al };
    var attrs = el.attributes || [];
    for (var i = 0; i < attrs.length; i++) {
      var n = attrs[i].name;
      if (n.length > 5 && n.indexOf('data-') === 0 && attrs[i].value && attrs[i].value.length <= 40) return { k: 'attr', n: n, v: attrs[i].value };
    }
    var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (txt && txt.length <= 40) return { k: 'text', v: txt, tag: el.tagName };
    return null;
  }

  function matchesSig(el, sig) {
    if (!sig || !el || el.nodeType !== 1) return false;
    if (sig.k === 'id') return el.id === sig.v;
    if (sig.k === 'aria') return el.getAttribute('aria-label') === sig.v;
    if (sig.k === 'attr') return el.getAttribute(sig.n) === sig.v;
    if (sig.k === 'text') return el.tagName === sig.tag && (el.textContent || '').replace(/\s+/g, ' ').trim() === sig.v;
    return false;
  }

  function findBySig(sig, within) {
    if (!sig) return null;
    try {
      if (sig.k === 'id') {
        var byId = document.getElementById(sig.v) || null;
        return (byId && (!within || within.contains(byId))) ? byId : null;
      }
      var nodes = document.querySelectorAll(sig.k === 'aria' ? '[aria-label]' : (sig.k === 'attr' ? '[' + sig.n + ']' : SELECTOR));
      for (var i = 0; i < nodes.length; i++) {
        if (within && !within.contains(nodes[i])) continue;
        if (matchesSig(nodes[i], sig)) return nodes[i];
      }
    } catch (e) {}
    return null;
  }

  // True when the element paints a background of its own (a popup surface), or contains a
  // child surface covering most of it (e.g. a transparent positioned wrapper around a card).
  function visibleBg(st) {
    if (!st) return false;
    var bg = st.backgroundColor || '';
    if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') {
      var m = bg.match(/^rgba?\(([^)]+)\)/);
      if (!m) return true;
      var parts = m[1].split(',');
      if (parts.length < 4 || parseFloat(parts[3]) > 0.1) return true;
    }
    var img = st.backgroundImage;
    return !!img && img !== 'none';
  }

  function hasSurface(node, r) {
    if (visibleBg(styleOf(node))) return true;
    var area = r.width * r.height;
    if (!(area > 0) || !node.querySelectorAll) return false;
    var kids;
    try { kids = node.querySelectorAll('*'); } catch (e) { return false; }
    for (var i = 0; i < kids.length && i < 80; i++) {
      var ks = styleOf(kids[i]);
      if (!ks || !visibleBg(ks)) continue;
      var kr = kids[i].getBoundingClientRect();
      if (kr.width * kr.height >= area * 0.5) return true;
    }
    return false;
  }

  // Floating boxes inside a player frame (settings panels, popups, dropdown menus) form a
  // navigation scope: while the highlight is inside one, arrows stay inside it. A box only
  // counts when it is layered above the controls (positioned with a z-index), smaller than
  // the viewport and holds at least two selectable controls. Full-width bars (bottom bar,
  // top bar) and plain button clusters (top-right actions) are not scopes.
  function scopeOf(el, items) {
    if (!el || el.nodeType !== 1) return null;
    if (TOP) {
      // On the normal page only an open modal dialog is a scope.
      var md = modalOf(el);
      if (!md || (ui.root && ui.root.contains(md))) return null;
      var listT = items || collect();
      for (var mt = 0; mt < listT.length; mt++) {
        if (listT[mt].el !== md && md.contains(listT[mt].el) && isVisible(listT[mt].el)) return md;
      }
      return null;
    }
    var vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    var list = items || collect();
    var node = el, depth = 0;
    while (node && node !== document.body && node !== document.documentElement && depth < 14) {
      if (node === ui.root) return null;
      var st = styleOf(node);
      if (st && (st.position === 'absolute' || st.position === 'fixed')) {
        var z = parseInt(st.zIndex, 10);
        var r = node.getBoundingClientRect();
        if (!isNaN(z) && z > 0 && r.width >= 60 && r.height >= 40 && r.width < vw * 0.92 && r.width * r.height < vw * vh * 0.7) {
          var role = node.getAttribute ? (node.getAttribute('role') || '') : '';
          var floating = /^(dialog|alertdialog|menu|listbox)$/i.test(role) || hasSurface(node, r);
          if (floating) {
            var n = 0;
            for (var i = 0; i < list.length; i++) {
              if (node.contains(list[i].el) && isVisible(list[i].el)) n++;
            }
            if (n >= 2) return node;
          }
        }
      }
      node = node.parentElement;
      depth++;
    }
    return null;
  }

  // First back-like control inside a panel (the sub-page's own Back button), else its first
  // visible control in document order.
  function backLikeIn(scope, items) {
    var first = null;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.el === scope || !scope.contains(it.el)) continue;
      var cls = String(it.el.className || '');
      var al = it.el.getAttribute ? (it.el.getAttribute('aria-label') || '') : '';
      var txt = (it.el.textContent || '').replace(/\s+/g, ' ').trim();
      if (/back|close|return/i.test(cls + ' ' + al) || /^(back|close|←|‹|◀|done)$/i.test(txt)) return it;
      if (!first) first = it;
    }
    return first;
  }

  // Make sure the element wearing the red ring is still on screen. If the player hid or
  // replaced it (control bar re-rendered, settings panel switched to a sub-page...), find the
  // same control again, or the first control of the panel it belonged to.
  function reattachHot() {
    if (!hotEl) return false;
    if (hotEl.isConnected && isVisible(hotEl)) {
      // A framework re-render can rewrite the element's className in place, which wipes the
      // ring class off the very node we are still tracking; put it back.
      try {
        if (hotEl.classList && !hotEl.classList.contains('sevenmovies-hot')) hotEl.classList.add('sevenmovies-hot');
      } catch (e) {}
      return true;
    }
    var scoped = !!lastScope;
    var scopeOk = scoped && lastScope.isConnected && isVisible(lastScope);
    if (scoped && !scopeOk) {
      // The popup the highlight lived in is gone as a node: either it closed, or the player
      // rebuilt the whole popup (same kind of box at the same spot). In the second case
      // move the highlight to the matching control (else the current/checked row, else the
      // first one) inside the rebuilt popup.
      var list0 = null;
      try { list0 = collect(); } catch (e) {}
      if (list0) {
        var seen = [], rep = null;
        for (var i = 0; i < list0.length && !rep; i++) {
          var sc0 = scopeOf(list0[i].el, list0);
          if (!sc0 || seen.indexOf(sc0) >= 0) continue;
          seen.push(sc0);
          if (nearScopeBox(sc0.getBoundingClientRect(), lastScopeBox)) rep = sc0;
        }
        if (rep) {
          var same = lastSig ? findBySig(lastSig, rep) : null;
          var pick0 = (same && isVisible(same)) ? { el: same, r: rectOf(same) } : preferredIn(rep, list0);
          if (pick0) {
            rememberScope(rep);
            lastSig = sigOf(pick0.el);
            setHot(pick0.el);
            lastFocus = pick0.el;
            lastRect = pick0.r;
            return true;
          }
        }
      }
      // Closed for good: forget the scope (the next arrow press resumes from lastRect or
      // from whatever the player focused) instead of scanning for it again and again.
      rememberScope(null);
      return false;
    }
    // Inside a popup, only accept a look-alike that is still inside that popup (the panel's
    // own Back button and the player's top-left Back button can share the same label).
    var again = lastSig ? findBySig(lastSig, scopeOk ? lastScope : null) : null;
    if (again && again.isConnected && isVisible(again)) {
      setHot(again);
      lastFocus = again;
      lastRect = rectOf(again);
      return true;
    }
    if (scopeOk) {
      var list = collect();
      if (scopeOf(lastScope, list) === lastScope) {
        var pick = backLikeIn(lastScope, list);
        if (pick) {
          lastSig = sigOf(pick.el);
          setHot(pick.el);
          lastFocus = pick.el;
          lastRect = pick.r;
          return true;
        }
      }
      rememberScope(null);
    }
    return false;
  }

  // Box used for navigation: the visible part of the element inside the player frame.
  function rectOf(el) {
    var r = el.getBoundingClientRect();
    return shownRect(el, r) || r;
  }

  // A real focused element is only adopted as the highlight when it looks like a single
  // control; giant focus holders (the whole player root with tabindex="-1") and containers
  // full of controls are ignored.
  function saneTarget(a) {
    if (!a || a === document.body || a === document.documentElement || !a.matches || !a.matches(SELECTOR)) return false;
    if (isFrame(a) || isScrubTrack(a) || !isVisible(a)) return false;
    var r = a.getBoundingClientRect();
    if (r.width * r.height > window.innerWidth * window.innerHeight * 0.35) return false;
    try { if (a.querySelectorAll(SELECTOR).length > 6) return false; } catch (e) {}
    return true;
  }

  // The element the highlight is currently on. hotEl is the source of truth: player
  // controls are often plain <div>s that cannot take real keyboard focus, so
  // document.activeElement would still point at whatever button was focused before.
  function currentElement() {
    var r;
    if (virtualEl && virtualEl.isConnected && isVisible(virtualEl)) {
      r = rectOf(virtualEl);
      lastRect = r;
      if (hotEl !== virtualEl) setHot(virtualEl);
      lastFocus = virtualEl;
      return { el: virtualEl, r: r };
    }
    if (virtualEl && (!virtualEl.isConnected || !isVisible(virtualEl))) {
      // Player controls hid themselves; drop the virtual highlight but keep lastRect so
      // selection can resume where it was once they come back.
      try { virtualEl.classList.remove('sevenmovies-hot'); } catch (e) {}
      virtualEl = null;
    }
    var a = document.activeElement;
    var aReal = saneTarget(a) ? a : null;
    var h = hotEl;
    if (h) {
      if (reattachHot()) h = hotEl;
      else h = null;
    }
    if (h && h.isConnected && isVisible(h)) {
      // A real control the page itself moved focus to (not via our arrows) becomes the highlight.
      if (aReal && aReal !== h && !(h.contains && h.contains(aReal)) && !(aReal.contains && aReal.contains(h))) {
        if (hotEl !== aReal) setHot(aReal);
        lastFocus = aReal;
        lastSig = sigOf(aReal);
        rememberScope(scopeOf(aReal, null));
        r = rectOf(aReal);
        lastRect = r;
        return { el: aReal, r: r };
      }
      if (hotEl !== h) setHot(h);
      lastFocus = h;
      r = rectOf(h);
      lastRect = r;
      return { el: h, r: r };
    }
    if (aReal) {
      if (hotEl !== aReal) setHot(aReal);
      lastFocus = aReal;
      lastSig = sigOf(aReal);
      rememberScope(scopeOf(aReal, null));
      r = rectOf(aReal);
      lastRect = r;
      return { el: aReal, r: r };
    }
    if (lastFocus && lastFocus !== a && lastFocus.isConnected && isVisible(lastFocus)) {
      if (hotEl !== lastFocus) setHot(lastFocus);
      r = rectOf(lastFocus);
      lastRect = r;
      return { el: lastFocus, r: r };
    }
    return null;
  }

  // Cheap watchdog run a few times per second inside the player frame: if the player
  // re-rendered or hid the node wearing the ring, re-attach the ring to the same control.
  function keepHot() {
    if (!lastSig || jumpMode) return;
    // Stay put while the node still wears the ring and is actually on screen; a CSS-only
    // hide (faded view, sliding menu page) must also trigger the re-attach.
    if (hotEl && hotEl.isConnected && hotEl.classList && hotEl.classList.contains('sevenmovies-hot') && isVisible(hotEl)) return;
    reattachHot();
  }

  function hover(el) {
    // Synthetic mouseover/mousemove on player controls makes many players re-render their
    // control bar (tooltips, hover states), which destroys the node under the highlight.
    // Our own red ring already shows the selection, so only do hover simulation on the
    // normal site page.
    if (!TOP) return;
    if (lastHovered === el) return;
    try {
      if (lastHovered) {
        lastHovered.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
        lastHovered.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false }));
      }
    } catch (e) {}
    lastHovered = el;
    if (!el) return;
    try {
      var r = el.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var init = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y };
      el.dispatchEvent(new MouseEvent('mouseover', init));
      el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, cancelable: true, view: window, clientX: x, clientY: y }));
      el.dispatchEvent(new MouseEvent('mousemove', init));
    } catch (e) {}
  }

  // Bring an element into view, including inside scrollable menus/panels (e.g. the
  // player's settings list, where upper rows can sit outside a scrollable popup).
  function ensureInView(el) {
    if (!el || !el.getBoundingClientRect) return;
    try {
      var r = el.getBoundingClientRect();
      var vw = window.innerWidth, vh = window.innerHeight;
      var need = r.top < 0 || r.left < 0 || r.bottom > vh || r.right > vw;
      if (!need) {
        var node = el.parentElement, depth = 0;
        while (node && node !== document.body && node !== document.documentElement && depth < 16) {
          var st = styleOf(node);
          if (st) {
            // overflow:hidden/clip boxes are scroll containers too when scrollIntoView is asked
            // to reveal a child (the player's settings popup may use either).
            var scrollY = /(auto|scroll|hidden|clip)/.test(st.overflowY) && node.scrollHeight > node.clientHeight + 1;
            var scrollX = /(auto|scroll|hidden|clip)/.test(st.overflowX) && node.scrollWidth > node.clientWidth + 1;
            if (scrollY || scrollX) {
              var nr = node.getBoundingClientRect();
              if (r.top < nr.top - 1 || r.bottom > nr.bottom + 1 || r.left < nr.left - 1 || r.right > nr.right + 1) { need = true; break; }
            }
          }
          node = node.parentElement; depth++;
        }
      }
      if (need) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    } catch (e) {
      try { el.scrollIntoView(false); } catch (e2) {}
    }
  }

  function focusEl(el) {
    focusGen++;
    if (isFrame(el) || isScrubTrack(el)) {
      // Frames and timelines are highlighted "virtually" (red ring drawn on them) because
      // moving real keyboard focus into a frame would trap the arrow keys there.
      if (virtualEl === el && hotEl === el) return;
      if (virtualEl && virtualEl !== el) {
        try { virtualEl.classList.remove('sevenmovies-hot'); } catch (e) {}
      }
      if (lastFocus && lastFocus !== el && !isFrame(lastFocus) && !isScrubTrack(lastFocus) && lastFocus.isConnected) topReturnEl = lastFocus;
      virtualEl = el;
      lastFocus = el;
      lastSig = null;
      setHot(el);
      hover(null);
      var fr = rectOf(el);
      lastRect = fr;
      if (isFrame(el)) {
        try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
        try { if (el.contentWindow) el.contentWindow.postMessage({ sevenPing: 1 }, '*'); } catch (e) {}
      } else {
        ensureInView(el);
        lastRect = rectOf(el);
      }
      return;
    }
    if (virtualEl) {
      try { virtualEl.classList.remove('sevenmovies-hot'); } catch (e) {}
      virtualEl = null;
    }
    // If a previous element really had focus, drop it first: otherwise a non-focusable
    // target would leave the old element's :focus ring visible at the same time.
    var prev = document.activeElement;
    if (prev && prev !== el && prev !== document.body && prev !== document.documentElement && prev.blur) {
      try { prev.blur(); } catch (e) {}
    }
    lastFocus = el;
    lastSig = sigOf(el);
    var tookFocus = false;
    try { el.focus({ preventScroll: true }); tookFocus = (document.activeElement === el); } catch (e) {
      try { el.focus(); tookFocus = (document.activeElement === el); } catch (e2) {}
    }
    if (!tookFocus) {
      // Plain div/li/spans ignore focus(); the class ring below is their highlight.
      try {
        var ae = document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement && ae.blur) ae.blur();
      } catch (e) {}
    }
    setHot(el);
    ensureInView(el);
    lastRect = rectOf(el);
    hover(el);
  }

  function axisOffset(a1, a2, b1, b2, deltaCenter) {
    var overlap = Math.min(a2, b2) - Math.max(a1, b1);
    if (overlap > 0) return 0;
    return Math.abs(deltaCenter);
  }

  function moveFocus(dir) {
    var cur = currentElement();
    var items = collect();
    if (!items.length) return false;

    // Nothing highlighted right now: continue from where the last highlight was (e.g. the
    // player switched its settings panel to a sub-page), or pick a sensible starting item.
    if (!cur) {
      if (lastRect && lastRect.width > 0 && lastRect.height > 0 && (lastRect.left || lastRect.top)) {
        cur = { el: null, r: lastRect };
      } else {
        var first = null, firstScore = Infinity;
        for (var i = 0; i < items.length; i++) {
          var r0 = items[i].r;
          if (r0.bottom <= 0 || r0.top >= window.innerHeight || r0.right <= 0 || r0.left >= window.innerWidth) continue;
          // Down starts in the bottom-left (the player's Play button); other arrows start top-left.
          var s0 = (dir === 'down' ? (window.innerHeight - r0.bottom) * 2 : r0.top) + r0.left * 0.25;
          if (s0 < firstScore) { firstScore = s0; first = items[i]; }
        }
        if (!first) first = items[0];
        focusEl(first.el);
        rememberScope(scopeOf(first.el, items));
        return true;
      }
    }

    // Inside a popup / menu / settings panel the arrows stay in that box.
    var scope = null;
    if (cur.el) scope = scopeOf(cur.el, items);
    else if (lastScope && lastScope.isConnected && isVisible(lastScope)) scope = scopeOf(lastScope, items);

    var cr = cur.r;
    var ccx = cr.left + cr.width / 2, ccy = cr.top + cr.height / 2;

    // From the timeline, Down goes to the first control of the row below (Play on the left),
    // instead of whichever button happens to sit closest to the middle of the bar.
    if (dir === 'down' && cur.el && isScrubTrack(cur.el)) {
      var pick = null;
      for (var q = 0; q < items.length; q++) {
        var qi = items[q];
        if (qi.el === cur.el || isScrubTrack(qi.el)) continue;
        if (qi.r.top < cr.bottom - 4) continue;
        if (!pick || qi.r.left < pick.r.left || (qi.r.left === pick.r.left && qi.r.top < pick.r.top)) pick = qi;
      }
      if (pick) {
        focusEl(pick.el);
        rememberScope(scopeOf(pick.el, items));
        return true;
      }
    }

    // On the watch page the full-screen player frame starts at 0,0 and covers the site's
    // overlay strip (Direct Polaris / Embeds at the top). Up from the frame's top edge would
    // find nothing "above" a box that starts at 0, so let Up reach the controls drawn inside
    // the top strip of the frame.
    if (TOP && cur.el && dir === 'up' && isFrame(cur.el) && fillsViewport(cur.el, cr)) {
      var stripBest = null, stripScore = Infinity;
      var stripLimit = cr.top + Math.min(240, cr.height * 0.35);
      for (var s = 0; s < items.length; s++) {
        var si = items[s];
        if (si.el === cur.el || isFrame(si.el)) continue;
        var srr = si.r;
        if (srr.top < cr.top - 4 || srr.bottom > stripLimit) continue;
        var scx = srr.left + srr.width / 2;
        var sscore = Math.abs(scx - ccx) + (srr.top - cr.top) * 0.1;
        if (sscore < stripScore) { stripScore = sscore; stripBest = si; }
      }
      if (stripBest) {
        focusEl(stripBest.el);
        rememberScope(scopeOf(stripBest.el, items));
        return true;
      }
    }

    var best = null, bestScore = Infinity;
    var vertical = dir === 'up' || dir === 'down';
    // Pass 0 only considers targets lined up with the current item (same row for Left/Right,
    // same column for Up/Down): a row of buttons behaves like a row instead of jumping to a
    // wide bar lying just above it. Pass 1 (Up/Down only) falls back to any target strictly
    // above/below, which is how a highlight gets from the controls to the top bar and back.
    // Left/Right never leave the row.
    for (var pass = 0; pass < 2 && !best; pass++) {
      if (pass === 1 && !vertical) break;
      for (var j = 0; j < items.length; j++) {
        var it = items[j], el = it.el;
        if (el === cur.el) continue;
        if (scope && !scope.contains(el)) continue;
        // Do not move into a child of the current item, or out to a wrapper that contains it.
        if (cur.el && cur.el.contains && cur.el.contains(el)) continue;
        if (cur.el && el.contains && el.contains(cur.el)) continue;
        var r2 = it.r;
        var cx = r2.left + r2.width / 2, cy = r2.top + r2.height / 2;
        var dx = cx - ccx, dy = cy - ccy;
        var gap, off, lon, score;
        if (dir === 'right') {
          if (r2.left < cr.right - 4 || dx <= 4) continue;
          gap = r2.left - cr.right;
          off = axisOffset(cr.top, cr.bottom, r2.top, r2.bottom, dy);
          lon = dy;
        } else if (dir === 'left') {
          if (r2.right > cr.left + 4 || dx >= -4) continue;
          gap = cr.left - r2.right;
          off = axisOffset(cr.top, cr.bottom, r2.top, r2.bottom, dy);
          lon = dy;
        } else if (dir === 'down') {
          if (r2.top < cr.bottom - 4 || dy <= 4) continue;
          gap = r2.top - cr.bottom;
          off = axisOffset(cr.left, cr.right, r2.left, r2.right, dx);
          lon = dx;
        } else {
          if (r2.bottom > cr.top + 4 || dy >= -4) continue;
          gap = cr.top - r2.bottom;
          off = axisOffset(cr.left, cr.right, r2.left, r2.right, dx);
          lon = dx;
        }
        if (pass === 0 && off !== 0) continue;
        score = gap + off * 2.5 + Math.abs(lon) * (pass === 0 ? 0.001 : 0.01);
        if (score < bestScore) { bestScore = score; best = it; }
      }
    }

    // Down from an overlay button sitting on top of a full-screen player frame: the frame's
    // top is above the button, so the normal "strictly below" rule would never find it.
    if (!best && TOP && dir === 'down' && cur.el && !isFrame(cur.el)) {
      for (var f = 0; f < items.length; f++) {
        var fi = items[f];
        if (!isFrame(fi.el) || !fillsViewport(fi.el, fi.r)) continue;
        if (cr.left >= fi.r.left - 2 && cr.right <= fi.r.right + 2 &&
            cr.top >= fi.r.top - 2 && cr.bottom <= fi.r.bottom + 2) { best = fi; break; }
      }
    }

    // A card can hold its own controls (e.g. an episode row with a Download button at its
    // right edge). Left/Right normally finds nothing outside such a card, so step into a
    // visible child control on that side, and let the opposite arrow step back out to the card.
    if (!best && TOP && cur.el && (dir === 'left' || dir === 'right')) {
      var childBest = null, childScore = Infinity;
      for (var c = 0; c < items.length; c++) {
        var ci = items[c];
        if (ci.el === cur.el) continue;
        var inside = cur.el.contains(ci.el);
        var around = !inside && ci.el.contains(cur.el);
        if (!inside && !(around && dir === 'left')) continue;
        if (scope && !scope.contains(ci.el)) continue;
        var cr2 = ci.r;
        var ccx2 = cr2.left + cr2.width / 2;
        if (dir === 'right' && ccx2 <= ccx + 4) continue;
        if (dir === 'left' && ccx2 >= ccx - 4) continue;
        var off2 = axisOffset(cr.top, cr.bottom, cr2.top, cr2.bottom, 0);
        if (inside && off2 > 0) continue;
        var cscore = Math.abs(ccx2 - ccx) + off2 * 2.5 + (around ? 10000 : 0);
        if (cscore < childScore) { childScore = cscore; childBest = ci; }
      }
      if (childBest) best = childBest;
    }

    if (!best) { rememberScope(scope); return false; }
    focusEl(best.el);
    rememberScope(scopeOf(best.el, items));
    return true;
  }

  function doEnterFrame(fr) {
    try { fr.focus(); } catch (e) {}
    try {
      if (fr.contentWindow) {
        fr.contentWindow.focus();
        fr.contentWindow.postMessage({ sevenEnter: 1 }, '*');
      }
    } catch (e) {}
    if (TOP && !frameHintShown && ui.toast) {
      frameHintShown = true;
      toast('Jump box: Left/Right aims, OK jumps. Down = player buttons, Back closes the box');
    }
  }

  // Before moving focus into a player iframe, check that our script is running inside it
  // (ping/pong). If it isn't, entering would leave the user stuck inside the frame.
  function enterFrame(fr) {
    if (fr.__sevenOk === true) { doEnterFrame(fr); return; }
    var pinged = false;
    try {
      if (fr.contentWindow) { fr.contentWindow.postMessage({ sevenPing: 1 }, '*'); pinged = true; }
    } catch (e) {}
    if (!pinged) {
      if (TOP && ui.toast) toast("This player can't be remote-controlled here.");
      return;
    }
    if (TOP && ui.toast) toast('Connecting to the player...');
    setTimeout(function () {
      if (fr.__sevenOk === true) doEnterFrame(fr);
      else if (TOP && ui.toast) toast("Player didn't answer — press OK again in a second.");
    }, 450);
  }

  // Simulate a real remote "OK" press on an element: the full pointer/mouse/click sequence a
  // mouse click would produce, aimed at the topmost element under the element's centre.
  // Plain player rows sometimes listen to pointerdown/mouseup instead of click.
  function pressEl(el) {
    var r = el.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    var target = el;
    try {
      var hit = document.elementFromPoint(x, y);
      if (hit && (hit === el || (el.contains && el.contains(hit)))) target = hit;
    } catch (e) {}
    pointerLike(target, 'pointerdown', x, y, { pointerId: 1, pointerType: 'mouse', isPrimary: true, buttons: 1 });
    pointerLike(target, 'mousedown', x, y, { buttons: 1 });
    try { if (target.focus) target.focus({ preventScroll: true }); } catch (e) {}
    pointerLike(target, 'pointerup', x, y, { pointerId: 1, pointerType: 'mouse', isPrimary: true });
    pointerLike(target, 'mouseup', x, y, {});
    try {
      if (typeof target.click === 'function') target.click();
      else pointerLike(target, 'click', x, y, {});
    } catch (e2) {
      try { pointerLike(target, 'click', x, y, {}); } catch (e3) {}
    }
  }

  // Preferred landing spot inside a freshly opened popup: the row marked active / checked /
  // selected, otherwise the first row.
  function preferredIn(scope, items) {
    var fallback = null;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.el === scope || !scope.contains(it.el)) continue;
      if (!fallback) fallback = it;
      var el = it.el;
      var cls = String(el.className || '') + ' ' + ((el.parentElement && el.parentElement.className) || '');
      var cur = el.getAttribute ? el.getAttribute('aria-current') : null;
      if (el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-selected') === 'true' ||
          (cur && cur !== 'false') ||
          /(^|[\s_-])(active|selected|current|checked|on)([\s_-]|$)/i.test(cls)) return it;
    }
    return fallback;
  }

  function activate() {
    var cur = currentElement();
    if (!cur) { moveFocus('down'); return; }
    var el = cur.el;
    if (isFrame(el)) { enterFrame(el); return; }
    if (isScrubTrack(el)) {
      wake();
      if (scrubState && scrubState.el === el) commitScrub(el);
      else adjustScrub(el, 0);
      return;
    }
    if (isNativeRange(el)) return;
    // Pressing OK may open a popup / settings panel (inside the player) or a modal dialog
    // (on the page: Download "Pick a quality", Trailer, ...). Remember which controls were
    // already on screen, then move the highlight into the newly opened box so the arrow keys
    // immediately navigate its rows.
    if (TOP && el && el.tagName === 'SELECT') { openSelectPicker(el); return; }
    var before = null;
    try { before = collect(); } catch (e) {}
    var gen = focusGen;
    var wasModal = TOP ? visibleModal() : null;
    pressEl(el);
    if (!before) return;
    // The popup may fade in (opacity transition) or be rendered a tick after the click, so
    // look for it right away and again shortly after; stop as soon as the user moves on.
    var check = function () {
      if (focusGen !== gen) return true;
      try {
        var after = collect();
        var oldSet = (typeof WeakSet === 'function') ? new WeakSet() : null;
        if (!oldSet) return true;
        for (var i = 0; i < before.length; i++) oldSet.add(before[i].el);
        var pop = null;
        for (var j = 0; j < after.length; j++) {
          var a = after[j];
          if (oldSet.has(a.el)) continue;
          if (a.el === el || (el.contains && el.contains(a.el))) continue;
          if (hotEl && hotEl !== a.el && hotEl.contains && hotEl.contains(a.el)) continue;
          var sc = scopeOf(a.el, after);
          if (sc && !sc.contains(el) && (!TOP || sc !== wasModal)) { pop = sc; break; }
        }
        // On the page a dialog whose nodes were already in the DOM (just shown) has no "new"
        // items; fall back to the visible modal itself.
        if (!pop && TOP) {
          var vm = visibleModal();
          if (vm && vm !== wasModal && !vm.contains(el)) pop = vm;
        }
        if (pop) {
          var pick = preferredIn(pop, after);
          if (pick) {
            if (TOP) modalReturnEl = el;
            focusEl(pick.el);
            rememberScope(pop);
            return true;
          }
        }
      } catch (e) {}
      return false;
    };
    if (check()) return;
    setTimeout(check, 160);
    setTimeout(check, 420);
  }

  /* ---------- Top window chrome: pointer mode, address bar, toasts ---------- */

  var MODE_KEY = 'sevenmovies-mode';
  function loadMode() {
    try { return localStorage.getItem(MODE_KEY) === 'pointer' ? 'pointer' : 'select'; } catch (e) { return 'select'; }
  }
  function saveMode(m) {
    try { localStorage.setItem(MODE_KEY, m); } catch (e) {}
  }
  var mode = TOP ? loadMode() : 'select';
  // Pointer never auto-hides: on a TV remote, a vanishing cursor makes the app feel broken.
  var pointer = { x: 0, y: 0, visible: true, held: 0, lastKey: 0 };

  function el(tag, css, parent) {
    var node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (parent) parent.appendChild(node);
    return node;
  }

  function buildUI() {
    if (!TOP || ui.root || !document.body) return;
    var root = ui.root = el('div', 'all:initial;position:fixed;top:0;left:0;right:0;bottom:0;pointer-events:none;z-index:2147483647;font:500 22px/1.3 system-ui,sans-serif;');
    root.id = 'sevenmovies-tv-ui';
    ui.pointer = el('div', 'position:absolute;left:0;top:0;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:rgba(255,255,255,.92);border:3px solid #e50914;box-shadow:0 2px 12px rgba(0,0,0,.6);will-change:transform;display:none;', root);
    var bar = ui.bar = el('div', 'position:absolute;left:40px;right:40px;top:24px;display:none;align-items:center;padding:14px 18px;border-radius:18px;background:rgba(20,20,24,.94);color:#fff;box-shadow:0 10px 40px rgba(0,0,0,.6);pointer-events:auto;', root);
    ui.input = el('input', 'flex:1;min-width:0;font:500 26px/1.2 system-ui,sans-serif;padding:12px 16px;border-radius:12px;border:2px solid #e50914;background:#fff;color:#111;outline:none;', bar);
    ui.input.type = 'url';
    ui.input.placeholder = 'Type a website or search';
    ui.input.setAttribute('autocomplete', 'off');
    var shield = el('span', 'white-space:nowrap;color:#9ad19a;margin-left:16px;', bar);
    shield.textContent = 'Blocked ';
    ui.count = el('b', '', shield);
    ui.count.textContent = blocked;
    var help = el('span', 'white-space:nowrap;color:#bbb;font-size:18px;margin-left:16px;', bar);
    help.textContent = 'OK go | Back close | CH down = 7movies home';
    ui.toast = el('div', 'position:absolute;left:50%;bottom:48px;transform:translateX(-50%);padding:12px 22px;border-radius:999px;background:rgba(20,20,24,.9);color:#fff;font-size:20px;opacity:0;transition:opacity .3s;white-space:nowrap;max-width:80vw;overflow:hidden;text-overflow:ellipsis;', root);
    // Seek OSD: shows the exact target time and where it sits on the movie while aiming on the timeline.
    ui.seek = el('div', 'position:absolute;left:50%;top:40px;transform:translateX(-50%);width:720px;max-width:78vw;box-sizing:border-box;padding:16px 24px 14px;border-radius:18px;background:rgba(20,20,24,.94);color:#fff;box-shadow:0 10px 40px rgba(0,0,0,.65);display:none;font:600 24px/1.25 system-ui,sans-serif;', root);
    var seekRow = el('div', 'display:flex;justify-content:space-between;align-items:baseline;', ui.seek);
    ui.seekTitle = el('span', '', seekRow);
    ui.seekTitle.textContent = 'Jump to';
    ui.seekTime = el('span', 'color:#ffb4b4;white-space:nowrap;margin-left:16px;', seekRow);
    var seekRail = el('div', 'position:relative;height:10px;border-radius:999px;background:rgba(255,255,255,.22);margin:12px 0 10px;overflow:hidden;', ui.seek);
    ui.seekBase = el('div', 'position:absolute;left:0;top:0;bottom:0;width:0;background:rgba(255,255,255,.32);', seekRail);
    ui.seekFill = el('div', 'position:absolute;left:0;top:0;bottom:0;width:0;background:#e50914;', seekRail);
    ui.seekHint = el('div', 'font-weight:400;font-size:17px;color:#c9c9cf;', ui.seek);
    ui.seekHint.textContent = 'Left/Right: aim   OK: jump   Back: cancel';
    document.body.appendChild(root);
    ui.input.addEventListener('keydown', function (e) {
      if (e.keyCode === KEY.OK) { e.preventDefault(); go(ui.input.value); }
    });
    pointer.x = innerWidth / 2; pointer.y = innerHeight / 2;
    pointer.visible = mode === 'pointer';
    ui.pointer.style.display = mode === 'pointer' ? 'block' : 'none';
    drawPointer();
  }

  function toast(text) {
    if (!ui.toast) return;
    ui.toast.textContent = text;
    ui.toast.style.opacity = 1;
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { ui.toast.style.opacity = 0; }, 2600);
  }

  function normalise(text) {
    text = String(text || '').trim();
    if (!text) return '';
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return text;
    if (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(text) || /^localhost(:\d+)?/.test(text)) return 'https://' + text;
    return SEARCH + encodeURIComponent(text);
  }

  function go(text) {
    var url = normalise(text);
    if (!url) return;
    closeBar();
    location.href = url;
  }

  function openBar() {
    buildUI();
    if (!ui.bar) return;
    ui.bar.style.display = 'flex';
    ui.input.value = location.href;
    ui.input.focus();
    ui.input.select();
  }

  function closeBar() {
    if (!ui.bar) return;
    ui.bar.style.display = 'none';
    if (document.activeElement === ui.input) ui.input.blur();
  }

  function barOpen() { return ui.bar && ui.bar.style.display !== 'none'; }

  function drawPointer() {
    if (!ui.pointer) return;
    ui.pointer.style.opacity = pointer.visible ? 1 : 0;
    ui.pointer.style.transform = 'translate3d(' + Math.round(pointer.x) + 'px,' + Math.round(pointer.y) + 'px,0)';
  }

  function scrollableAt(x, y, dy) {
    var node = document.elementFromPoint(x, y);
    while (node && node !== document.body && node !== document.documentElement) {
      var cs = getComputedStyle(node);
      if (/(auto|scroll)/.test(cs.overflowY) && node.scrollHeight > node.clientHeight + 2) {
        if ((dy < 0 && node.scrollTop > 0) || (dy > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1)) return node;
      }
      node = node.parentElement;
    }
    return null;
  }

  function scrollBy(dy) {
    var target = scrollableAt(pointer.x, pointer.y, dy);
    if (target) target.scrollTop += dy;
    else window.scrollBy(0, dy);
  }

  function movePointer(dx, dy) {
    var now = Date.now();
    pointer.held = now - pointer.lastKey < 150 ? Math.min(pointer.held + 1, 30) : 0;
    pointer.lastKey = now;
    var step = 20 + pointer.held * 4;
    pointer.visible = true;
    var nx = pointer.x + dx * step, ny = pointer.y + dy * step;
    var margin = 6;
    if (ny < margin) { scrollBy(ny - margin); ny = margin; }
    if (ny > innerHeight - margin) { scrollBy(ny - (innerHeight - margin)); ny = innerHeight - margin; }
    pointer.x = Math.max(margin, Math.min(innerWidth - margin, nx));
    pointer.y = ny;
    drawPointer();
  }

  function fire(target, type, x, y) {
    var init = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: type.indexOf('down') >= 0 ? 1 : 0 };
    var ev;
    if (/^pointer/.test(type) && window.PointerEvent) { init.pointerId = 1; init.pointerType = 'mouse'; init.isPrimary = true; ev = new PointerEvent(type, init); }
    else ev = new MouseEvent(type.replace(/^pointer/, 'mouse'), init);
    target.dispatchEvent(ev);
  }

  function clickAt(x, y) {
    if (!ui.root) return;
    ui.root.style.display = 'none';
    var target = document.elementFromPoint(x, y);
    ui.root.style.display = '';
    if (!target) return;
    // Transparent click-jacking overlays that link to ad hosts are removed, then the click goes to what is underneath.
    var link = target.closest ? target.closest('a[href]') : null;
    if (link && isAdUrl(link.href)) {
      link.parentNode && link.parentNode.removeChild(link);
      noteBlocked('overlay', link.href);
      toast('Removed an ad overlay');
      return;
    }
    if (target.tagName === 'IFRAME' && isAdUrl(target.src)) {
      target.parentNode && target.parentNode.removeChild(target);
      noteBlocked('overlay', target.src);
      return;
    }
    if (target.tagName === 'SELECT') { openSelectPicker(target); return; }
    fire(target, 'pointerdown', x, y); fire(target, 'mousedown', x, y);
    if (target.focus) try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
    fire(target, 'pointerup', x, y); fire(target, 'mouseup', x, y);
    if (typeof target.click === 'function') target.click(); else fire(target, 'click', x, y);
  }

  function toggleMode() {
    if (!TOP) return;
    mode = mode === 'select' ? 'pointer' : 'select';
    saveMode(mode);
    if (ui.pointer) {
      pointer.visible = mode === 'pointer';
      ui.pointer.style.display = mode === 'pointer' ? 'block' : 'none';
      drawPointer();
    }
    if (mode === 'pointer') hover(null);
    toast(mode === 'pointer' ? 'Pointer mode: arrows move the cursor. Press Red for Selection mode.' : 'Selection mode: arrows highlight, OK opens. Press Red for Pointer mode.');
  }

  /* ---------- Native <select> picker (season chooser, comment filter, ...) ---------- */

  // A native <select> (7movies' "Season 1" button on series pages) never opens its drop-down
  // for a simulated OK press on the TV - the browser only opens it for a real user tap - so
  // it looked like the button did nothing. OK on a <select> now opens our own list:
  // Up/Down moves the red ring, OK picks the row and fires input/change so the page updates
  // its episode list, Back closes the list without changing anything.
  var picker = null;

  function closeSelectPicker(refocus) {
    if (!picker) return;
    var sel = picker.select;
    try { if (picker.box && picker.box.parentNode) picker.box.parentNode.removeChild(picker.box); } catch (e) {}
    picker = null;
    if (refocus && sel && sel.isConnected) focusEl(sel);
  }

  function paintSelectPicker() {
    if (!picker) return;
    for (var i = 0; i < picker.rows.length; i++) {
      var row = picker.rows[i];
      var on = i === picker.index, cur = i === picker.current;
      try {
        if (on) row.classList.add('sevenmovies-hot');
        else row.classList.remove('sevenmovies-hot');
      } catch (e) {}
      row.style.background = cur ? (on ? 'rgba(229,9,20,.95)' : 'rgba(229,9,20,.55)') : (on ? 'rgba(255,255,255,.18)' : 'transparent');
      if (on) { try { row.scrollIntoView({ block: 'nearest' }); } catch (e2) {} }
    }
  }

  function moveSelectPicker(step) {
    if (!picker || !picker.rows.length) return;
    picker.index = Math.max(0, Math.min(picker.rows.length - 1, picker.index + step));
    paintSelectPicker();
  }

  function commitSelectPicker() {
    if (!picker) return;
    var sel = picker.select, idx = picker.index;
    var opt = sel && sel.options ? sel.options[idx] : null;
    var label = opt ? (opt.textContent || '').replace(/\s+/g, ' ').trim() : '';
    closeSelectPicker(false);
    if (!sel || !sel.isConnected || !opt) return;
    // Use the native value setter so React/Vue controlled <select>s notice the change.
    try {
      var desc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
      if (desc && desc.set) desc.set.call(sel, opt.value);
      else sel.selectedIndex = idx;
    } catch (e) { try { sel.selectedIndex = idx; } catch (e2) {} }
    try { sel.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
    try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    try { sel.blur(); } catch (e) {}
    focusEl(sel);
    if (label) toast(label + ' selected');
  }

  function openSelectPicker(sel) {
    if (!sel || sel.tagName !== 'SELECT' || !sel.options || !sel.options.length) return;
    closeSelectPicker(false);
    buildUI();
    if (!ui.root) return;
    var box = el('div', 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:560px;max-width:76vw;max-height:74vh;overflow-y:auto;box-sizing:border-box;padding:10px;border-radius:16px;background:rgba(20,20,24,.97);border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 40px rgba(0,0,0,.7);pointer-events:auto;', ui.root);
    var title = el('div', 'padding:4px 14px 10px;color:#c9c9cf;font:600 17px/1.2 system-ui,sans-serif;', box);
    title.textContent = sel.getAttribute('aria-label') || sel.name || sel.id || 'Choose';
    var rows = [];
    for (var i = 0; i < sel.options.length; i++) {
      var row = el('div', 'display:flex;align-items:center;padding:12px 16px;margin:2px 0;border-radius:10px;color:#fff;font:600 22px/1.3 system-ui,sans-serif;cursor:pointer;', box);
      row.textContent = (sel.options[i].textContent || '').replace(/\s+/g, ' ').trim();
      rows.push(row);
    }
    var cur = Math.max(0, sel.selectedIndex || 0);
    picker = { select: sel, box: box, rows: rows, index: cur, current: cur };
    paintSelectPicker();
  }

  /* ---------- Key handling (runs in top window and inside player frames) ---------- */

  function handleKey(e) {
    var k = e.keyCode;
    lastActivity = Date.now();
    if (!TOP) wake();
    buildUI();

    // Address bar open: the input owns the keyboard.
    if (TOP && barOpen()) {
      if (k === KEY.BACK || k === KEY.BACK_ALT || k === KEY.ESC || k === KEY.UP || k === KEY.DOWN) {
        e.preventDefault(); e.stopImmediatePropagation();
        closeBar();
      }
      return;
    }

    // Our <select> list is open: Up/Down choose, OK confirms, Back/Esc cancels.
    if (TOP && picker) {
      if (k === KEY.UP || k === KEY.DOWN) {
        e.preventDefault(); e.stopImmediatePropagation();
        moveSelectPicker(k === KEY.DOWN ? 1 : -1);
        return;
      }
      if (k === KEY.OK) { e.preventDefault(); e.stopImmediatePropagation(); commitSelectPicker(); return; }
      if (k === KEY.BACK || k === KEY.BACK_ALT || k === KEY.ESC) { e.preventDefault(); e.stopImmediatePropagation(); closeSelectPicker(true); return; }
      if (k === KEY.LEFT || k === KEY.RIGHT) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      // Any other key (address bar, home, mode switch, player keys) closes the list first.
      closeSelectPicker(false);
    }

    // Global keys work from any frame (forwarded to the top window when inside an iframe).
    if (k === KEY.CH_UP) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (TOP) openBar(); else try { window.top.postMessage({ sevenCmd: 'bar' }, '*'); } catch (err) {}
      return;
    }
    if (k === KEY.CH_DOWN) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (TOP) location.href = HOME; else try { window.top.postMessage({ sevenCmd: 'home' }, '*'); } catch (err) {}
      return;
    }
    if (k === KEY.RED) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (TOP) toggleMode(); else try { window.top.postMessage({ sevenCmd: 'mode' }, '*'); } catch (err) {}
      return;
    }
    // Green button: open the jump box on the player (works from the page or inside the player).
    if (k === KEY.GREEN) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (TOP) {
        var jf = virtualEl && isFrame(virtualEl) ? virtualEl : null;
        if (!jf) {
          var allFrames = document.querySelectorAll('iframe, frame');
          for (var gi = 0; gi < allFrames.length; gi++) {
            if (allFrames[gi].__sevenOk === true) { jf = allFrames[gi]; break; }
          }
          if (!jf && allFrames.length === 1) jf = allFrames[0];
        }
        if (jf) { if (virtualEl !== jf) focusEl(jf); doEnterFrame(jf); }
        else if (ui.toast) toast('Open a video first, then press Green to jump to a time');
      } else {
        wake();
        openJumpMode();
      }
      return;
    }
    // Remote's Rewind / Fast-Forward buttons: jump 10 seconds, from any page or frame.
    // While the jump box is open they fine-tune the target by 10 seconds instead.
    if (k === KEY.REW || k === KEY.FF) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (jumpMode) {
        var jv = findVideo();
        if (jv && isFinite(jv.duration) && jv.duration > 0) {
          adjustScrub(scrubState ? scrubState.el : null, (k === KEY.FF ? 10 : -10) / jv.duration);
        }
        return;
      }
      if (!TOP) wake();
      seekAnywhere(k === KEY.FF ? 10 : -10);
      return;
    }

    // Jump box is open: Left/Right aim, OK jumps, Up/Down closes it and picks the player
    // buttons, Back closes it. This works even if the player's own controls are hidden.
    if (jumpMode) {
      var jt = scrubState ? scrubState.el : null;
      if (k === KEY.LEFT || k === KEY.RIGHT) {
        e.preventDefault(); e.stopImmediatePropagation();
        wake();
        adjustScrub(jt, k === KEY.RIGHT ? 0.02 : -0.02);
        return;
      }
      if (k === KEY.OK) {
        e.preventDefault(); e.stopImmediatePropagation();
        wake();
        commitScrub(jt);
        return;
      }
      if (k === KEY.BACK || k === KEY.BACK_ALT || k === KEY.ESC) {
        e.preventDefault(); e.stopImmediatePropagation();
        cancelScrub();
        return;
      }
      if (k === KEY.UP || k === KEY.DOWN) {
        e.preventDefault(); e.stopImmediatePropagation();
        var jdir = k === KEY.UP ? 'up' : 'down';
        jumpMode = false;
        scrubState = null;
        sendOsd(null);
        wake();
        setTimeout(function () { moveFocus(jdir); }, 260);
        return;
      }
    }

    // Typing in a text field: arrows left/right move the caret, up/down leaves the field.
    if (editing()) {
      var a = document.activeElement;
      if (k === KEY.UP || k === KEY.DOWN) {
        if (a && a.tagName === 'INPUT') {
          e.preventDefault(); e.stopImmediatePropagation();
          lastFocus = a;
          try { a.blur(); } catch (err) {}
          moveFocus(k === KEY.UP ? 'up' : 'down');
        }
        return;
      }
      if (k === KEY.BACK || k === KEY.ESC) {
        e.preventDefault(); e.stopImmediatePropagation();
        try { a.blur(); } catch (err) {}
      }
      return;
    }

    // Video focused: left/right seek instead of moving the highlight.
    var ae = document.activeElement;
    if (ae && ae.tagName === 'VIDEO' && (k === KEY.LEFT || k === KEY.RIGHT)) {
      e.preventDefault(); e.stopImmediatePropagation();
      try { ae.currentTime = Math.max(0, ae.currentTime + (k === KEY.RIGHT ? 10 : -10)); } catch (err) {}
      return;
    }

    // Pointer mode (top window only; frames always use selection navigation).
    if (TOP && mode === 'pointer') {
      var pdx = 0, pdy = 0;
      if (k === KEY.LEFT) pdx = -1; else if (k === KEY.RIGHT) pdx = 1; else if (k === KEY.UP) pdy = -1; else if (k === KEY.DOWN) pdy = 1;
      if (pdx || pdy) { e.preventDefault(); e.stopImmediatePropagation(); pointer.visible = true; movePointer(pdx, pdy); return; }
      if (k === KEY.OK) {
        e.preventDefault(); e.stopImmediatePropagation();
        clickAt(pointer.x, pointer.y);
        return;
      }
    }

    // Selection mode: arrow keys move the highlight.
    var dir = null;
    if (k === KEY.LEFT) dir = 'left';
    else if (k === KEY.RIGHT) dir = 'right';
    else if (k === KEY.UP) dir = 'up';
    else if (k === KEY.DOWN) dir = 'down';
    if (dir) {
      e.preventDefault(); e.stopImmediatePropagation();
      // Highlight on a timeline: aim along it instead of moving to a neighbour.
      if ((dir === 'left' || dir === 'right') && handleHorizontal(dir)) return;
      // Leaving the timeline vertically cancels a pending jump.
      if (scrubState) cancelScrub();
      // Inside a player frame the control bar may be hidden. Wake it, then wait a
      // moment for it to appear before looking for something to highlight.
      if (!TOP && !currentElement()) {
        wake();
        setTimeout(function () { moveFocus(dir); }, 240);
      } else {
        moveFocus(dir);
      }
      return;
    }

    if (k === KEY.OK) {
      e.preventDefault(); e.stopImmediatePropagation();
      activate();
      return;
    }

    if (k === KEY.PLAY_PAUSE || k === KEY.PLAY || k === KEY.PAUSE) {
      if (togglePlayback()) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }

    if (k === KEY.BACK || k === KEY.BACK_ALT || k === KEY.ESC) {
      e.preventDefault(); e.stopImmediatePropagation();
      // A pending jump is cancelled first; a second Back leaves the player.
      if (scrubState) {
        cancelScrub();
        notify('Seek cancelled');
        return;
      }
      // Inside a player frame: leave real fullscreen first, otherwise hand focus back to the page.
      if (!TOP) {
        try {
          if (document.fullscreenElement) { document.exitFullscreen(); return; }
          if (document.webkitFullscreenElement) { document.webkitExitFullscreen(); return; }
        } catch (err) {}
        try { window.top.postMessage({ sevenCmd: 'unfocus' }, '*'); } catch (err) {}
        return;
      }
      // Top window: an open site dialog is closed first (it is a modal, so Back must not
      // leave the page behind it), then leave fullscreen, then go back a page.
      var dlg = visibleModal();
      if (dlg) {
        var dlgItems = null;
        try { dlgItems = collect(); } catch (err0) {}
        var closePick = dlgItems ? backLikeIn(dlg, dlgItems) : null;
        var backTo = modalReturnEl || (hotEl && !dlg.contains(hotEl) ? hotEl : null);
        modalReturnEl = null;
        if (closePick && closePick.el) {
          pressEl(closePick.el);
        } else {
          // No close control found: ask the page to close its dialog with Escape.
          try {
            dlg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
            dlg.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
          } catch (err1) {}
        }
        setTimeout(function () {
          if (visibleModal()) return;
          rememberScope(null);
          if (backTo && backTo.isConnected && isVisible(backTo)) focusEl(backTo);
        }, 300);
        return;
      }
      try {
        if (document.fullscreenElement) { document.exitFullscreen(); return; }
        if (document.webkitFullscreenElement) { document.webkitExitFullscreen(); return; }
      } catch (err) {}
      if (history.length > 1) history.back();
      else location.href = HOME;
      return;
    }
  }

  window.addEventListener('keydown', handleKey, true);

  function leaveFrame() {
    if (!TOP) return;
    showSeekOsd(null);
    var active = document.activeElement;
    if (isFrame(active)) {
      try { active.blur(); } catch (e) {}
      try { window.focus(); } catch (e) {}
    }
    if (topReturnEl && topReturnEl.isConnected && !isFrame(topReturnEl) && isVisible(topReturnEl)) {
      focusEl(topReturnEl);
    } else if (document.body) {
      try { document.body.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  function syncFullscreenUi() {
    if (!TOP || !ui.root) return;
    var fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs && !/^(VIDEO|IFRAME)$/i.test(fs.tagName) && fs !== ui.root) {
      if (ui.root.parentNode !== fs) fs.appendChild(ui.root);
    } else if (document.body && ui.root.parentNode !== document.body) {
      document.body.appendChild(ui.root);
    }
  }

  if (TOP) {
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.sevenMoviesBlocked) {
        blocked++;
        if (ui.count) ui.count.textContent = blocked;
        return;
      }
      if (d.sevenPong) {
        var frames = document.querySelectorAll('iframe, frame');
        for (var fi = 0; fi < frames.length; fi++) {
          try { if (frames[fi].contentWindow === e.source) frames[fi].__sevenOk = true; } catch (err) {}
        }
        return;
      }
      if (d.sevenToast) { if (ui.toast) toast(String(d.sevenToast)); return; }
      if (d.sevenOsd !== undefined) { showSeekOsd(d.sevenOsd); return; }
      if (d.sevenCmd === 'bar') openBar();
      else if (d.sevenCmd === 'home') location.href = HOME;
      else if (d.sevenCmd === 'mode') toggleMode();
      else if (d.sevenCmd === 'seek' && typeof d.delta === 'number') { seekAnywhere(d.delta); }
      else if (d.sevenCmd === 'unfocus') leaveFrame();
      else if (d.sevenCmd === 'back') { if (history.length > 1) history.back(); else location.href = HOME; }
    });
    document.addEventListener('fullscreenchange', syncFullscreenUi);
    document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
  } else {
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (!d || typeof d !== 'object') return;
      if (d.sevenPing) {
        try { window.top.postMessage({ sevenPong: 1 }, '*'); } catch (e) {}
        return;
      }
      if (d.sevenSeek && typeof d.sevenSeek === 'number') {
        wake();
        seekInFrame(d.sevenSeek);
        return;
      }
      if (d.sevenOpenJump) {
        lastActivity = Date.now();
        wake();
        openJumpMode();
        return;
      }
      if (d.sevenEnter) {
        lastActivity = Date.now();
        // Forget any highlight left over from a previous visit so the jump box opens fresh.
        if (virtualEl && !isScrubTrack(virtualEl)) {
          try { virtualEl.classList.remove('sevenmovies-hot'); } catch (e) {}
          virtualEl = null;
        }
        wake();
        setTimeout(wake, 120);
        // Open our own big Jump box straight away so Left/Right can aim at any point.
        // The player may still be loading, so retry briefly; if the user has already
        // moved the highlight to a button, leave them to the normal button navigation.
        var tries = 0;
        (function tryOpenJump() {
          tries++;
          if (jumpMode) return;
          if (tries > 1 && virtualEl && !isScrubTrack(virtualEl)) return;
          if (openJumpMode(true)) return;
          if (tries < 20) setTimeout(tryOpenJump, 300);
        })();
      }
    });
    // Keep a player's auto-hiding control bar open while the user is navigating this frame.
    setInterval(function () {
      try {
        if (Date.now() - lastActivity > 15000) return;
        if (!document.hasFocus || !document.hasFocus()) return;
        if (document.visibilityState === 'hidden') return;
        wake();
      } catch (e) {}
    }, 1200);
  }

  // Keep the red ring attached to the same control when the page re-renders its DOM.
  // A DOM observer catches full re-renders inside popups immediately (the player rebuilds
  // its quality / subtitle menu when the track list arrives), the timer catches CSS-only
  // hides (a settings page sliding out).
  setInterval(function () {
    try { keepHot(); } catch (e) {}
  }, 300);
  if (!TOP && typeof MutationObserver === 'function') {
    try {
      var hotObs = new MutationObserver(function () {
        try {
          if (!hotEl) return;
          if (!hotEl.isConnected) { if (lastSig && !jumpMode) reattachHot(); return; }
          // React-style re-renders rewrite className on the same node in place, wiping the ring class.
          if (hotEl.classList && !hotEl.classList.contains('sevenmovies-hot')) hotEl.classList.add('sevenmovies-hot');
        } catch (e) {}
      });
      hotObs.observe(document.documentElement || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    } catch (e) {}
  }

  if (document.body) buildUI();
  else document.addEventListener('DOMContentLoaded', buildUI);

  window.sevenMoviesTv = {
    open: openBar, go: go, isAdUrl: isAdUrl, blocked: function () { return blocked; },
    mode: function () { return mode; }, setMode: function (m) { if (TOP && m !== mode) toggleMode(); },
    debugItems: function () { return collect().map(function (it) { return it.el; }); }
  };
})();
