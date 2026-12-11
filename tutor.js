/* Tutor · recorridos guiados y lecciones de un punto. Sin dependencias; el mismo archivo sirve a todas las herramientas del Panel de Planta. */
(function () {
  'use strict';
  var C = null, KEY = 'tutor_v1_', st = { seen: [], intro: false }, fab = null, layer = null, cur = null, lastFocus = null;
  var qs = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var reduce = function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function load() { try { var o = JSON.parse(localStorage.getItem(KEY + C.app) || 'null'); if (o) st = { seen: o.seen || [], intro: !!o.intro }; } catch (e) { } }
  function save() { try { localStorage.setItem(KEY + C.app, JSON.stringify(st)); } catch (e) { } }
  function mark(id) { if (st.seen.indexOf(id) < 0) { st.seen.push(id); save(); } }
  var ICON = {
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>', q: '<circle cx="12" cy="12" r="10"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12l5 5 9-10"/>', play: '<path d="M7 4l13 8-13 8z"/>', book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>'
  };
  var ic = function (n) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICON[n] || '') + '</svg>'; };
  var isJefe = function () { try { return !!(C.isJefe && C.isJefe()); } catch (e) { return false; } };
  var okAud = function (x) { return !x.aud || x.aud === 'all' || (x.aud === 'jefe' ? isJefe() : true); };

  /* ---- escenas animadas (mini maquetas) ---- */
  function scene(s) {
    if (!s) return '';
    var k = s.k, h = '';
    if (k === 'tap') h = '<div class="tu-seg">' + s.o.map(function (t, i) { return '<span class="' + (i === (s.p || 0) ? 'tu-pick' : '') + '">' + esc(t) + '</span>'; }).join('') + '</div><i class="tu-finger" style="--tx:' + (s.p ? 72 : 28) + '%"></i>';
    else if (k === 'type') h = '<div class="tu-lbl">' + esc(s.l) + '</div><div class="tu-input"><span class="tu-typed" style="--n:' + String(s.v).length + '">' + esc(s.v) + '</span><i class="tu-caret"></i></div>' + (s.ok ? '<div class="tu-okline">' + ic('check') + esc(s.ok) + '</div>' : '');
    else if (k === 'ring') h = '<div class="tu-ringw"><svg viewBox="0 0 120 120"><circle class="tu-rb" cx="60" cy="60" r="44"/><circle class="tu-rf" cx="60" cy="60" r="44" transform="rotate(-90 60 60)"/></svg><b class="tu-rt">' + esc(s.v || '98 %') + '</b></div>';
    else if (k === 'sem') h = '<div class="tu-sem">' + s.o.map(function (o, i) { return '<div class="tu-s' + i + '"><i></i><b>' + esc(o[0]) + '</b><span>' + esc(o[1]) + '</span></div>'; }).join('') + '</div>';
    else if (k === 'list') h = '<div class="tu-rows">' + s.o.map(function (t, i) { return '<div style="--i:' + i + '"><i>' + ic('check') + '</i><span>' + esc(t) + '</span></div>'; }).join('') + '</div>';
    else if (k === 'toggle') h = '<div class="tu-tg"><span>' + esc(s.l) + '</span><u><i></i></u></div>';
    else if (k === 'card') h = '<div class="tu-mock">' + s.o.map(function (t, i) { return '<div style="--i:' + i + '">' + esc(t) + '</div>'; }).join('') + '</div>';
    return '<div class="tu-scene tu-sc-' + k + '" aria-hidden="true">' + h + '</div>';
  }

  /* ---- capa y utilidades ---- */
  function ensureLayer() { if (layer) return layer; layer = document.createElement('div'); layer.className = 'tu-layer'; layer.hidden = true; document.body.appendChild(layer); return layer; }
  function closeAll(focus) { if (layer) { layer.hidden = true; layer.innerHTML = ''; layer.className = 'tu-layer'; } cur = null; document.documentElement.classList.remove('tu-lock'); window.removeEventListener('resize', place); stopLoop(); document.removeEventListener('keydown', onKey, true); if (focus !== false && lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) { } } refresh(); }
  function onKey(e) { if (!cur) return; if (e.key === 'Escape') { e.preventDefault(); closeAll(); } else if (cur.type === 'tour') { if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } } }
  function tab(el) { if (!el) return; var f = el.querySelector('button,[href],[tabindex]'); if (f) f.focus(); }

  /* ---- centro de ayuda ---- */
  function hub() {
    lastFocus = document.activeElement; var L = ensureLayer(); L.className = 'tu-layer tu-hubw'; L.hidden = false;
    var tours = (C.tours || []).filter(okAud), lessons = (C.lessons || []).filter(okAud), all = tours.concat(lessons), done = all.filter(function (x) { return st.seen.indexOf(x.id) >= 0; }).length, pct = all.length ? Math.round(done / all.length * 100) : 0;
    var card = function (x, kind) { var v = st.seen.indexOf(x.id) >= 0; return '<button class="tu-item' + (v ? ' tu-done' : '') + '" data-tu-' + kind + '="' + esc(x.id) + '"><span class="tu-ico">' + ic(kind === 'tour' ? 'play' : 'book') + '</span><span class="tu-tx"><b>' + esc(x.t) + '</b><small>' + esc(x.d || '') + (x.min ? ' · ' + esc(x.min) : '') + '</small></span><span class="tu-chk">' + (v ? ic('check') : '') + '</span></button>'; };
    var sect = function (label, arr, kind) { return arr.length ? '<h4>' + label + '</h4>' + arr.map(function (x) { return card(x, kind); }).join('') : ''; };
    var op = lessons.filter(function (x) { return x.aud !== 'jefe'; }), jf = lessons.filter(function (x) { return x.aud === 'jefe'; });
    L.innerHTML = '<div class="tu-dim" data-tu-close></div><section class="tu-sheet" role="dialog" aria-modal="true" aria-label="Aprende"><div class="tu-grab"></div><header><div><h3>Aprende</h3><p>Recorridos y lecciones cortas. Cuando quieras.</p></div><button class="tu-x" data-tu-close aria-label="Cerrar">' + ic('x') + '</button></header>'
      + '<div class="tu-prog"><div class="tu-ptrack"><i style="width:' + pct + '%"></i></div><span>' + done + ' de ' + all.length + ' vistas</span></div>'
      + '<div class="tu-scroll">' + sect('Recorridos', tours, 'tour') + sect('Lecciones de un punto', op, 'lesson') + sect('Para jefes', jf, 'lesson') + '</div></section>';
    document.addEventListener('keydown', onKey, true); cur = { type: 'hub' }; document.documentElement.classList.add('tu-lock'); tab(qs('.tu-x', L));
  }

  /* ---- lección ---- */
  function lesson(id) {
    var x = (C.lessons || []).filter(function (l) { return l.id === id; })[0]; if (!x) return; if (!cur) lastFocus = document.activeElement;
    var L = ensureLayer(); L.className = 'tu-layer tu-lessonw'; L.hidden = false;
    var i = 0, steps = x.steps || [];
    L.innerHTML = '<div class="tu-dim" data-tu-close></div><section class="tu-card tu-lesson" role="dialog" aria-modal="true" aria-label="' + esc(x.t) + '"><header><span class="tu-tag">Lección de 1 punto' + (x.min ? ' · ' + esc(x.min) : '') + '</span><button class="tu-x" data-tu-close aria-label="Cerrar">' + ic('x') + '</button></header><h3>' + esc(x.t) + '</h3>' + scene(x.scene)
      + (x.blocks ? '<div class="tu-blocks">' + x.blocks.map(function (b, n) { return '<div style="--i:' + n + '"><b>' + esc(b[0]) + '</b><p>' + b[1] + '</p></div>'; }).join('') + '</div>' : '<ol class="tu-steps">' + steps.map(function (s, n) { return '<li style="--i:' + n + '"><span>' + (n + 1) + '</span><p>' + s + '</p></li>'; }).join('') + '</ol>') + dynBox(x) + (x.tip ? '<div class="tu-tip">' + ic('q') + '<p>' + x.tip + '</p></div>' : '')
      + '<footer><button class="tu-btn" data-tu-done="' + esc(x.id) + '">Entendido</button></footer></section>';
    cur = { type: 'lesson', id: id }; document.addEventListener('keydown', onKey, true); document.documentElement.classList.add('tu-lock'); tab(qs('.tu-btn', L));
  }

  function dynBox(x) { if (!x.dyn) return ''; var h = ''; try { h = x.dyn(); } catch (e) { h = ''; } return h ? '<div class="tu-dyn"><b>Con los datos de hoy</b><p>' + h + '</p></div>' : ''; }

  /* ---- recorrido con foco ---- */
  function tour(id) {
    var t = (C.tours || []).filter(function (x) { return x.id === id; })[0]; if (!t) return; if (!cur) lastFocus = document.activeElement;
    var L = ensureLayer(); L.className = 'tu-layer tu-tourw'; L.hidden = false; cur = { type: 'tour', id: id, t: t, i: -1 };
    L.innerHTML = '<div class="tu-hole" hidden></div><section class="tu-tip2 tu-card" role="dialog" aria-modal="true"></section>';
    document.addEventListener('keydown', onKey, true); window.addEventListener('resize', place); document.documentElement.classList.add('tu-lock'); step(1);
  }
  function step(d) {
    if (!cur || cur.type !== 'tour') return; var n = cur.i + d, S = cur.t.steps;
    if (n >= S.length) { mark(cur.t.id); toastDone(); return closeAll(); } if (n < 0) n = 0; cur.i = n; var s = S[n];
    var go = function () { try { if (s.pre) s.pre(); } catch (e) { } render(); }; if (s.go && C.goto) { var rr; try { rr = C.goto(s.go); } catch (e) { } Promise.resolve(rr).then(function () { setTimeout(go, 380); }, function () { setTimeout(go, 380); }); } else go();
  }
  function render() {
    if (!cur || cur.type !== 'tour') return; var s = cur.t.steps[cur.i], S = cur.t.steps, L = layer, box = qs('.tu-tip2', L), el = s.sel ? (typeof s.sel === 'function' ? s.sel() : qs(s.sel)) : null;
    if (el && el.getClientRects && !el.getClientRects().length) el = null; if (el) reveal(el);
    cur.el = el; var last = cur.i === S.length - 1;
    box.innerHTML = '<div class="tu-top"><span class="tu-tag">' + esc(cur.t.t) + '</span><button class="tu-x" data-tu-close aria-label="Salir del recorrido">' + ic('x') + '</button></div><h3>' + esc(s.t) + '</h3><p>' + s.x + '</p>' + dynBox(s)
      + '<div class="tu-nav"><div class="tu-dots" aria-label="Paso ' + (cur.i + 1) + ' de ' + S.length + '">' + (S.length > 9 ? '<span class="tu-cnt">' + (cur.i + 1) + ' / ' + S.length + '</span><span class="tu-bar"><i style="width:' + Math.round((cur.i + 1) / S.length * 100) + '%"></i></span>' : S.map(function (_, i) { return '<i class="' + (i === cur.i ? 'on' : i < cur.i ? 'past' : '') + '"></i>'; }).join('')) + '</div><div class="tu-btns">' + (cur.i ? '<button class="tu-btn sec" data-tu-prev>Atrás</button>' : '') + '<button class="tu-btn" data-tu-next>' + (last ? 'Terminar' : 'Siguiente') + '</button></div></div>';
    box.classList.remove('tu-in'); void box.offsetWidth; box.classList.add('tu-in'); cur.glide = reduce() ? 0 : 1; place(true); startLoop(); tab(qs('[data-tu-next]', box));
  }
  /* Lleva el elemento a la vista de una vez (incluye el desplazamiento lateral de las pestañas) para que el foco no tenga que perseguirlo. */
  function reveal(el) {
    var H = innerHeight, r = el.getBoundingClientRect(), tall = r.height > H * 0.5;
    try { var ti = 120; try { if (C && C.topInset) ti = C.topInset() || 120; } catch (e) { } el.style.scrollMarginTop = ti + 'px'; el.style.scrollMarginBottom = '170px'; el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'center', behavior: 'auto' }); } catch (e) { el.scrollIntoView(); }
  }
  var raf = 0;
  function startLoop() { if (raf) return; var f = function () { raf = 0; if (!cur || cur.type !== 'tour') return; place(); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function place(force) {
    if (!cur || cur.type !== 'tour') return; var hole = qs('.tu-hole', layer), box = qs('.tu-tip2', layer), el = cur.el, W = innerWidth, H = innerHeight, M = 12;
    if (!el || !document.contains(el)) { hole.hidden = true; layer.classList.add('tu-center'); box.style.cssText = ''; cur.d = null; cur.bx = null; return; }
    layer.classList.remove('tu-center'); var r = el.getBoundingClientRect(), p = 6; hole.hidden = false;
    var tgt = { l: r.left - p, t: r.top - p, w: r.width + p * 2, h: r.height + p * 2 };
    /* recorta al área visible para que un gráfico alto no se salga de la pantalla */
    var ti = 4; try { if (C && C.topInset) ti = Math.max(4, C.topInset() - 8); } catch (e) { } var t2 = Math.max(tgt.t, ti), b2 = Math.min(tgt.t + tgt.h, H - 4); tgt.t = t2; tgt.h = Math.max(24, b2 - t2);
    var l2 = Math.max(tgt.l, 4), r2 = Math.min(tgt.l + tgt.w, W - 4); tgt.l = l2; tgt.w = Math.max(24, r2 - l2);
    var d = cur.d;
    if (!d || cur.glide === 0) { d = cur.d = { l: tgt.l, t: tgt.t, w: tgt.w, h: tgt.h }; cur.glide = 0; }
    else if (cur.glide) { /* deslizamiento suave entre pasos: se acerca al destino con amortiguación; en cuanto llega, sigue al elemento sin retraso */
      var k = 0.28, near = true; ['l', 't', 'w', 'h'].forEach(function (q) { d[q] += (tgt[q] - d[q]) * k; if (Math.abs(tgt[q] - d[q]) > 0.6) near = false; });
      if (near) { cur.glide = 0; d.l = tgt.l; d.t = tgt.t; d.w = tgt.w; d.h = tgt.h; }
    }
    hole.style.transform = 'translate3d(' + d.l + 'px,' + d.t + 'px,0)'; hole.style.width = d.w + 'px'; hole.style.height = d.h + 'px';
    var bw = Math.min(380, W - M * 2); box.style.width = bw + 'px'; var bh = box.offsetHeight, below = H - (tgt.t + tgt.h), above = tgt.t, top;
    if (below >= bh + 14) top = tgt.t + tgt.h + 12; else if (above >= bh + 14) top = tgt.t - bh - 12; else top = H - bh - M;
    top = Math.max(M, Math.min(top, H - bh - M));
    var left = Math.max(M, Math.min(tgt.l + tgt.w / 2 - bw / 2, W - bw - M));
    if (!cur.bx || cur.glide === 0 && force) { cur.bx = { l: left, t: top }; }
    var bx = cur.bx, kk = cur.glide ? 0.28 : 1; bx.l += (left - bx.l) * kk; bx.t += (top - bx.t) * kk; if (Math.abs(left - bx.l) < .6 && Math.abs(top - bx.t) < .6) { bx.l = left; bx.t = top; }
    box.style.left = bx.l + 'px'; box.style.top = bx.t + 'px';
  }
  function toastDone() { var t = document.createElement('div'); t.className = 'tu-toast'; t.innerHTML = '<span>' + ic('check') + '</span><b>¡Listo! Recorrido completado</b>'; document.body.appendChild(t); setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 2200); }

  /* ---- oferta de primera vez ---- */
  function offer() {
    if (st.intro || !C.intro || qs('.tu-offer')) return; var d = document.createElement('div'); d.className = 'tu-offer tu-card'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Invitación al recorrido');
    d.innerHTML = '<span class="tu-ico">' + ic('cap') + '</span><div><b>¿Te muestro cómo funciona?</b><p>Un recorrido de 1 minuto. Es opcional y siempre lo encuentras en «Aprende».</p><div class="tu-btns"><button class="tu-btn sec" data-tu-no>Ahora no</button><button class="tu-btn" data-tu-yes>Empezar</button></div></div>';
    document.body.appendChild(d); st.intro = true; save();
    d.addEventListener('click', function (e) { var y = e.target.closest('[data-tu-yes]'), n = e.target.closest('[data-tu-no]'); if (!y && !n) return; d.classList.add('out'); setTimeout(function () { d.remove(); }, 300); if (y) setTimeout(function () { tour(C.intro); }, 250); });
  }

  /* ---- botón flotante y actualización ---- */
  function refresh() {
    if (!C) return; var show = !C.visible || C.visible(); if (!fab) { fab = document.createElement('button'); fab.className = 'tu-fab'; fab.setAttribute('aria-label', 'Aprende: recorridos y lecciones'); fab.innerHTML = ic('cap') + '<span>Aprende</span>'; fab.addEventListener('click', function () { lastFocus = fab; hub(); }); document.body.appendChild(fab); }
    fab.style.bottom = (C.fabBottom ? C.fabBottom() : 16) + 'px'; fab.hidden = !show || !!cur; if (show && C.ready && C.ready() && !cur) setTimeout(offer, 900);
  }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!C) return; var q;
    if (t.closest('[data-tu-close]')) return closeAll();
    if ((q = t.closest('[data-tu-tour]'))) { closeAll(false); return tour(q.dataset.tuTour); }
    if ((q = t.closest('[data-tu-lesson]'))) { closeAll(false); return lesson(q.dataset.tuLesson); }
    if ((q = t.closest('[data-tu-done]'))) { mark(q.dataset.tuDone); return closeAll(); }
    if (t.closest('[data-tu-next]')) return step(1); if (t.closest('[data-tu-prev]')) return step(-1);
    if ((q = t.closest('[data-tu-help]'))) { e.preventDefault(); e.stopPropagation(); lastFocus = q; return lesson(q.dataset.tuHelp); }
  }, true);
  window.Tutor = {
    init: function (cfg) { C = cfg; load(); refresh(); }, refresh: refresh, open: hub, tour: tour, lesson: lesson,
    q: function (id, label) { return '<button type="button" class="tu-q" data-tu-help="' + esc(id) + '" aria-label="' + esc(label || 'Ayuda') + '">?</button>'; }
  };
})();
