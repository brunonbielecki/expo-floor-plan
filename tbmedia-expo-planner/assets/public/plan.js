/*!
 * Booth Plan — interactive exhibition floor plan. No dependencies (no jQuery); works with mouse, touch and keyboard.
 */
(function () {
	'use strict';

	var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
	var REDUCED = mq('(prefers-reduced-motion: reduce)');
	var HOVER = mq('(hover: hover) and (pointer: fine)');
	var IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
	var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

	function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

	function norm(s) {
		s = String(s == null ? '' : s).toLowerCase().replace(/ł/g, 'l');
		if (s.normalize) { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
		return s.replace(/\s+/g, ' ').trim();
	}

	function el(tag, cls, text) {
		var n = document.createElement(tag);
		if (cls) { n.className = cls; }
		if (text != null) { n.textContent = text; }
		return n;
	}

	function Plan(root) {
		var data;
		try { data = JSON.parse(root.getAttribute('data-plan')); } catch (e) { return; }
		root.__bplan = this;

		// Viewport: whole plan in flat view, isometric projection in 3D view.
		var base = data.vb && data.vb.length === 4 ? data.vb.map(Number) : [0, 0, +data.w || 1000, +data.h || 1000];
		var BX = base[0], BY = base[1];
		var W = base[2] || 1000;
		var H = base[3] || 1000;
		var booths = data.booths || {};
		var zones = data.zones || {};
		var MIN_W = W / 10;

		var map = root.querySelector('.bplan-map');
		var stage = root.querySelector('.bplan-stage');
		var svg = root.querySelector('.bplan-svg');
		var card = root.querySelector('.bplan-card');
		var hint = root.querySelector('.bplan-hint');
		var toast = root.querySelector('.bplan-toast');
		var fsBtn = root.querySelector('[data-act="fs"]');
		var isPage = root.classList.contains('bplan--page');

		var boothEls = {};
		each(root.querySelectorAll('.bplan-booth'), function (g) { boothEls[g.getAttribute('data-id')] = g; });

		if (hint) {
			hint.textContent = HOVER
				? 'Hover over a booth to see its description. Click to pin it. Ctrl + mouse wheel zooms the plan.'
				: 'Tap a booth to see its description. Spread two fingers or double-tap to zoom in.';
			if (IS_MAC && HOVER) { hint.textContent = hint.textContent.replace('Ctrl + mouse wheel', '⌘ + wheel or pinch gesture'); }
		}

		/* ---------------- Labels ---------------- */

		// Uppercase names, up to 3 lines, one font size on the whole plan.
		// The server renders an estimate; here the layout uses the real page font.
		var L = window.BoothPlanLabels;
		var mode = data.labels || 'both';
		var labeled = false;
		var mNum = null, mName = null;

		function relabel() {
			if (!L || mode === 'none') { labeled = true; return; }
			if (!mNum) {
				mNum = L.measurer(svg, 'bplan-t bplan-t--num');
				mName = L.measurer(svg, 'bplan-t bplan-t--name');
			}
			var items = Object.keys(boothEls).map(function (id) {
				var b = booths[id] || {};
				return { id: id, shape: b.shape, x: +b.x, y: +b.y, w: +b.w, h: +b.h, r: +b.r || 0, num: b.num, name: b.name, lname: b.lname || '', lrot: b.lrot || '' };
			});
			var res = L.layoutAll(items, mode, mNum, mName, null, data.align || 'center', data.lrot || 'auto', data.numPos || 'above');
			if (!res) { labeled = false; return; }
			items.forEach(function (b) {
				var host = boothEls[b.id].querySelector('.bplan-top') || boothEls[b.id];
				L.render(host, res.lines[b.id], 'bplan-t', (booths[b.id] || {}).tc || '#ffffff');
			});
			labeled = true;
		}
		relabel();
		if (document.fonts && document.fonts.ready) {
			document.fonts.ready.then(function () {
				if (mNum) { mNum.reset(); mName.reset(); }
				relabel();
			});
		}

		/* ---------------- View (viewBox) ---------------- */

		var vb = { x: BX, y: BY, w: W, h: H };
		var anim = 0;
		var raf = 0;

		function constrain(v) {
			var w = clamp(v.w, MIN_W, W);
			var h = w * H / W;
			return { x: clamp(v.x, BX, BX + W - w), y: clamp(v.y, BY, BY + H - h), w: w, h: h };
		}

		/* Scale bar: length chosen for the current zoom. */
		var scaleEl = root.querySelector('.bplan-scale');
		function fmtPl(v, d) {
			var k = Math.pow(10, d === undefined ? 2 : d);
			return String(Math.round(v * k) / k).replace(',', '.');
		}
		function updateScaleBar() {
			if (!scaleEl || !(data.scale > 0)) { return; }
			var r = svg.getBoundingClientRect();
			if (!r.width) { return; }
			var pxm = Math.min(r.width / vb.w, r.height / vb.h) * data.scale;
			var len = 0.5;
			[0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].forEach(function (n) { if (n * pxm <= 130) { len = n; } });
			scaleEl.querySelector('.bplan-scale__bar').style.width = Math.max(8, Math.round(len * pxm)) + 'px';
			scaleEl.querySelector('.bplan-scale__t').textContent = fmtPl(len) + ' m';
			scaleEl.hidden = false;
		}

		function setVB(v) {
			vb = constrain(v);
			svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].map(function (n) { return Math.round(n * 100) / 100; }).join(' '));
			root.classList.toggle('is-zoomed', vb.w < W - 0.5);
			updateScaleBar();
			if (!card.hidden && activeId) {
				cancelAnimationFrame(raf);
				raf = requestAnimationFrame(function () { placeCard(activeId); });
			}
		}

		function isZoomed() { return vb.w < W - 0.5; }

		function geom(w) {
			var r = svg.getBoundingClientRect();
			var h = w * H / W;
			var s = Math.min(r.width / w, r.height / h) || 1;
			return { r: r, s: s, ox: (r.width - w * s) / 2, oy: (r.height - h * s) / 2 };
		}

		function toSvg(cx, cy) {
			var g = geom(vb.w);
			return { x: vb.x + (cx - g.r.left - g.ox) / g.s, y: vb.y + (cy - g.r.top - g.oy) / g.s };
		}

		/** New view of width w in which plan point P sits under screen point (cx, cy). */
		function zoomAt(w, P, cx, cy) {
			w = clamp(w, MIN_W, W);
			var g = geom(w);
			return constrain({ x: P.x - (cx - g.r.left - g.ox) / g.s, y: P.y - (cy - g.r.top - g.oy) / g.s, w: w });
		}

		function animateTo(t, done) {
			t = constrain(t);
			cancelAnimationFrame(anim);
			if (REDUCED) { setVB(t); if (done) { done(); } return; }
			var from = vb;
			var t0 = performance.now();
			var D = 280;
			function step(now) {
				var k = Math.min(1, (now - t0) / D);
				var e = 1 - Math.pow(1 - k, 3);
				setVB({ x: from.x + (t.x - from.x) * e, y: from.y + (t.y - from.y) * e, w: from.w + (t.w - from.w) * e });
				if (k < 1) { anim = requestAnimationFrame(step); } else if (done) { done(); }
			}
			anim = requestAnimationFrame(step);
		}

		function zoomBy(f) {
			var cx = vb.x + vb.w / 2;
			var cy = vb.y + vb.h / 2;
			var w = clamp(vb.w / f, MIN_W, W);
			animateTo({ x: cx - w / 2, y: cy - w * H / W / 2, w: w });
		}

		function reset() { animateTo({ x: BX, y: BY, w: W }); }

		function smartZoom(cx, cy) {
			if (vb.w <= MIN_W * 1.05) { reset(); return; }
			animateTo(zoomAt(vb.w / 2, toSvg(cx, cy), cx, cy));
		}

		/* ---------------- Message ---------------- */

		var toastT = 0;
		function flash(msg) {
			if (!toast || toast.classList.contains('is-on')) { return; }
			toast.textContent = msg;
			toast.classList.add('is-on');
			clearTimeout(toastT);
			toastT = setTimeout(function () { toast.classList.remove('is-on'); }, 1500);
		}

		/* ---------------- Exhibitor card ---------------- */

		var activeId = null;
		var pinned = null;

		function setActive(id) {
			if (activeId && boothEls[activeId]) { boothEls[activeId].classList.remove('is-active'); }
			activeId = id;
			if (id && boothEls[id]) { boothEls[id].classList.add('is-active'); }
		}

		function buildCard(id) {
			var b = booths[id];
			card.innerHTML = '';
			card.__id = id;
			card.classList.toggle('is-free', !b.name);
			card.setAttribute('role', 'dialog');
			card.setAttribute('aria-label', b.name || 'Free booth');

			var x = el('button', 'bplan-card__x', '×');
			x.type = 'button';
			x.setAttribute('aria-label', 'Close description');
			x.addEventListener('click', function () {
				var g = boothEls[id];
				hideCard();
				if (g) { try { g.focus({ preventScroll: true }); } catch (e) {} }
			});
			card.appendChild(x);

			// Logo in a 1:1 square (file proportions do not matter).
			var logo = null;
			if (b.logo) {
				logo = el('div', 'bplan-card__logo');
				var img = el('img');
				img.src = b.logo;
				img.alt = '';
				img.loading = 'lazy';
				img.decoding = 'async';
				img.onerror = function () { if (logo.parentNode) { logo.parentNode.removeChild(logo); } card.classList.remove('has-logo'); };
				logo.appendChild(img);
			}
			var row = data.cardLayout === 'horizontal';
			var logoAbove = !row && data.logoPos === 'above';
			card.classList.toggle('is-row', row);
			card.classList.toggle('has-logo', !!logo);

			var head = el('div', 'bplan-card__head');
			if (logo && !row && !logoAbove) { head.appendChild(logo); }
			var box = el('div', 'bplan-card__titles');
			if (b.num) {
				var num = el('span', 'bplan-card__num', 'Booth ' + b.num);
				num.style.background = b.color;
				num.style.color = b.tc;
				box.appendChild(num);
			}
			box.appendChild(el('strong', 'bplan-card__name', b.name || 'Free booth'));
			var z = b.zone && zones[b.zone];
			if (z && z.name) {
				var zl = el('span', 'bplan-card__zone', z.name);
				zl.style.setProperty('--bplan-zone', z.color);
				box.appendChild(zl);
			}
			if (data.dims && data.scale > 0 && b.w) {
				// Dimensions in metres (approximate, from the drawing).
				var sc = data.scale, wm = b.w / sc, hm = b.h / sc;
				var ak = { circle: Math.PI / 4, ellipse: Math.PI / 4, triangle: 0.5, diamond: 0.5, hexagon: 0.75, octagon: 0.8284 }[b.shape] || 1;
				var dimTxt = (b.shape === 'circle' ? 'Diameter ' + fmtPl(wm, 1) + ' m' : 'Dimensions ' + fmtPl(wm, 1) + ' × ' + fmtPl(hm, 1) + ' m')
					+ ', approx. ' + fmtPl(wm * hm * ak, 1) + ' m²';
				box.appendChild(el('span', 'bplan-card__dims', dimTxt));
			}
			head.appendChild(box);

			// Horizontal layout: logo left, content right. Vertical: stacked.
			var body = card;
			if (row) {
				var cols = el('div', 'bplan-card__row');
				if (logo) { cols.appendChild(logo); }
				body = el('div', 'bplan-card__body');
				cols.appendChild(body);
				card.appendChild(cols);
			}
			body.appendChild(head);
			if (logo && logoAbove) {
				logo.classList.add('bplan-card__logo--above');
				body.appendChild(logo);
			}

			if (b.desc) {
				body.appendChild(el('p', 'bplan-card__desc', b.desc));
			}
			// Same exhibitor at other booths (e.g. in several zones).
			var same = b.name ? Object.keys(booths).filter(function (o) {
				return o !== id && booths[o].name && norm(booths[o].name) === norm(b.name);
			}) : [];
			if (same.length) {
				same.sort(function (a, c) { return String(booths[a].num).localeCompare(String(booths[c].num), 'en', { numeric: true }); });
				var also = el('div', 'bplan-card__also');
				also.appendChild(el('span', 'bplan-card__also-t', same.length === 1 ? 'This exhibitor also has booth:' : 'This exhibitor also has booths:'));
				same.forEach(function (o) {
					var ob = booths[o], oz = ob.zone && zones[ob.zone];
					var jb = el('button', 'bplan-card__jump');
					jb.type = 'button';
					var jn = el('span', 'bplan-card__jump-num', ob.num || '•');
					jn.style.background = ob.color;
					jn.style.color = ob.tc;
					jb.appendChild(jn);
					jb.appendChild(el('span', 'bplan-card__jump-t', oz && oz.name ? oz.name : 'Show on the plan'));
					jb.setAttribute('aria-label', 'Show booth ' + (ob.num || '') + (oz && oz.name ? ', ' + oz.name : ''));
					jb.addEventListener('click', function () { focusBooth(o); });
					also.appendChild(jb);
				});
				body.appendChild(also);
			}
			if (b.link && !/^\s*(javascript|data|vbscript):/i.test(b.link)) {
				var a = el('a', 'bplan-card__link', 'Exhibitor website');
				a.href = b.link;
				a.target = '_blank';
				a.rel = 'noopener noreferrer';
				body.appendChild(a);
			}
		}

		function showCard(id, pin) {
			if (!booths[id]) { return; }
			if (card.__id !== id) { buildCard(id); }
			card.hidden = false;
			card.classList.toggle('is-pinned', !!pin);
			pinned = pin ? id : null;
			setActive(id);
			placeCard(id);
			if (pin && root.classList.contains('is-narrow')) {
				var r = card.getBoundingClientRect();
				if (r.bottom > window.innerHeight || r.top < 0) {
					card.scrollIntoView({ block: 'nearest', behavior: REDUCED ? 'auto' : 'smooth' });
				}
			}
		}

		function hideCard() {
			card.hidden = true;
			card.classList.remove('is-pinned');
			pinned = null;
			setActive(null);
		}

		function togglePin(id) {
			if (pinned === id) { hideCard(); } else { showCard(id, true); }
		}

		function placeCard(id) {
			var g = boothEls[id];
			if (card.hidden || !g) { return; }
			if (root.classList.contains('is-narrow') && card.classList.contains('is-pinned')) {
				card.style.left = '';
				card.style.top = '';
				return;
			}
			var br = g.getBoundingClientRect();
			var mr = map.getBoundingClientRect();
			var cw = card.offsetWidth;
			var ch = card.offsetHeight;
			var gap = 12;
			var pad = 8;
			var left;
			var top;
			var side = true;

			if (mr.right - br.right >= cw + gap + pad) {
				left = br.right - mr.left + gap;
			} else if (br.left - mr.left >= cw + gap + pad) {
				left = br.left - mr.left - cw - gap;
			} else {
				side = false;
				left = br.left - mr.left + br.width / 2 - cw / 2;
				var below = br.bottom - mr.top + gap;
				var above = br.top - mr.top - ch - gap;
				top = (below + ch <= mr.height - pad || above < pad) ? below : above;
			}
			if (side) {
				top = br.top - mr.top + br.height / 2 - ch / 2;
				top = clamp(top, pad, Math.max(pad, mr.height - ch - pad));
			}
			left = clamp(left, pad, Math.max(pad, mr.width - cw - pad));
			card.style.left = Math.round(left) + 'px';
			card.style.top = Math.round(top) + 'px';
		}

		/* ---------------- Booths: hover, click, keyboard ---------------- */

		var gesture = null;
		var pointers = {};
		var moved = false;
		var suppressClick = false;

		Object.keys(boothEls).forEach(function (id) {
			var g = boothEls[id];
			g.addEventListener('pointerenter', function (e) {
				if (e.pointerType !== 'mouse' || pinned || moved) { return; }
				showCard(id, false);
			});
			g.addEventListener('pointerleave', function (e) {
				if (e.pointerType !== 'mouse' || pinned) { return; }
				hideCard();
			});
			g.addEventListener('focus', function () {
				if (!pinned) { showCard(id, false); }
			});
			g.addEventListener('blur', function () {
				if (!pinned && activeId === id) { hideCard(); }
			});
			g.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					togglePin(id);
				}
			});
		});

		stage.addEventListener('click', function (e) {
			if (suppressClick) { suppressClick = false; return; }
			if (e.target.closest('.bplan-controls')) { return; }
			var g = e.target.closest('.bplan-booth');
			if (g) { togglePin(g.getAttribute('data-id')); } else { hideCard(); }
		});

		stage.addEventListener('dblclick', function (e) {
			if (e.target.closest('.bplan-booth, .bplan-controls')) { return; }
			e.preventDefault();
			smartZoom(e.clientX, e.clientY);
		});

		/* ---------------- Panning and pinching ---------------- */

		function pts() {
			return Object.keys(pointers).map(function (k) { return pointers[k]; });
		}

		function startPinch() {
			var p = pts();
			var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
			var mx = (p[0].x + p[1].x) / 2;
			var my = (p[0].y + p[1].y) / 2;
			cancelAnimationFrame(anim);
			gesture = { type: 'pinch', d0: d, vb0: vb, P: toSvg(mx, my) };
			moved = true;
			suppressClick = true;
			hideCard();
		}

		stage.addEventListener('pointerdown', function (e) {
			if (e.target.closest('.bplan-controls')) { return; }
			if (e.pointerType === 'mouse' && e.button !== 0) { return; }
			suppressClick = false;
			pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
			var n = Object.keys(pointers).length;
			if (n === 1) {
				gesture = { type: 'pan', sx: e.clientX, sy: e.clientY, vb0: vb };
				moved = false;
			} else if (n === 2) {
				startPinch();
			}
		});

		stage.addEventListener('pointermove', function (e) {
			if (!pointers[e.pointerId]) { return; }
			pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
			if (!gesture) { return; }

			if (gesture.type === 'pinch') {
				var p = pts();
				if (p.length < 2) { return; }
				var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
				var mx = (p[0].x + p[1].x) / 2;
				var my = (p[0].y + p[1].y) / 2;
				setVB(zoomAt(gesture.vb0.w * gesture.d0 / d, gesture.P, mx, my));
				e.preventDefault();
				return;
			}

			var dx = e.clientX - gesture.sx;
			var dy = e.clientY - gesture.sy;
			if (!moved) {
				if (Math.abs(dx) + Math.abs(dy) < 6 || !isZoomed()) { return; }
				moved = true;
				cancelAnimationFrame(anim);
				try { stage.setPointerCapture(e.pointerId); } catch (err) {}
				root.classList.add('is-panning');
				if (!pinned) { hideCard(); }
			}
			var g = geom(gesture.vb0.w);
			setVB({ x: gesture.vb0.x - dx / g.s, y: gesture.vb0.y - dy / g.s, w: gesture.vb0.w });
		});

		var lastTap = null;
		function endPointer(e) {
			if (!pointers[e.pointerId]) { return; }
			delete pointers[e.pointerId];
			var n = Object.keys(pointers).length;

			if (gesture && gesture.type === 'pinch') {
				if (n === 1) {
					var rest = pts()[0];
					gesture = { type: 'pan', sx: rest.x, sy: rest.y, vb0: vb };
					moved = true;
				} else if (n === 0) {
					gesture = null;
				}
				return;
			}

			if (gesture && gesture.type === 'pan' && moved) { suppressClick = true; }
			root.classList.remove('is-panning');

			if (e.type === 'pointerup' && e.pointerType === 'touch' && !moved) {
				var now = Date.now();
				if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
					lastTap = null;
					if (!e.target.closest('.bplan-booth, .bplan-controls')) {
						suppressClick = true;
						smartZoom(e.clientX, e.clientY);
					}
				} else {
					lastTap = { t: now, x: e.clientX, y: e.clientY };
				}
			}
			if (n === 0) {
				gesture = null;
				setTimeout(function () { moved = false; }, 0);
			}
		}
		stage.addEventListener('pointerup', endPointer);
		stage.addEventListener('pointercancel', endPointer);

		/* ---------------- Mouse wheel ---------------- */

		stage.addEventListener('wheel', function (e) {
			var free = isPage || root.classList.contains('is-fs');
			if (!(e.ctrlKey || e.metaKey || free)) {
				flash(IS_MAC ? 'Hold ⌘ and scroll to zoom the plan' : 'Hold Ctrl and scroll to zoom the plan');
				return;
			}
			e.preventDefault();
			cancelAnimationFrame(anim);
			var dy = e.deltaY * (e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1));
			var f = Math.exp(-clamp(dy, -300, 300) * 0.0018);
			setVB(zoomAt(vb.w / f, toSvg(e.clientX, e.clientY), e.clientX, e.clientY));
		}, { passive: false });

		/* ---------------- Buttons ---------------- */

		each(root.querySelectorAll('.bplan-controls [data-act]'), function (btn) {
			btn.addEventListener('click', function () {
				var act = btn.getAttribute('data-act');
				if (act === 'in') { zoomBy(1.6); }
				else if (act === 'out') { zoomBy(1 / 1.6); }
				else if (act === 'reset') { reset(); }
				else if (act === 'fs') { toggleFs(); }
			});
		});

		/* ---------------- Full screen ---------------- */

		var fakeFs = false;
		function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }

		function setFsState(on) {
			root.classList.toggle('is-fs', on);
			if (fsBtn) {
				fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
				fsBtn.setAttribute('title', on ? 'Exit full screen' : 'Full screen');
			}
			hideCard();
		}

		function enterFake() {
			fakeFs = true;
			document.documentElement.classList.add('bplan-lock');
			setFsState(true);
		}

		function toggleFs() {
			if (root.classList.contains('is-fs')) {
				if (fakeFs) {
					fakeFs = false;
					document.documentElement.classList.remove('bplan-lock');
					setFsState(false);
				} else if (document.exitFullscreen) {
					document.exitFullscreen();
				} else if (document.webkitExitFullscreen) {
					document.webkitExitFullscreen();
				}
				return;
			}
			var req = root.requestFullscreen || root.webkitRequestFullscreen;
			if (!req) { enterFake(); return; }
			try {
				var p = req.call(root);
				if (p && p.catch) { p.catch(enterFake); }
			} catch (err) { enterFake(); }
		}

		function onFsChange() { if (!fakeFs) { setFsState(fsElement() === root); } }
		document.addEventListener('fullscreenchange', onFsChange);
		document.addEventListener('webkitfullscreenchange', onFsChange);

		/* ---------------- Keyboard ---------------- */

		root.addEventListener('keydown', function (e) {
			var tag = (e.target.tagName || '').toLowerCase();
			if (e.key === 'Escape') {
				if (pinned || !card.hidden) { hideCard(); return; }
				if (fakeFs) { toggleFs(); }
				return;
			}
			if (tag === 'input' || tag === 'textarea') { return; }
			if (e.key === '+' || e.key === '=') { zoomBy(1.6); e.preventDefault(); }
			else if (e.key === '-' || e.key === '_') { zoomBy(1 / 1.6); e.preventDefault(); }
			else if (e.key === '0') { reset(); e.preventDefault(); }
		});

		document.addEventListener('pointerdown', function (e) {
			if (pinned && !root.contains(e.target)) { hideCard(); }
		});

		/* ---------------- List and search ---------------- */

		function focusBooth(id) {
			var g = boothEls[id];
			if (!g) { return; }
			var bb;
			try { bb = g.getBBox(); } catch (err) { return; }
			var tw = clamp(Math.max(bb.width, bb.height * W / H) * 3.2, MIN_W, W);
			var cx = bb.x + bb.width / 2;
			var cy = bb.y + bb.height / 2;

			if (!root.classList.contains('is-fs') && !isPage) {
				var sr = stage.getBoundingClientRect();
				if (sr.top < 0 || sr.bottom > window.innerHeight) {
					stage.scrollIntoView({ block: sr.height > window.innerHeight ? 'start' : 'center', behavior: REDUCED ? 'auto' : 'smooth' });
				}
			}
			hideCard();
			animateTo({ x: cx - tw / 2, y: cy - tw * H / W / 2, w: tw }, function () {
				showCard(id, true);
			});
		}
		this.focusBooth = focusBooth;

		var input = root.querySelector('.bplan-search__input');
		var empty = root.querySelector('.bplan-list__empty');
		var items = root.querySelectorAll('.bplan-item');
		var index = {};
		Object.keys(booths).forEach(function (id) {
			var z = booths[id].zone && zones[booths[id].zone];
			index[id] = ' ' + norm(booths[id].num) + ' ' + norm(booths[id].name) + ' ' + norm(z ? z.name : '');
		});
		var groups = root.querySelectorAll('.bplan-group');
		var zoneBtns = root.querySelectorAll('.bplan-zone');
		var activeZone = null;

		/* Zone: highlight its booths and fit the view to it. */
		function showZone(zid) {
			if (input && input.value) { input.value = ''; filter(); }
			activeZone = activeZone === zid ? null : zid;
			each(zoneBtns, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-zone') === activeZone ? 'true' : 'false'); });
			root.classList.toggle('is-filtering', !!activeZone);
			var box = null;
			Object.keys(boothEls).forEach(function (id) {
				var on = !!activeZone && booths[id] && booths[id].zone === activeZone;
				boothEls[id].classList.toggle('is-match', on);
				if (on) {
					var bb;
					try { bb = boothEls[id].getBBox(); } catch (err) { return; }
					box = box
						? { x1: Math.min(box.x1, bb.x), y1: Math.min(box.y1, bb.y), x2: Math.max(box.x2, bb.x + bb.width), y2: Math.max(box.y2, bb.y + bb.height) }
						: { x1: bb.x, y1: bb.y, x2: bb.x + bb.width, y2: bb.y + bb.height };
				}
			});
			hideCard();
			if (!activeZone || !box) { reset(); return; }
			var pad = Math.max(box.x2 - box.x1, (box.y2 - box.y1) * W / H) * 0.15 + MIN_W * 0.2;
			var tw = clamp(Math.max(box.x2 - box.x1, (box.y2 - box.y1) * W / H) + pad * 2, MIN_W, W);
			var cx = (box.x1 + box.x2) / 2, cy = (box.y1 + box.y2) / 2;
			if (!root.classList.contains('is-fs') && !isPage) {
				var sr = stage.getBoundingClientRect();
				if (sr.top < 0 || sr.bottom > window.innerHeight) {
					stage.scrollIntoView({ block: sr.height > window.innerHeight ? 'start' : 'center', behavior: REDUCED ? 'auto' : 'smooth' });
				}
			}
			animateTo({ x: cx - tw / 2, y: cy - tw * H / W / 2, w: tw });
		}
		each(zoneBtns, function (b) {
			b.addEventListener('click', function () { showZone(b.getAttribute('data-zone')); });
		});

		each(items, function (btn) {
			btn.addEventListener('click', function () { focusBooth(btn.getAttribute('data-id')); });
		});

		function filter() {
			var q = norm(input.value);
			var any = false;
			if (q && activeZone) {
				activeZone = null;
				each(zoneBtns, function (b) { b.setAttribute('aria-pressed', 'false'); });
			}
			root.classList.toggle('is-filtering', !!q);
			Object.keys(boothEls).forEach(function (id) {
				boothEls[id].classList.toggle('is-match', !!q && index[id] && index[id].indexOf(q) !== -1);
			});
			each(items, function (btn) {
				var id = btn.getAttribute('data-id');
				var show = !q || (index[id] && index[id].indexOf(q) !== -1);
				btn.parentNode.hidden = !show;
				if (show) { any = true; }
			});
			each(groups, function (g) { g.hidden = !g.querySelector('li:not([hidden])'); });
			if (empty) { empty.hidden = any; }
		}

		if (input) {
			input.addEventListener('input', filter);
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					var first = null;
					each(items, function (btn) { if (!first && !btn.parentNode.hidden) { first = btn; } });
					if (first) { first.click(); }
				} else if (e.key === 'Escape' && input.value) {
					e.stopPropagation();
					input.value = '';
					input.dispatchEvent(new Event('input'));
				}
			});
		}

		/* ---------------- Size ---------------- */

		function onResize() {
			var w = root.getBoundingClientRect().width;
			root.classList.toggle('is-narrow', w > 0 && w < 640);
			root.classList.toggle('is-wide', w >= 1400);
			if (!labeled) { relabel(); }
			updateScaleBar();
			if (!card.hidden && activeId) { placeCard(activeId); }
		}
		if (window.ResizeObserver) {
			new ResizeObserver(onResize).observe(root);
		} else {
			window.addEventListener('resize', onResize);
		}
		onResize();

		/* ---------------- ?booth=12 in the address ---------------- */

		try {
			var want = new URLSearchParams(window.location.search).get('booth');
			if (want) {
				var nw = norm(want);
				var hit = Object.keys(booths).filter(function (id) { return norm(booths[id].num) === nw; })[0];
				if (hit) { setTimeout(function () { focusBooth(hit); }, 350); }
			}
		} catch (err) {}
	}

	function initAll() {
		each(document.querySelectorAll('.bplan[data-plan]'), function (root) {
			if (!root.__bplan) { new Plan(root); }
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initAll);
	} else {
		initAll();
	}

	// Plans inserted dynamically (page builder previews, AJAX tabs).
	if (window.MutationObserver) {
		var pending = 0;
		new MutationObserver(function () {
			if (pending) { return; }
			pending = requestAnimationFrame(function () { pending = 0; initAll(); });
		}).observe(document.documentElement, { childList: true, subtree: true });
	}

	window.BoothPlan = { init: initAll };
})();
