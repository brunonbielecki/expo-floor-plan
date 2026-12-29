/*!
 * Booth Plan — visual plan editor (WordPress admin).
 */
(function () {
	'use strict';

	var CFG = window.BoothPlanEd || {};
	var root = document.getElementById('bplan-ed');
	if (!root) { return; }

	var NS = 'http://www.w3.org/2000/svg';
	var XL = 'http://www.w3.org/1999/xlink';
	var SHAPES = ['rect', 'square', 'circle', 'triangle', 'hexagon', 'ellipse', 'diamond', 'octagon'];
	var L = window.BoothPlanLabels;
	var PALETTE = ['#2563eb', '#0f766e', '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed', '#475569', '#e2e8f0'];
	var NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];

	/* ================= Helpers ================= */

	function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
	function r2(n) { return Math.round(n * 100) / 100; }
	function each(list, fn) { Array.prototype.forEach.call(list, fn); }
	function $(sel) { return root.querySelector(sel); }

	function mk(tag, attrs) {
		var n = document.createElementNS(NS, tag);
		if (attrs) { Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); }
		return n;
	}

	function norm(s) {
		s = String(s == null ? '' : s).toLowerCase().replace(/ł/g, 'l');
		if (s.normalize) { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
		return s.trim();
	}

	function rgb(hex) {
		var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
		if (!m) { return [37, 99, 235]; }
		var n = parseInt(m[1], 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	function textColor(hex) {
		var c = rgb(hex);
		return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255 > 0.62 ? '#111827' : '#ffffff';
	}
	function shade(hex, amt) {
		var c = rgb(hex), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
		return '#' + c.map(function (v) {
			var s = Math.round((t - v) * p + v).toString(16);
			return s.length < 2 ? '0' + s : s;
		}).join('');
	}

	function plural(n) {
		return n === 1 ? 'booth' : 'booths';
	}

	function uid() {
		return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
	}

	function normBooth(b) {
		b = b || {};
		var o = {
			id: String(b.id || uid()),
			shape: SHAPES.indexOf(b.shape) !== -1 ? b.shape : 'rect',
			x: +b.x || 0,
			y: +b.y || 0,
			w: Math.max(0.5, +b.w || 100),
			h: Math.max(0.5, +b.h || 70),
			r: +b.r || 0,
			num: String(b.num == null ? '' : b.num),
			name: String(b.name == null ? '' : b.name),
			desc: String(b.desc == null ? '' : b.desc),
			lname: String(b.lname == null ? '' : b.lname),
			color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color.toLowerCase() : '#2563eb',
			logo: +b.logo || 0,
			link: String(b.link || ''),
			list: b.list === undefined ? 1 : (b.list ? 1 : 0),
			lrot: ['auto', 'h', 'v', 'd', 'd2', 'along'].indexOf(b.lrot) !== -1 ? b.lrot : '',
			zone: String(b.zone || '')
		};
		if (o.shape === 'circle' || o.shape === 'square') { o.h = o.w; }
		return o;
	}

	function normLayer(l) {
		l = l || {};
		var t = l.t || {};
		return {
			id: String(l.id || ('l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
			img: +l.img || 0,
			url: String(l.url || ''),
			name: String(l.name || ''),
			t: { x: +t.x || 0, y: +t.y || 0, w: +t.w || 100, h: +t.h || 100, r: +t.r || 0 },
			op: l.op === undefined ? 1 : clamp(+l.op || 0.05, 0.05, 1),
			pub: l.pub === undefined ? 1 : (l.pub ? 1 : 0),
			nat: l.nat || null,
			hid: !!l.hid
		};
	}

	function normZone(z) {
		z = z || {};
		return {
			id: String(z.id || ('z' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
			name: String(z.name == null ? '' : z.name),
			color: /^#[0-9a-f]{6}$/i.test(z.color || '') ? z.color.toLowerCase() : '#2563eb'
		};
	}

	function normHall(h) {
		h = h || {};
		var k = h.k === 'wall' ? 'wall' : 'floor';
		var pts = (h.pts || []).map(function (p) {
			return Array.isArray(p) ? { x: +p[0] || 0, y: +p[1] || 0 } : { x: +(p && p.x) || 0, y: +(p && p.y) || 0 };
		});
		var op = +h.op;
		return {
			id: String(h.id || ('h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
			k: k,
			pts: pts,
			c: /^#[0-9a-f]{6}$/i.test(h.c || '') ? h.c.toLowerCase() : (k === 'wall' ? '#334155' : '#e2e8f0'),
			wd: +h.wd > 0 ? +h.wd : 4,
			n: String(h.n == null ? '' : h.n),
			op: op >= 0.1 && op <= 1 ? op : 1,
			cl: !!h.cl && k === 'wall' && pts.length >= 3
		};
	}

	function shapeNode(b) {
		var x = b.x, y = b.y, w = b.w, h = b.h, pts;
		if (b.shape === 'circle' || b.shape === 'ellipse') {
			return mk('ellipse', { cx: r2(x + w / 2), cy: r2(y + h / 2), rx: r2(w / 2), ry: r2(h / 2) });
		}
		if (b.shape === 'diamond') {
			pts = [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]];
		} else if (b.shape === 'octagon') {
			var c8 = 0.2929;
			pts = [[x + c8 * w, y], [x + (1 - c8) * w, y], [x + w, y + c8 * h], [x + w, y + (1 - c8) * h],
				[x + (1 - c8) * w, y + h], [x + c8 * w, y + h], [x, y + (1 - c8) * h], [x, y + c8 * h]];
		}
		if (b.shape === 'triangle') {
			pts = [[x + w / 2, y], [x + w, y + h], [x, y + h]];
		} else if (!pts && b.shape === 'hexagon') {
			pts = [[x + 0.25 * w, y], [x + 0.75 * w, y], [x + w, y + h / 2], [x + 0.75 * w, y + h], [x + 0.25 * w, y + h], [x, y + h / 2]];
		}
		if (pts) {
			return mk('polygon', { points: pts.map(function (p) { return r2(p[0]) + ',' + r2(p[1]); }).join(' ') });
		}
		return mk('rect', { x: r2(x), y: r2(y), width: r2(w), height: r2(h), rx: r2(Math.min(w, h) * 0.06) });
	}

	/* ================= State ================= */

	var d0 = CFG.data || {};
	var S = {
		w: +d0.w || 1200,
		h: +d0.h || 800,
		bg: +d0.bg || 0,
		bgUrl: CFG.bgUrl || '',
		bgName: CFG.bgName || '',
		bgT: d0.bgt && +d0.bgt.w > 0 && +d0.bgt.h > 0 ? { x: +d0.bgt.x || 0, y: +d0.bgt.y || 0, w: +d0.bgt.w, h: +d0.bgt.h } : null,
		bgNat: null,
		layers: (d0.layers || []).map(normLayer),
		hall: (d0.hall || []).map(normHall),
		scale: +d0.scale > 0 ? +d0.scale : 0,
		zones: (d0.zones || []).map(normZone),
		booths: (d0.booths || []).map(normBooth),
		sel: null,
		sels: [],
		zoom: 1,
		grid: true,
		color: '#2563eb',
		autoFit: true
	};
	var logos = CFG.logos || {};
	var hist = [];
	var dirty = false;
	var submitting = false;
	var needsFit = false;
	var els = {};

	function zoneOf(b) {
		if (!b || !b.zone) { return null; }
		for (var i = 0; i < S.zones.length; i++) { if (S.zones[i].id === b.zone) { return S.zones[i]; } }
		return null;
	}

	/** Booth color: zone color or its own. */
	function col(b) {
		var z = zoneOf(b);
		return z ? z.color : b.color;
	}

	function get(id) {
		for (var i = 0; i < S.booths.length; i++) { if (S.booths[i].id === id) { return S.booths[i]; } }
		return null;
	}

	/* ================= DOM ================= */

	var canvas = $('.bplan-ed__canvas');
	var emptyMsg = $('.bplan-ed__empty');
	var hidden = document.getElementById('bplan-data');
	var form = $('.bplan-ed__form');
	var noneMsg = $('.bplan-ed__props > .bplan-ed__none');
	var listEl = $('[data-list]');
	var totalEl = $('[data-total]');
	var searchEl = $('[data-a="search"]');
	var undoBtn = $('[data-a="undo"]');
	var zoomVal = $('[data-zoom]');
	var bgRemove = $('[data-a="bg-remove"]');
	var countEl = $('[data-count]');
	var logoImg = $('[data-logo-img]');
	var logoRemove = $('[data-a="logo-remove"]');
	var swatchBox = $('[data-swatches]');
	var dimW = $('[data-dim="w"]');
	var dimH = $('[data-dim="h"]');
	var bgBtn = $('[data-a="bg"]');
	var bgAdjustBtn = $('[data-a="bg-adjust"]');
	var bgInfo = $('[data-bginfo]');
	var bgThumb = $('[data-bgthumb]');
	var bgNameEl = $('[data-bgname]');
	var adjBar = $('[data-adjust]');
	var adjScale = $('[data-adj="scale"]');
	var adjRot = $('[data-adj="rot"]');
	var adjTitle = $('[data-adjust-title]');
	var layersBox = $('[data-layers]');
	var layersEmpty = $('[data-layers-empty]');
	var groupRot = $('[data-group-rot]');
	var metersEl = $('[data-meters]');
	var scaleBtn = $('[data-a="scale"]');
	var scaleBar = $('[data-scalebar]');
	var scW = $('[data-sc="w"]');
	var scH = $('[data-sc-h]');
	var scLen = $('[data-sc="len"]');
	var scKeep = $('[data-sc="keep"]');
	var scMeasureBox = $('[data-sc-measure]');
	var scInfo = $('[data-sc-info]');
	var alignBar = $('[data-alignbar]');
	var alignTitle = $('[data-align-title]');
	var multiBox = $('[data-multi]');
	var multiCount = $('[data-multi-count]');
	var multiZone = $('[data-multi-zone]');
	var zonesBox = $('[data-zones]');
	var zonesEmpty = $('[data-zones-empty]');
	var zoneNote = $('[data-zone-note]');
	var colorsBox = $('[data-colors]');
	var F = {};
	each(root.querySelectorAll('[data-f]'), function (n) { F[n.getAttribute('data-f')] = n; });

	var svg = mk('svg', { 'class': 'bplan-ed__svg' });
	var defs = mk('defs');
	var pattern = mk('pattern', { id: 'bplan-ed-grid', patternUnits: 'userSpaceOnUse', x: 0, y: 0 });
	var patternPath = mk('path', { 'class': 'bplan-ed__gridline', fill: 'none' });
	pattern.appendChild(patternPath);
	defs.appendChild(pattern);
	var board = mk('rect', { 'class': 'bplan-ed__board', x: 0, y: 0 });
	var bgImg = mk('image', { 'class': 'bplan-ed__bg', x: 0, y: 0, preserveAspectRatio: 'xMidYMid meet' });
	var layersG = mk('g', { 'class': 'bplan-ed__layers' });
	var hallG = mk('g', { 'class': 'bplan-ed__hall' });
	var hallUI = mk('g', { 'class': 'bplan-ed__hallui' });
	var gridRect = mk('rect', { 'class': 'bplan-ed__grid', x: 0, y: 0, fill: 'url(#bplan-ed-grid)' });
	var bgOutline = mk('rect', { 'class': 'bplan-ed__bgline', fill: 'none' });
	var frame = mk('rect', { 'class': 'bplan-ed__frame', x: 0, y: 0, fill: 'none' });
	var layer = mk('g', { 'class': 'bplan-ed__layer' });
	var overlay = mk('g', { 'class': 'bplan-ed__overlay' });
	var multiLayer = mk('g', { 'class': 'bplan-ed__multisel' });
	var marquee = mk('rect', { 'class': 'bplan-ed__marquee' });
	var rulerG = mk('g', { 'class': 'bplan-ed__ruler' });
	var measureG = mk('g', { 'class': 'bplan-ed__measure' });
	marquee.style.display = 'none';
	var selBox = mk('rect', { 'class': 'bplan-ed__selbox', fill: 'none' });
	var handle = mk('rect', { 'class': 'bplan-ed__handle' });
	var rotLine = mk('line', { 'class': 'bplan-ed__rotline' });
	var rotHandle = mk('circle', { 'class': 'bplan-ed__rothandle' });
	var rotTitle = mk('title');
	rotTitle.textContent = 'Rotate (Shift = 15° steps)';
	rotHandle.appendChild(rotTitle);
	overlay.appendChild(selBox);
	overlay.appendChild(rotLine);
	overlay.appendChild(handle);
	overlay.appendChild(rotHandle);
	var angleLbl = mk('text', { 'class': 'bplan-ed__anglelbl', 'text-anchor': 'middle', 'dominant-baseline': 'central' });
	angleLbl.style.display = 'none';
	[defs, board, bgImg, layersG, hallG, gridRect, frame, bgOutline, layer, multiLayer, overlay, hallUI, marquee, rulerG, measureG, angleLbl].forEach(function (n) { svg.appendChild(n); });
	canvas.insertBefore(svg, emptyMsg);

	PALETTE.forEach(function (c) {
		var b = document.createElement('button');
		b.type = 'button';
		b.className = 'bplan-ed__swatch';
		b.style.background = c;
		b.setAttribute('data-color', c);
		b.setAttribute('aria-label', 'Color ' + c);
		swatchBox.appendChild(b);
	});

	/* ================= Grid and zoom ================= */

	/* ---------- Scale: plan units per metre ---------- */
	var NICE_M = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50];
	function hasScale() { return S.scale > 0; }
	function toM(u) { return u / S.scale; }
	function fromM(m) { return m * S.scale; }
	/** Number with up to 2 decimal places. */
	function fmt(v, d) {
		var k = Math.pow(10, d === undefined ? 2 : d);
		return String(Math.round(v * k) / k).replace(',', '.');
	}

	/** Grid cell: in metres (0.25 / 0.5 / 1 m…) when the plan has a scale, otherwise a round number of units. */
	function snapStep() {
		var v = Math.min(S.w, S.h) / 80, best;
		if (hasScale()) {
			var vm = v / S.scale;
			best = NICE_M[0];
			NICE_M.forEach(function (n) { if (Math.abs(Math.log(n / vm)) < Math.abs(Math.log(best / vm))) { best = n; } });
			return best * S.scale;
		}
		best = NICE[0];
		NICE.forEach(function (n) { if (Math.abs(Math.log(n / v)) < Math.abs(Math.log(best / v))) { best = n; } });
		return best;
	}

	/** Approximate booth area (in plan units²). */
	function areaOf(b) {
		var k = { circle: Math.PI / 4, ellipse: Math.PI / 4, triangle: 0.5, diamond: 0.5, hexagon: 0.75, octagon: 1 - 2 * 0.2929 * 0.2929 }[b.shape] || 1;
		return b.w * b.h * k;
	}
	function snapV(v) { var s = snapStep(); return Math.round(v / s) * s; }

	function applyZoom() {
		svg.setAttribute('width', r2(S.w * S.zoom));
		svg.setAttribute('height', r2(S.h * S.zoom));
		zoomVal.textContent = Math.round(S.zoom * 100) + '%';

		var gs = snapStep(), k = 0;
		while (gs * S.zoom < 9 && k < 20) { gs *= (k % 2 ? 2 : 5); k++; }
		pattern.setAttribute('width', gs);
		pattern.setAttribute('height', gs);
		patternPath.setAttribute('d', 'M ' + gs + ' 0 L 0 0 0 ' + gs);
		patternPath.setAttribute('stroke-width', r2(1 / S.zoom));
		gridRect.style.display = S.grid ? '' : 'none';
		frame.setAttribute('stroke-width', r2(1.5 / S.zoom));
		drawBg();
		drawRuler();
		drawMeasure();
		updateOverlay();
		renderHall();
		drawHallUI();
	}

	function setZoom(z, cx, cy) {
		z = clamp(z, 0.02, 10);
		var r = canvas.getBoundingClientRect();
		if (cx == null) { cx = r.left + canvas.clientWidth / 2; cy = r.top + canvas.clientHeight / 2; }
		var p = toSvg(cx, cy);
		S.zoom = z;
		applyZoom();
		var m = svg.getScreenCTM();
		if (m) {
			canvas.scrollLeft += (p.x * m.a + m.e) - cx;
			canvas.scrollTop += (p.y * m.d + m.f) - cy;
		}
	}

	function fitZoom() {
		var cw = canvas.clientWidth - 28, ch = canvas.clientHeight - 28;
		if (cw <= 0 || ch <= 0) { return; }
		S.zoom = clamp(Math.min(cw / S.w, ch / S.h), 0.02, 10);
		applyZoom();
		canvas.scrollLeft = 0;
		canvas.scrollTop = 0;
	}

	function toSvg(cx, cy) {
		var m = svg.getScreenCTM();
		if (!m) { return { x: 0, y: 0 }; }
		var p = svg.createSVGPoint();
		p.x = cx;
		p.y = cy;
		p = p.matrixTransform(m.inverse());
		return { x: p.x, y: p.y };
	}

	/* ================= Drawing ================= */

	function drawBooth(b) {
		var g = els[b.id];
		if (!g) {
			g = mk('g', { 'class': 'bplan-ed__booth', 'data-id': b.id });
			els[b.id] = g;
			layer.appendChild(g);
		}
		while (g.firstChild) { g.removeChild(g.firstChild); }

		var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
		var sg = mk('g');
		if (b.r) { sg.setAttribute('transform', 'rotate(' + r2(b.r) + ' ' + r2(cx) + ' ' + r2(cy) + ')'); }
		var shape = shapeNode(b);
		shape.setAttribute('class', 'bplan-ed__fill');
		var c = col(b);
		shape.setAttribute('fill', c);
		shape.setAttribute('stroke', shade(c, -0.28));
		sg.appendChild(shape);
		g.appendChild(sg);

		g.__lsig = '';
		g.classList.toggle('is-free', !b.name);
		g.classList.toggle('is-sel', isSel(b.id));
		scheduleLabels();
	}

	/*
	 * Labels: uppercase names, up to 3 lines, one font size for all booths. Changing one booth can change the size on the whole plan, so the layout is computed for all of them (analyses of unchanged booths are cached).
	 */
	var labelCache = {};
	var mNum = null, mName = null;
	var labelRaf = 0;

	function scheduleLabels() {
		cancelAnimationFrame(labelRaf);
		labelRaf = requestAnimationFrame(relabelAll);
	}

	function relabelAll() {
		if (!L) { return; }
		if (!mNum) {
			mNum = L.measurer(svg, 'bplan-ed__t bplan-ed__t--num');
			mName = L.measurer(svg, 'bplan-ed__t bplan-ed__t--name');
		}
		var alignSel = document.getElementById('bplan-opt-align');
		var rotSel = document.getElementById('bplan-opt-lrot');
		var numSel = document.getElementById('bplan-opt-num-pos');
		var res = L.layoutAll(S.booths, 'both', mNum, mName, labelCache, alignSel ? alignSel.value : 'center', rotSel ? rotSel.value : 'auto', numSel ? numSel.value : 'above');
		if (!res) { needsFit = true; return; }
		needsFit = false;
		S.booths.forEach(function (b) {
			var g = els[b.id];
			if (!g) { return; }
			var lines = res.lines[b.id];
			var sig = col(b) + JSON.stringify(lines);
			if (g.__lsig === sig) { return; }
			g.__lsig = sig;
			L.render(g, lines, 'bplan-ed__t', textColor(col(b)));
		});
		Object.keys(labelCache).forEach(function (id) { if (!els[id]) { delete labelCache[id]; } });
	}

	function refitAll() {
		labelCache = {};
		if (mNum) { mNum.reset(); mName.reset(); }
		relabelAll();
	}

	function updateOverlay() {
		var ids = selIds();
		while (multiLayer.firstChild) { multiLayer.removeChild(multiLayer.firstChild); }
		if (ids.length > 1) {
			overlay.style.display = 'none';
			var pd = 4 / S.zoom;
			ids.forEach(function (id) {
				var m = get(id);
				var r = mk('rect', {
					x: r2(m.x - pd), y: r2(m.y - pd), width: r2(m.w + pd * 2), height: r2(m.h + pd * 2),
					'stroke-width': r2(1.5 / S.zoom), 'stroke-dasharray': r2(5 / S.zoom) + ' ' + r2(4 / S.zoom)
				});
				if (m.r) { r.setAttribute('transform', 'rotate(' + r2(m.r) + ' ' + r2(m.x + m.w / 2) + ' ' + r2(m.y + m.h / 2) + ')'); }
				multiLayer.appendChild(r);
			});
			// Rotation handle of a whole group, above its center.
			var gb = groupBox(ids.map(function (id) { return bbox(get(id)); }));
			var gx = (gb.x1 + gb.x2) / 2, gy = gb.y1 - pd, off = 26 / S.zoom;
			multiLayer.appendChild(mk('line', { 'class': 'bplan-ed__rotline', x1: r2(gx), y1: r2(gy), x2: r2(gx), y2: r2(gy - off), 'stroke-width': r2(1.5 / S.zoom) }));
			var gh = mk('circle', { 'class': 'bplan-ed__rothandle', 'data-group-rot-handle': '1', cx: r2(gx), cy: r2(gy - off), r: r2(7 / S.zoom), 'stroke-width': r2(1.5 / S.zoom) });
			var gt = mk('title');
			gt.textContent = 'Rotate the whole group (Shift = 15° steps)';
			gh.appendChild(gt);
			multiLayer.appendChild(gh);
			return;
		}
		var b = get(S.sel);
		if (!b) { overlay.style.display = 'none'; return; }
		overlay.style.display = '';
		var pad = 4 / S.zoom, hs = 13 / S.zoom;
		var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
		selBox.setAttribute('x', r2(b.x - pad));
		selBox.setAttribute('y', r2(b.y - pad));
		selBox.setAttribute('width', r2(b.w + pad * 2));
		selBox.setAttribute('height', r2(b.h + pad * 2));
		selBox.setAttribute('stroke-width', r2(1.5 / S.zoom));
		selBox.setAttribute('stroke-dasharray', r2(5 / S.zoom) + ' ' + r2(4 / S.zoom));
		handle.setAttribute('x', r2(b.x + b.w + pad - hs / 2));
		handle.setAttribute('y', r2(b.y + b.h + pad - hs / 2));
		handle.setAttribute('width', r2(hs));
		handle.setAttribute('height', r2(hs));
		handle.setAttribute('rx', r2(3 / S.zoom));
		handle.setAttribute('stroke-width', r2(1.5 / S.zoom));
		// Rotation handle above the top edge (rotates with the booth). Circles have no rotation.
		var off = 26 / S.zoom, showRot = b.shape !== 'circle';
		rotLine.style.display = rotHandle.style.display = showRot ? '' : 'none';
		rotLine.setAttribute('x1', r2(cx));
		rotLine.setAttribute('y1', r2(b.y - pad));
		rotLine.setAttribute('x2', r2(cx));
		rotLine.setAttribute('y2', r2(b.y - pad - off));
		rotLine.setAttribute('stroke-width', r2(1.5 / S.zoom));
		rotHandle.setAttribute('cx', r2(cx));
		rotHandle.setAttribute('cy', r2(b.y - pad - off));
		rotHandle.setAttribute('r', r2(7 / S.zoom));
		rotHandle.setAttribute('stroke-width', r2(1.5 / S.zoom));
		overlay.setAttribute('transform', b.r ? 'rotate(' + r2(b.r) + ' ' + r2(cx) + ' ' + r2(cy) + ')' : '');
	}

	function renderAll() {
		svg.setAttribute('viewBox', '0 0 ' + S.w + ' ' + S.h);
		[board, gridRect, frame].forEach(function (n) {
			n.setAttribute('width', S.w);
			n.setAttribute('height', S.h);
		});
		if (S.bgUrl) {
			bgImg.setAttribute('href', S.bgUrl);
			bgImg.setAttributeNS(XL, 'xlink:href', S.bgUrl);
			bgImg.style.display = '';
		} else {
			bgImg.style.display = 'none';
		}
		drawBg();
		drawLayers();
		renderLayersUI();
		fillHallProps();
		while (layer.firstChild) { layer.removeChild(layer.firstChild); }
		els = {};
		S.booths.forEach(drawBooth);
		applyZoom();
		renderList();
		renderZones();
		fillProps();
		updateBar();
		if (!scaleBar.hidden) { updateScaleUI(); }
	}

	function updateBar() {
		if (document.activeElement !== dimW) { dimW.value = r2(S.w); }
		if (document.activeElement !== dimH) { dimH.value = r2(S.h); }
		bgRemove.hidden = !S.bg;
		metersEl.textContent = hasScale() ? '≈ ' + fmt(toM(S.w), 1) + ' × ' + fmt(toM(S.h), 1) + ' m' : '';
		scaleBtn.textContent = hasScale() ? 'Scale: 1 m = ' + fmt(S.scale) + ' units' : 'Scale in metres';
		each(root.querySelectorAll('[data-unit]'), function (u) { u.textContent = hasScale() ? ' (m)' : ''; });
		bgAdjustBtn.hidden = !S.bgUrl;
		bgBtn.textContent = S.bgUrl ? 'Change hall drawing' : 'Choose hall drawing';
		bgInfo.hidden = !S.bgUrl;
		if (S.bgUrl) {
			if (bgThumb.getAttribute('src') !== S.bgUrl) { bgThumb.src = S.bgUrl; }
			bgNameEl.textContent = (S.bgName || 'Hall drawing') + (S.bgNat ? ' (' + Math.round(S.bgNat.w) + ' × ' + Math.round(S.bgNat.h) + ')' : '');
			bgInfo.title = S.bgName || '';
		}
		emptyMsg.hidden = !!(S.bgUrl || S.booths.length);
		undoBtn.disabled = !hist.length;
	}

	/* ================= Booth list ================= */

	var listRaf = 0;
	function scheduleList() {
		cancelAnimationFrame(listRaf);
		listRaf = requestAnimationFrame(renderList);
	}

	function renderList() {
		var q = norm(searchEl.value);
		var arr = S.booths.slice().sort(function (a, b) {
			var c = a.num.localeCompare(b.num, 'en', { numeric: true, sensitivity: 'base' });
			return c || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
		});
		var taken = 0;
		var frag = document.createDocumentFragment();
		arr.forEach(function (b) {
			if (b.name) { taken++; }
			var z = zoneOf(b);
			if (q && (' ' + norm(b.num) + ' ' + norm(b.name) + ' ' + norm(z ? z.name : '')).indexOf(q) === -1) { return; }
			var li = document.createElement('li');
			var btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'bplan-ed__li' + (isSel(b.id) ? ' is-sel' : '');
			btn.setAttribute('data-id', b.id);
			var dot = document.createElement('span');
			dot.className = 'bplan-ed__dot';
			dot.style.background = col(b);
			var num = document.createElement('span');
			num.className = 'bplan-ed__li-num';
			num.textContent = b.num || '–';
			var name = document.createElement('span');
			name.className = 'bplan-ed__li-name' + (b.name ? '' : ' is-free');
			name.textContent = b.name || 'free';
			btn.appendChild(dot);
			btn.appendChild(num);
			btn.appendChild(name);
			li.appendChild(btn);
			frag.appendChild(li);
		});
		listEl.innerHTML = '';
		listEl.appendChild(frag);
		var n = S.booths.length;
		totalEl.textContent = n
			? n + ' ' + plural(n) + ', taken: ' + taken
			: 'No booths';
	}

	listEl.addEventListener('click', function (e) {
		var btn = e.target.closest('[data-id]');
		if (!btn) { return; }
		if (e.shiftKey || e.ctrlKey || e.metaKey) { toggleSel(btn.getAttribute('data-id')); return; }
		select(btn.getAttribute('data-id'));
		reveal(btn.getAttribute('data-id'));
	});

	searchEl.addEventListener('input', renderList);

	function reveal(id) {
		var g = els[id];
		if (!g) { return; }
		var br = g.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
		if (br.left < cr.left || br.right > cr.right || br.top < cr.top || br.bottom > cr.bottom) {
			canvas.scrollLeft += (br.left + br.width / 2) - (cr.left + cr.width / 2);
			canvas.scrollTop += (br.top + br.height / 2) - (cr.top + cr.height / 2);
		}
	}

	/* ================= Selection and properties panel ================= */

	/* Selection: S.sels = all selected booths, S.sel = last clicked (properties panel). */
	function isSel(id) { return S.sels.indexOf(id) !== -1; }
	function selIds() { return S.sels.filter(function (id) { return !!get(id); }); }

	function setSelection(ids, primary) {
		var seen = {};
		S.sels = (ids || []).filter(function (id) {
			if (seen[id] || !get(id)) { return false; }
			seen[id] = true;
			return true;
		});
		S.sel = primary && seen[primary] ? primary : (S.sels.length ? S.sels[S.sels.length - 1] : null);
		refreshSel();
	}

	function select(id) { setSelection(id ? [id] : [], id); }

	function toggleSel(id) {
		var ids = S.sels.slice(), i = ids.indexOf(id);
		if (i === -1) { ids.push(id); setSelection(ids, id); } else { ids.splice(i, 1); setSelection(ids, null); }
	}

	function refreshSel() {
		Object.keys(els).forEach(function (id) { els[id].classList.toggle('is-sel', isSel(id)); });
		updateOverlay();
		fillProps();
		each(listEl.querySelectorAll('.bplan-ed__li'), function (b) {
			b.classList.toggle('is-sel', isSel(b.getAttribute('data-id')));
		});
		each(zonesBox.querySelectorAll('.bplan-ed__chip-pick'), function (b) {
			b.parentNode.classList.toggle('is-sel', isSel(b.getAttribute('data-id')));
		});
	}

	function setVal(n, v) { if (n && document.activeElement !== n) { n.value = v; } }

	function fillGeom(b) {
		var m = hasScale();
		function g(v) { return m ? Math.round(toM(v) * 100) / 100 : r2(v); }
		setVal(F.x, g(b.x));
		setVal(F.y, g(b.y));
		setVal(F.w, g(b.w));
		setVal(F.h, g(b.h));
		var areaEl = $('[data-area]');
		areaEl.hidden = !m;
		if (m) {
			var circ = b.shape === 'circle';
			areaEl.textContent = (circ ? 'Diameter ' + fmt(toM(b.w)) + ' m' : 'Dimensions ' + fmt(toM(b.w)) + ' × ' + fmt(toM(b.h)) + ' m')
				+ ', area approx. ' + fmt(areaOf(b) / (S.scale * S.scale), 1) + ' m²';
		}
		setVal(F.r, Math.round(b.r * 10) / 10);
		setVal(F.r2, Math.round(b.r * 10) / 10);
	}

	function fillProps() {
		var n = selIds().length;
		var b = n === 1 ? get(S.sel) : null;
		form.hidden = !b;
		multiBox.hidden = n < 2;
		noneMsg.hidden = n > 0;
		alignBar.hidden = n < 1;
		if (n) {
			alignTitle.textContent = n === 1 ? 'Align to the plan' : 'Align to each other';
			each(alignBar.querySelectorAll('[data-a="al-dist-h"], [data-a="al-dist-v"]'), function (x) { x.disabled = n < 3; });
			each(alignBar.querySelectorAll('[data-a="al-size"]'), function (x) { x.disabled = n < 2; });
		}
		if (n > 1) {
			multiCount.textContent = 'Selected: ' + n + ' ' + plural(n) + '.';
			while (multiZone.options.length > 2) { multiZone.remove(2); }
			S.zones.forEach(function (z) {
				var o = document.createElement('option');
				o.value = z.id;
				o.textContent = z.name || 'Unnamed zone';
				multiZone.appendChild(o);
			});
			multiZone.value = '__keep';
			return;
		}
		if (!b) { return; }
		setVal(F.num, b.num);
		setVal(F.name, b.name);
		setVal(F.desc, b.desc);
		setVal(F.lname, b.lname);
		setVal(F.link, b.link);
		setVal(F.shape, b.shape);
		setVal(F.lrot, b.lrot);
		setVal(F.color, b.color);
		fillZoneSelect();
		F.zone.value = zoneOf(b) ? b.zone : '';
		var z = zoneOf(b);
		colorsBox.hidden = !!z;
		zoneNote.hidden = !z;
		if (z) { zoneNote.textContent = 'Color of zone “' + (z.name || 'unnamed') + '”. You can change it in the Zones section below the plan.'; }
		F.list.checked = !!b.list;
		countEl.textContent = b.desc.length + ' / 1000';
		F.h.disabled = b.shape === 'circle' || b.shape === 'square';
		fillGeom(b);
		if (b.logo && logos[b.logo]) {
			logoImg.src = logos[b.logo];
			logoImg.hidden = false;
		} else {
			logoImg.removeAttribute('src');
			logoImg.hidden = true;
		}
		logoRemove.hidden = !b.logo;
		each(swatchBox.children, function (s) { s.classList.toggle('is-on', s.getAttribute('data-color') === b.color); });
	}

	var pendingSnap = false;
	Object.keys(F).forEach(function (k) {
		var n = F[k];
		var ev = (n.type === 'checkbox' || n.tagName === 'SELECT') ? 'change' : 'input';
		n.addEventListener('focus', function () { pendingSnap = true; });
		n.addEventListener(ev, function () { onField(k, n); });
		n.addEventListener('change', function () { if (k === 'num' || k === 'name') { scheduleList(); } });
	});

	function onField(k, n) {
		var b = get(S.sel);
		if (!b) { return; }
		if (pendingSnap) { pushHist(); pendingSnap = false; }
		var v = n.value, num;

		switch (k) {
			case 'num':
			case 'name':
			case 'link':
				b[k] = v;
				break;
			case 'lname':
				b.lname = v.split(/\r?\n/).slice(0, 6).join('\n').slice(0, 200);
				break;
			case 'desc':
				b.desc = v.slice(0, 1000);
				countEl.textContent = b.desc.length + ' / 1000';
				break;
			case 'list':
				b.list = n.checked ? 1 : 0;
				break;
			case 'lrot':
				b.lrot = v;
				break;
			case 'zone':
				b.zone = v;
				fillProps();
				scheduleZones();
				break;
			case 'shape':
				b.shape = SHAPES.indexOf(v) !== -1 ? v : 'rect';
				if (b.shape === 'circle' || b.shape === 'square') {
					var cx = b.x + b.w / 2, cy = b.y + b.h / 2, s = r2((b.w + b.h) / 2);
					b.w = s;
					b.h = s;
					b.x = r2(cx - s / 2);
					b.y = r2(cy - s / 2);
				}
				F.h.disabled = b.shape === 'circle' || b.shape === 'square';
				fillGeom(b);
				break;
			case 'color':
				if (!/^#[0-9a-f]{6}$/i.test(v)) { return; }
				b.color = v.toLowerCase();
				S.color = b.color;
				each(swatchBox.children, function (s) { s.classList.toggle('is-on', s.getAttribute('data-color') === b.color); });
				break;
			case 'x':
			case 'y':
			case 'w':
			case 'h':
				num = parseFloat(v);
				if (!isFinite(num)) { return; }
				if (hasScale()) { num = fromM(num); }
				if (k === 'w' || k === 'h') { num = clamp(num, 0.5, 50000); }
				b[k] = r2(num);
				if ((b.shape === 'circle' || b.shape === 'square') && k === 'w') { b.h = b.w; }
				fillGeom(b);
				break;
			case 'r':
			case 'r2':
				num = parseFloat(v);
				if (!isFinite(num)) { return; }
				b.r = Math.round((((num % 360) + 360) % 360) * 100) / 100;
				setVal(k === 'r' ? F.r2 : F.r, Math.round(b.r * 10) / 10);
				break;
		}
		drawBooth(b);
		updateOverlay();
		if (k === 'num' || k === 'name' || k === 'color' || k === 'zone') { scheduleList(); }
		if (k === 'num' || k === 'name') { scheduleZones(); }
		commit();
	}

	swatchBox.addEventListener('click', function (e) {
		var s = e.target.closest('[data-color]');
		var b = get(S.sel);
		if (!s || !b) { return; }
		pushHist();
		b.color = s.getAttribute('data-color');
		S.color = b.color;
		F.color.value = b.color;
		drawBooth(b);
		fillProps();
		scheduleList();
		commit();
	});

	/* ================= History (Undo) ================= */

	function snapshot() {
		return JSON.stringify({ w: S.w, h: S.h, bg: S.bg, bgUrl: S.bgUrl, bgName: S.bgName, bgT: S.bgT, bgNat: S.bgNat, layers: S.layers, hall: S.hall, scale: S.scale, zones: S.zones, booths: S.booths, sel: S.sel, sels: S.sels });
	}

	function pushHist() {
		hist.push(snapshot());
		if (hist.length > 100) { hist.shift(); }
		undoBtn.disabled = false;
	}

	function undo() {
		if (!hist.length) { return; }
		var s = JSON.parse(hist.pop());
		S.w = s.w;
		S.h = s.h;
		S.bg = s.bg;
		S.bgUrl = s.bgUrl;
		S.bgName = s.bgName || '';
		S.bgT = s.bgT || null;
		S.bgNat = s.bgNat || null;
		S.scale = +s.scale > 0 ? +s.scale : 0;
		var hidMap = {};
		S.layers.forEach(function (l) { hidMap[l.id] = l.hid; });
		S.layers = (s.layers || []).map(function (l) { var n = normLayer(l); n.hid = !!hidMap[n.id]; return n; });
		S.zones = (s.zones || []).map(normZone);
		S.hall = (s.hall || []).map(normHall);
		hallDraft = null;
		if (hallSel && !hallGet(hallSel)) { hallSel = null; }
		S.booths = s.booths.map(normBooth);
		S.sels = (s.sels || (s.sel ? [s.sel] : [])).filter(function (id) { return !!get(id); });
		S.sel = s.sel && get(s.sel) ? s.sel : (S.sels.length ? S.sels[S.sels.length - 1] : null);
		renderAll();
		if (adjusting) {
			if (adjTarget === 'bg' ? S.bgUrl : layerById(adjTarget)) { if (adjTarget === 'bg') { ensureBgT(); } updateAdj(); drawOutline(); } else { stopAdjust(); }
		}
		commit();
	}

	/* ================= Saving to the form ================= */

	function sync() {
		hidden.value = JSON.stringify({
			bg: S.bg,
			scale: S.scale ? Math.round(S.scale * 1e6) / 1e6 : 0,
			bgt: S.bgT ? { x: r2(S.bgT.x), y: r2(S.bgT.y), w: r2(S.bgT.w), h: r2(S.bgT.h), r: r2(S.bgT.r || 0) } : null,
			layers: S.layers.map(function (l) {
				return { id: l.id, img: l.img, name: l.name, t: { x: r2(l.t.x), y: r2(l.t.y), w: r2(l.t.w), h: r2(l.t.h), r: r2(l.t.r || 0) }, op: r2(l.op), pub: l.pub };
			}),
			hall: S.hall.map(function (h) {
				return { id: h.id, k: h.k, pts: h.pts.map(function (p) { return [r2(p.x), r2(p.y)]; }), c: h.c, wd: r2(h.wd), n: h.n.trim(), op: r2(h.op), cl: h.cl ? 1 : 0 };
			}),
			w: S.w,
			h: S.h,
			zones: S.zones.map(function (z) { return { id: z.id, name: z.name.trim(), color: z.color }; }),
			booths: S.booths.map(function (b) {
				return {
					id: b.id, shape: b.shape,
					x: r2(b.x), y: r2(b.y), w: r2(b.w), h: r2(b.h), r: r2(b.r),
					num: b.num.trim(), name: b.name.trim(), desc: b.desc.trim(), lname: b.lname.trim(),
					color: b.color, logo: b.logo, link: b.link.trim(), list: b.list, lrot: b.lrot,
					zone: zoneOf(b) ? b.zone : ''
				};
			})
		});
	}

	function commit() {
		sync();
		dirty = true;
		updateBar();
	}

	var postForm = document.getElementById('post');
	if (postForm) {
		postForm.addEventListener('submit', function () { submitting = true; sync(); });
	}
	window.addEventListener('beforeunload', function (e) {
		if (dirty && !submitting) {
			e.preventDefault();
			e.returnValue = '';
			return '';
		}
	});

	/* ================= Adding, duplicating, deleting ================= */

	function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

	function nextNum(ref) {
		if (ref == null) {
			var cur = get(S.sel);
			ref = cur ? cur.num : (S.booths.length ? S.booths[S.booths.length - 1].num : '');
		}
		var m = /^(.*?)(\d+)$/.exec(ref || '');
		var prefix = m ? m[1] : '';
		var pad = m && m[2].charAt(0) === '0' ? m[2].length : 0;
		var re = new RegExp('^' + escRe(prefix) + '(\\d+)$');
		var max = 0;
		S.booths.forEach(function (b) {
			var mm = re.exec(b.num);
			if (mm) { max = Math.max(max, parseInt(mm[1], 10)); }
		});
		var n = String(max + 1);
		while (n.length < pad) { n = '0' + n; }
		return prefix + n;
	}

	function viewCenter() {
		var r = canvas.getBoundingClientRect();
		var p = toSvg(r.left + canvas.clientWidth / 2, r.top + canvas.clientHeight / 2);
		return { x: clamp(p.x, 0, S.w), y: clamp(p.y, 0, S.h) };
	}

	/** First free spot near (x, y): searches in rings around the point, within the plan. */
	function freeSpot(x, y, w, h) {
		var gap = snapStep();
		function hits(px, py) {
			return S.booths.some(function (b) {
				return px < b.x + b.w + gap / 2 && px + w > b.x - gap / 2 && py < b.y + b.h + gap / 2 && py + h > b.y - gap / 2;
			});
		}
		function inside(px, py) { return px >= 0 && py >= 0 && px + w <= S.w && py + h <= S.h; }
		if (!hits(x, y)) { return { x: x, y: y }; }
		var dx = w + gap, dy = h + gap;
		for (var ring = 1; ring <= 6; ring++) {
			var cand = [];
			for (var j = -ring; j <= ring; j++) {
				for (var i = -ring; i <= ring; i++) {
					if (Math.max(Math.abs(i), Math.abs(j)) === ring) { cand.push([i, j]); }
				}
			}
			// First right and left in the same row, then below, finally above.
			cand.sort(function (a, b) {
				return (Math.abs(a[1]) - Math.abs(b[1])) || ((a[1] < 0) - (b[1] < 0)) || ((a[0] < 0) - (b[0] < 0)) || (Math.abs(a[0]) - Math.abs(b[0]));
			});
			for (var n = 0; n < cand.length; n++) {
				var px = snapV(x + cand[n][0] * dx), py = snapV(y + cand[n][1] * dy);
				if (inside(px, py) && !hits(px, py)) { return { x: px, y: py }; }
			}
		}
		return { x: x + gap * 2, y: y + gap * 2 };
	}

	function addShape(shape) {
		var step = snapStep();
		var w, h;
		var same = S.booths.filter(function (b) { return b.shape === shape; }).pop();
		if (same) {
			// Same size as the last booth of this shape, which makes building rows faster.
			w = same.w;
			h = same.h;
		} else if (hasScale()) {
			// Typical booth sizes in metres.
			var mm = { rect: [3, 2], square: [3, 3], circle: [3, 3], triangle: [3, 2.6], hexagon: [3.5, 3], ellipse: [4, 2.5], diamond: [3.5, 2.5], octagon: [3, 3] }[shape];
			w = r2(fromM(mm[0]));
			h = r2(fromM(mm[1]));
		} else {
			var base = Math.max(step * 2, Math.round(Math.min(S.w, S.h) * 0.11 / step) * step);
			var k = { rect: [1.5, 1], square: [1, 1], circle: [1, 1], triangle: [1.1, 1], hexagon: [1.15, 1], ellipse: [1.6, 1], diamond: [1.3, 1], octagon: [1, 1] }[shape];
			w = r2(snapV(base * k[0]) || base);
			h = r2(snapV(base * k[1]) || base);
			if (shape === 'circle' || shape === 'square') { h = w; }
		}
		var c = viewCenter();
		var p = freeSpot(snapV(c.x - w / 2), snapV(c.y - h / 2), w, h);

		pushHist();
		var cur = get(S.sel);
		var b = normBooth({
			id: uid(), shape: shape, x: p.x, y: p.y, w: w, h: h, r: 0,
			num: nextNum(), name: '', desc: '', color: S.color, logo: 0, link: '', list: 1,
			zone: cur && zoneOf(cur) ? cur.zone : ''
		});
		S.booths.push(b);
		drawBooth(b);
		select(b.id);
		scheduleList();
		scheduleZones();
		commit();
		F.name.focus();
		pendingSnap = false;
	}

	/** Bounding box of a booth (including rotation). */
	function bbox(b) {
		var r = b.shape === 'circle' ? 0 : b.r * Math.PI / 180;
		var c = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r));
		var ex = (b.w * c + b.h * sn) / 2, ey = (b.w * sn + b.h * c) / 2;
		var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
		return { x1: cx - ex, y1: cy - ey, x2: cx + ex, y2: cy + ey, cx: cx, cy: cy };
	}

	function groupBox(list) {
		var g = null;
		list.forEach(function (bx) {
			g = g ? { x1: Math.min(g.x1, bx.x1), y1: Math.min(g.y1, bx.y1), x2: Math.max(g.x2, bx.x2), y2: Math.max(g.y2, bx.y2) } : { x1: bx.x1, y1: bx.y1, x2: bx.x2, y2: bx.y2 };
		});
		return g;
	}

	function byNum(a, b) {
		return a.num.localeCompare(b.num, 'en', { numeric: true, sensitivity: 'base' }) || (a.y - b.y) || (a.x - b.x);
	}

	/** Copy of a booth with the next number; withData also copies the exhibitor (name, description, logo, link). */
	function copyBooth(o, x, y, withData) {
		var b = normBooth({
			id: uid(), shape: o.shape, x: r2(x), y: r2(y), w: o.w, h: o.h, r: o.r,
			num: nextNum(o.num),
			name: withData ? o.name : '', desc: withData ? o.desc : '', lname: withData ? o.lname : '',
			color: o.color, logo: withData ? o.logo : 0, link: withData ? o.link : '',
			list: withData ? o.list : 1, lrot: o.lrot, zone: o.zone
		});
		S.booths.push(b);
		drawBooth(b);
		return b;
	}

	/**
	 * Duplicate selected booths. withData = false: shape only (new free booth); withData = true: same exhibitor on another booth (e.g. a company with booths in several zones).
	 */
	function duplicateSel(withData) {
		var src = selIds().map(get);
		if (!src.length) { return; }
		pushHist();
		var gap = snapStep(), made = [];
		if (src.length === 1) {
			var o = src[0];
			var x = o.x + o.w + gap, y = o.y;
			if (x + o.w > S.w) { x = o.x; y = o.y + o.h + gap; }
			var p = freeSpot(x, y, o.w, o.h);
			made.push(copyBooth(o, p.x, p.y, withData));
		} else {
			var g = groupBox(src.map(bbox));
			var dx = g.x2 - g.x1 + gap, dy = 0;
			if (g.x2 + dx > S.w) { dx = 0; dy = g.y2 - g.y1 + gap; }
			src.slice().sort(byNum).forEach(function (b) { made.push(copyBooth(b, b.x + dx, b.y + dy, withData)); });
		}
		setSelection(made.map(function (b) { return b.id; }), made[made.length - 1].id);
		reveal(made[0].id);
		scheduleList();
		scheduleZones();
		commit();
		if (withData && made.length === 1) {
			// Usually the next booth of the same exhibitor is in another zone.
			F.zone.focus();
			pendingSnap = true;
		}
	}

	function duplicate() { duplicateSel(false); }

	function removeSel() {
		var ids = selIds();
		if (!ids.length) { return; }
		pushHist();
		S.booths = S.booths.filter(function (x) { return ids.indexOf(x.id) === -1; });
		ids.forEach(function (id) { if (els[id]) { layer.removeChild(els[id]); delete els[id]; } });
		scheduleLabels();
		select(null);
		scheduleList();
		scheduleZones();
		commit();
	}

	/** Align selection: to each other (2+) or to the plan (1). */
	function alignSel(kind) {
		var bs = selIds().map(get);
		if (!bs.length) { return; }
		if ((kind === 'dist-h' || kind === 'dist-v') && bs.length < 3) { return; }
		if (kind === 'size' && bs.length < 2) { return; }
		pushHist();
		var boxes = bs.map(bbox);
		var g = bs.length === 1 ? { x1: 0, y1: 0, x2: S.w, y2: S.h } : groupBox(boxes);

		if (kind === 'dist-h' || kind === 'dist-v') {
			var hz = kind === 'dist-h';
			var order = bs.map(function (b, i) { return i; }).sort(function (a, c) { return hz ? boxes[a].cx - boxes[c].cx : boxes[a].cy - boxes[c].cy; });
			var span = hz ? g.x2 - g.x1 : g.y2 - g.y1, sum = 0;
			order.forEach(function (i) { sum += hz ? boxes[i].x2 - boxes[i].x1 : boxes[i].y2 - boxes[i].y1; });
			var space = (span - sum) / (order.length - 1), cur = hz ? g.x1 : g.y1;
			order.forEach(function (i) {
				var bx = boxes[i];
				if (hz) { bs[i].x = r2(bs[i].x + cur - bx.x1); cur += bx.x2 - bx.x1 + space; }
				else { bs[i].y = r2(bs[i].y + cur - bx.y1); cur += bx.y2 - bx.y1 + space; }
			});
		} else if (kind === 'size') {
			var p = get(S.sel);
			bs.forEach(function (b) {
				if (b === p) { return; }
				var cx = b.x + b.w / 2, cy = b.y + b.h / 2, w = p.w, h = p.h;
				if (b.shape === 'circle' || b.shape === 'square') { w = h = (p.shape === 'circle' || p.shape === 'square') ? p.w : Math.min(p.w, p.h); }
				b.w = r2(w);
				b.h = r2(h);
				b.x = r2(cx - w / 2);
				b.y = r2(cy - h / 2);
			});
		} else if (kind === 'plan-h' || kind === 'plan-v') {
			var all = groupBox(boxes);
			var mx = kind === 'plan-h' ? S.w / 2 - (all.x1 + all.x2) / 2 : 0;
			var my = kind === 'plan-v' ? S.h / 2 - (all.y1 + all.y2) / 2 : 0;
			bs.forEach(function (b) { b.x = r2(b.x + mx); b.y = r2(b.y + my); });
		} else {
			bs.forEach(function (b, i) {
				var bx = boxes[i], dx = 0, dy = 0;
				if (kind === 'left') { dx = g.x1 - bx.x1; }
				else if (kind === 'hcenter') { dx = (g.x1 + g.x2) / 2 - bx.cx; }
				else if (kind === 'right') { dx = g.x2 - bx.x2; }
				else if (kind === 'top') { dy = g.y1 - bx.y1; }
				else if (kind === 'vmiddle') { dy = (g.y1 + g.y2) / 2 - bx.cy; }
				else if (kind === 'bottom') { dy = g.y2 - bx.y2; }
				b.x = r2(b.x + dx);
				b.y = r2(b.y + dy);
			});
		}
		bs.forEach(drawBooth);
		updateOverlay();
		if (bs.length === 1) { fillGeom(bs[0]); }
		commit();
	}

	multiZone.addEventListener('change', function () {
		var v = multiZone.value;
		if (v === '__keep') { return; }
		pushHist();
		selIds().forEach(function (id) { var b = get(id); b.zone = v; drawBooth(b); });
		renderZones();
		scheduleList();
		multiZone.value = '__keep';
		commit();
	});

	/* ================= Background (hall drawing) ================= */

	function parseSvgDims(text) {
		var m = /<svg\b[^>]*>/i.exec(text || '');
		if (!m) { return null; }
		var tag = m[0], vb = /viewBox\s*=\s*["']\s*([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/i.exec(tag);
		if (vb && +vb[3] > 0 && +vb[4] > 0) { return { w: +vb[3], h: +vb[4] }; }
		var w = /\swidth\s*=\s*["']\s*([\d.]+)/i.exec(tag), h = /\sheight\s*=\s*["']\s*([\d.]+)/i.exec(tag);
		if (w && h && +w[1] > 0 && +h[1] > 0) { return { w: +w[1], h: +h[1] }; }
		return null;
	}

	function getDims(a, cb) {
		var isSvg = a.mime === 'image/svg+xml' || /\.svg(\?|$)/i.test(a.url || '');
		if (a.width > 0 && a.height > 0) { cb({ w: +a.width, h: +a.height }); return; }
		if (isSvg && window.fetch) {
			fetch(a.url, { credentials: 'same-origin' })
				.then(function (r) { return r.text(); })
				.then(function (t) { cb(parseSvgDims(t)); })
				.catch(function () { cb(null); });
			return;
		}
		var img = new Image();
		img.onload = function () { cb(img.naturalWidth ? { w: img.naturalWidth, h: img.naturalHeight } : null); };
		img.onerror = function () { cb(null); };
		img.src = a.url;
	}


	/* ================= Hall drawing: choose, replace, adjust ================= */

	/** Position of the drawing on the plan; when unset the drawing fills the whole plan. */
	function bgRect() { return S.bgT || { x: 0, y: 0, w: S.w, h: S.h }; }

	function rotAttr(t) {
		return t.r ? 'rotate(' + r2(t.r) + ' ' + r2(t.x + t.w / 2) + ' ' + r2(t.y + t.h / 2) + ')' : '';
	}

	function drawBg() {
		var r = bgRect();
		bgImg.setAttribute('x', r2(r.x));
		bgImg.setAttribute('y', r2(r.y));
		bgImg.setAttribute('width', r2(r.w));
		bgImg.setAttribute('height', r2(r.h));
		var tr = rotAttr(r);
		if (tr) { bgImg.setAttribute('transform', tr); } else { bgImg.removeAttribute('transform'); }
		drawOutline();
	}

	/** Dashed frame around the image being adjusted. */
	function drawOutline() {
		var r = (typeof adjusting !== 'undefined' && adjusting && tget()) || bgRect();
		bgOutline.setAttribute('x', r2(r.x));
		bgOutline.setAttribute('y', r2(r.y));
		bgOutline.setAttribute('width', r2(r.w));
		bgOutline.setAttribute('height', r2(r.h));
		var tr = rotAttr(r);
		if (tr) { bgOutline.setAttribute('transform', tr); } else { bgOutline.removeAttribute('transform'); }
		bgOutline.setAttribute('stroke-width', r2(2 / S.zoom));
		bgOutline.setAttribute('stroke-dasharray', r2(8 / S.zoom) + ' ' + r2(5 / S.zoom));
	}

	/* ---------- Drawing layers ---------- */

	function layerById(id) {
		for (var i = 0; i < S.layers.length; i++) { if (S.layers[i].id === id) { return S.layers[i]; } }
		return null;
	}

	function drawLayers() {
		while (layersG.firstChild) { layersG.removeChild(layersG.firstChild); }
		S.layers.forEach(function (l) {
			if (l.hid || !l.url) { return; }
			var im = mk('image', {
				'class': 'bplan-ed__layerimg' + (l.pub ? '' : ' is-private'),
				x: r2(l.t.x), y: r2(l.t.y), width: r2(l.t.w), height: r2(l.t.h),
				preserveAspectRatio: 'xMidYMid meet', opacity: l.op
			});
			im.setAttribute('href', l.url);
			im.setAttributeNS(XL, 'xlink:href', l.url);
			var tr = rotAttr(l.t);
			if (tr) { im.setAttribute('transform', tr); }
			layersG.appendChild(im);
		});
	}

	function renderLayersUI() {
		layersBox.innerHTML = '';
		layersEmpty.hidden = S.layers.length > 0;
		S.layers.forEach(function (l, i) {
			var row = document.createElement('div');
			row.className = 'bplan-ed__lrow' + (adjusting && adjTarget === l.id ? ' is-adjusting' : '');
			row.setAttribute('data-layer', l.id);

			var th = document.createElement('img');
			th.className = 'bplan-ed__lthumb';
			th.alt = '';
			th.src = l.url;
			row.appendChild(th);

			var info = document.createElement('div');
			info.className = 'bplan-ed__linfo';
			var nm = document.createElement('strong');
			nm.textContent = (i + 1) + '. ' + (l.name || 'Layer');
			info.appendChild(nm);
			var ctl = document.createElement('div');
			ctl.className = 'bplan-ed__lctl';
			var op = document.createElement('label');
			op.className = 'bplan-ed__lop';
			op.textContent = 'Opacity ';
			var rng = document.createElement('input');
			rng.type = 'range';
			rng.min = '5';
			rng.max = '100';
			rng.step = '5';
			rng.value = String(Math.round(l.op * 100));
			rng.setAttribute('form', 'bplan-detached');
			rng.setAttribute('data-lf', 'op');
			op.appendChild(rng);
			var pv = document.createElement('span');
			pv.className = 'bplan-ed__lopv';
			pv.textContent = Math.round(l.op * 100) + '%';
			op.appendChild(pv);
			ctl.appendChild(op);
			var pubL = document.createElement('label');
			pubL.className = 'bplan-ed__check';
			var pub = document.createElement('input');
			pub.type = 'checkbox';
			pub.checked = !!l.pub;
			pub.setAttribute('form', 'bplan-detached');
			pub.setAttribute('data-lf', 'pub');
			pubL.appendChild(pub);
			pubL.appendChild(document.createTextNode(' On the page'));
			ctl.appendChild(pubL);
			info.appendChild(ctl);
			row.appendChild(info);

			var tools = document.createElement('div');
			tools.className = 'bplan-ed__ltools';
			[
				['layer-adjust', adjusting && adjTarget === l.id ? 'Done' : 'Adjust', 'Move, scale or rotate the layer', false],
				['layer-eye', l.hid ? 'Show' : 'Hide', 'Hide or show the layer in the editor only (does not change the page)', false],
				['layer-file', 'Change file', 'Replace the image of this layer', false],
				['layer-up', '↑', 'Up (above the next layer)', i === S.layers.length - 1],
				['layer-down', '↓', 'Down', i === 0],
				['layer-del', 'Delete', 'Delete layer', false]
			].forEach(function (t) {
				var bt = document.createElement('button');
				bt.type = 'button';
				bt.className = t[0] === 'layer-del' ? 'button-link bplan-ed__link-del' : (t[0] === 'layer-up' || t[0] === 'layer-down' ? 'button-link bplan-ed__zone-btn' : 'button');
				bt.setAttribute('data-a', t[0]);
				bt.setAttribute('data-l', l.id);
				bt.title = t[2];
				bt.textContent = t[1];
				bt.disabled = t[3];
				if (t[0] === 'layer-adjust' && adjusting && adjTarget === l.id) { bt.classList.add('is-active'); }
				tools.appendChild(bt);
			});
			row.appendChild(tools);
			layersBox.appendChild(row);
		});
	}

	var layerPending = false;
	layersBox.addEventListener('focusin', function (e) { if (e.target.getAttribute('data-lf')) { layerPending = true; } });
	layersBox.addEventListener('input', function (e) {
		var t = e.target, f = t.getAttribute('data-lf');
		var row = t.closest('[data-layer]');
		var l = row && layerById(row.getAttribute('data-layer'));
		if (!l || !f) { return; }
		if (layerPending || f === 'pub') { pushHist(); layerPending = false; }
		if (f === 'op') {
			l.op = clamp(parseFloat(t.value) / 100, 0.05, 1);
			row.querySelector('.bplan-ed__lopv').textContent = Math.round(l.op * 100) + '%';
		} else if (f === 'pub') {
			l.pub = t.checked ? 1 : 0;
		}
		drawLayers();
		commit();
	});

	var layerFrame = null, layerFrameFor = null;
	function pickLayer(replaceId) {
		if (!window.wp || !wp.media) { return; }
		layerFrameFor = replaceId || null;
		if (!layerFrame) {
			layerFrame = wp.media({
				title: 'Drawing layer',
				library: { type: 'image' },
				multiple: false,
				button: { text: 'Use as layer' }
			});
			layerFrame.on('select', function () {
				var a = layerFrame.state().get('selection').first().toJSON();
				getDims(a, function (d) {
					pushHist();
					var asp = d ? d.w / d.h : S.w / S.h;
					var l = layerFrameFor && layerById(layerFrameFor);
					if (l) {
						// Replace file: same center, width and rotation, height from the new image proportions.
						var cx = l.t.x + l.t.w / 2, cy = l.t.y + l.t.h / 2, nh = l.t.w / asp;
						l.t = { x: cx - l.t.w / 2, y: cy - nh / 2, w: l.t.w, h: nh, r: l.t.r };
						l.img = a.id;
						l.url = a.url;
						l.name = a.filename || a.title || '';
						l.nat = d ? { w: d.w, h: d.h } : null;
					} else {
						var box = containRect(asp);
						l = normLayer({ img: a.id, url: a.url, name: a.filename || a.title || '', t: { x: box.x, y: box.y, w: box.w, h: box.h, r: 0 }, op: 1, pub: 1 });
						l.nat = d ? { w: d.w, h: d.h } : null;
						S.layers.push(l);
					}
					drawLayers();
					renderLayersUI();
					commit();
					startAdjust(l.id);
				});
			});
		}
		layerFrame.open();
	}

	function moveLayer(id, dir) {
		var l = layerById(id), i = S.layers.indexOf(l), j = i + dir;
		if (i < 0 || j < 0 || j >= S.layers.length) { return; }
		pushHist();
		S.layers[i] = S.layers[j];
		S.layers[j] = l;
		drawLayers();
		renderLayersUI();
		commit();
	}

	function deleteLayer(id) {
		if (!layerById(id)) { return; }
		pushHist();
		if (adjusting && adjTarget === id) { stopAdjust(); }
		S.layers = S.layers.filter(function (l) { return l.id !== id; });
		drawLayers();
		renderLayersUI();
		commit();
	}

	/** Rectangle with the given aspect, fitted and centered in the plan. */
	function containRect(aspect) {
		if (!(aspect > 0)) { aspect = S.w / S.h; }
		if (aspect > S.w / S.h) {
			var h = S.w / aspect;
			return { x: 0, y: (S.h - h) / 2, w: S.w, h: h };
		}
		var w = S.h * aspect;
		return { x: (S.w - w) / 2, y: 0, w: w, h: S.h };
	}

	function bgAspect() {
		if (S.bgNat) { return S.bgNat.w / S.bgNat.h; }
		if (S.bgT) { return S.bgT.w / S.bgT.h; }
		return S.w / S.h;
	}

	function scaleBooths(sx, sy) {
		S.hall.forEach(function (h) {
			h.pts.forEach(function (p) { p.x = r2(p.x * sx); p.y = r2(p.y * sy); });
			h.wd = r2(h.wd * (sx + sy) / 2);
		});
		S.booths.forEach(function (b) {
			var cx = (b.x + b.w / 2) * sx, cy = (b.y + b.h / 2) * sy;
			var w = b.w * sx, h = b.h * sy;
			if (b.shape === 'circle' || b.shape === 'square') { w = h = (w + h) / 2; }
			b.w = r2(w);
			b.h = r2(h);
			b.x = r2(cx - w / 2);
			b.y = r2(cy - h / 2);
		});
	}

	/**
	 * Insert a new drawing. mode: 'scale' = booths scaled with the drawing; 'keep' = booths unchanged, plan takes the drawing size; 'manual' = booths and plan size unchanged, adjust the drawing by hand.
	 */
	function applyBg(a, d, mode) {
		pushHist();
		var nw = d ? r2(clamp(d.w, 10, 50000)) : 0, nh = d ? r2(clamp(d.h, 10, 50000)) : 0;
		if (mode === 'scale' && d) {
			if (S.scale) { S.scale = S.scale * ((nw / S.w) + (nh / S.h)) / 2; }
			scaleBooths(nw / S.w, nh / S.h);
			S.w = nw;
			S.h = nh;
			S.bgT = null;
		} else if (mode === 'manual') {
			S.bgT = containRect(d ? d.w / d.h : S.w / S.h);
			S.bgT.r = 0;
		} else {
			if (d) { S.w = nw; S.h = nh; }
			S.bgT = null;
		}
		S.bg = a.id;
		S.bgUrl = a.url;
		S.bgName = a.filename || a.title || '';
		S.bgNat = d ? { w: d.w, h: d.h } : null;
		renderAll();
		fitZoom();
		S.autoFit = true;
		commit();
		if (mode === 'manual') { startAdjust('bg'); }
	}

	function figure(url, caption, empty) {
		var f = document.createElement('figure');
		if (url) {
			var img = document.createElement('img');
			img.src = url;
			img.alt = '';
			f.appendChild(img);
		} else {
			var ph = document.createElement('span');
			ph.className = 'bplan-ed__cmp-empty';
			ph.textContent = empty;
			f.appendChild(ph);
		}
		var c = document.createElement('figcaption');
		c.textContent = caption;
		f.appendChild(c);
		return f;
	}

	/** Replace drawing dialog: what to do with the booths. */
	function replaceDialog(a, d, done) {
		var nw = d ? Math.round(d.w) : 0, nh = d ? Math.round(d.h) : 0;
		var sameAspect = d && Math.abs((d.w / d.h) / (S.w / S.h) - 1) < 0.02;
		var back = document.activeElement;

		var wrap = document.createElement('div');
		wrap.className = 'bplan-ed__modal';
		var box = document.createElement('div');
		box.className = 'bplan-ed__modal-box';
		box.setAttribute('role', 'dialog');
		box.setAttribute('aria-modal', 'true');
		box.setAttribute('aria-labelledby', 'bplan-rep-title');
		wrap.appendChild(box);

		var h = document.createElement('h2');
		h.id = 'bplan-rep-title';
		h.textContent = S.bgUrl ? 'Replace hall drawing' : 'Hall drawing under existing booths';
		box.appendChild(h);

		var cmp = document.createElement('div');
		cmp.className = 'bplan-ed__cmp';
		cmp.appendChild(figure(S.bgUrl, 'Current: ' + (S.bgUrl ? (S.bgName || 'drawing') + ', ' : 'no drawing, ') + 'plan ' + Math.round(S.w) + ' × ' + Math.round(S.h), 'No drawing'));
		cmp.appendChild(figure(a.url, 'New: ' + (a.filename || a.title || 'drawing') + (d ? ', ' + nw + ' × ' + nh : ''), ''));
		box.appendChild(cmp);

		var q = document.createElement('p');
		q.className = 'bplan-ed__modal-q';
		q.textContent = 'What to do with the booths (' + S.booths.length + ' ' + plural(S.booths.length) + ')?';
		box.appendChild(q);

		var choices = [
			['scale', 'Scale the booths together with the drawing',
				'Booths stay in the same places in the hall. Choose this when the new drawing shows the hall in the same framing, e.g. a corrected version or a different resolution.'
				+ (d && !sameAspect ? ' The drawings have different proportions, so booths will be slightly stretched.' : ''), !d],
			['manual', 'Keep the booths and adjust the drawing by hand',
				'The new drawing appears under the booths. Move and scale it until the hall matches the booths. Good when the new drawing has a different framing or margins.', false],
			['keep', 'Leave the booths unchanged',
				'The plan takes the size of the new drawing and booths keep their coordinates.', false]
		];
		var def = !d ? 'manual' : (sameAspect ? 'scale' : 'manual');
		choices.forEach(function (c) {
			var l = document.createElement('label');
			l.className = 'bplan-ed__choice' + (c[3] ? ' is-disabled' : '');
			var r = document.createElement('input');
			r.type = 'radio';
			r.name = 'bplan-replace';
			r.value = c[0];
			r.setAttribute('form', 'bplan-detached');
			r.checked = c[0] === def;
			r.disabled = c[3];
			var t = document.createElement('span');
			var b = document.createElement('strong');
			b.textContent = c[1];
			var sm = document.createElement('small');
			sm.textContent = c[2];
			t.appendChild(b);
			t.appendChild(sm);
			l.appendChild(r);
			l.appendChild(t);
			box.appendChild(l);
		});

		var act = document.createElement('div');
		act.className = 'bplan-ed__modal-actions';
		var cancel = document.createElement('button');
		cancel.type = 'button';
		cancel.className = 'button';
		cancel.textContent = 'Cancel';
		var ok = document.createElement('button');
		ok.type = 'button';
		ok.className = 'button button-primary';
		ok.textContent = S.bgUrl ? 'Replace drawing' : 'Insert drawing';
		act.appendChild(cancel);
		act.appendChild(ok);
		box.appendChild(act);

		function close() {
			document.removeEventListener('keydown', onKey, true);
			if (wrap.parentNode) { wrap.parentNode.removeChild(wrap); }
			if (back && back.focus) { try { back.focus(); } catch (e) {} }
		}
		function onKey(e) {
			if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
			else if (e.key === 'Tab') {
				var f = box.querySelectorAll('input:not([disabled]), button');
				var first = f[0], last = f[f.length - 1];
				if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
				else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
			}
		}
		cancel.addEventListener('click', close);
		wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) { close(); } });
		ok.addEventListener('click', function () {
			var sel = box.querySelector('input[name="bplan-replace"]:checked');
			var mode = sel ? sel.value : 'manual';
			close();
			done(mode);
		});
		document.addEventListener('keydown', onKey, true);
		document.body.appendChild(wrap);
		ok.focus();
	}

	var bgFrame = null;
	function pickBg() {
		if (!window.wp || !wp.media) { return; }
		if (adjusting) { stopAdjust(); }
		if (!bgFrame) {
			bgFrame = wp.media({
				title: 'Hall drawing',
				library: { type: 'image' },
				multiple: false,
				button: { text: 'Use this drawing' }
			});
			bgFrame.on('select', function () {
				var a = bgFrame.state().get('selection').first().toJSON();
				if (a.id === S.bg) { return; }
				getDims(a, function (d) {
					if (!S.booths.length) { applyBg(a, d, 'keep'); return; }
					replaceDialog(a, d, function (mode) { applyBg(a, d, mode); });
				});
			});
		}
		bgFrame.open();
	}

	/* Adjust mode: hall drawing ('bg') or a layer (id). Move, scale, rotate; booths are inactive. */
	var adjusting = false;
	var adjPending = false;
	var adjTarget = 'bg';

	function tget() {
		if (adjTarget === 'bg') { return S.bgT; }
		var l = layerById(adjTarget);
		return l ? l.t : null;
	}
	function tset(t) {
		if (adjTarget === 'bg') { S.bgT = t; return; }
		var l = layerById(adjTarget);
		if (l) { l.t = t; }
	}
	function taspect() {
		if (adjTarget === 'bg') { return bgAspect(); }
		var l = layerById(adjTarget);
		if (!l) { return 1; }
		return l.nat ? l.nat.w / l.nat.h : l.t.w / l.t.h;
	}
	function tdraw() {
		if (adjTarget === 'bg') { drawBg(); } else { drawLayers(); }
		drawOutline();
	}

	function ensureBgT() {
		if (!S.bgT) { S.bgT = containRect(bgAspect()); S.bgT.r = 0; drawBg(); sync(); }
	}

	function startAdjust(target) {
		target = target || 'bg';
		var l = target === 'bg' ? null : layerById(target);
		if (target === 'bg' ? !S.bgUrl : !l) { return; }
		function go() {
			adjTarget = target;
			if (target === 'bg') { ensureBgT(); }
			adjusting = true;
			root.classList.add('is-adjust');
			adjBar.hidden = false;
			adjTitle.textContent = target === 'bg' ? 'Adjusting the hall drawing' : 'Adjusting layer: ' + (l.name || 'warstwa');
			bgAdjustBtn.classList.toggle('is-active', target === 'bg');
			select(null);
			updateAdj();
			drawOutline();
			updateBar();
			renderLayersUI();
			try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); }
		}
		var nat = target === 'bg' ? S.bgNat : l.nat;
		var url = target === 'bg' ? S.bgUrl : l.url;
		if (!nat) {
			getDims({ url: url, mime: /\.svg(\?|$)/i.test(url) ? 'image/svg+xml' : '' }, function (d) {
				if (d) { if (target === 'bg') { S.bgNat = { w: d.w, h: d.h }; } else { l.nat = { w: d.w, h: d.h }; } }
				go();
			});
		} else {
			go();
		}
	}

	function stopAdjust() {
		adjusting = false;
		root.classList.remove('is-adjust');
		adjBar.hidden = true;
		bgAdjustBtn.classList.remove('is-active');
		drawOutline();
		renderLayersUI();
	}

	function bgScalePct() {
		var t = tget();
		var fit = containRect(taspect());
		return t ? t.w / fit.w * 100 : 100;
	}

	function updateAdj() {
		setVal(adjScale, r2(bgScalePct()));
		var t = tget();
		setVal(adjRot, t ? r2(t.r || 0) : 0);
	}

	/** Image scale in % of fit-to-plan; center and rotation are kept. */
	function scaleBg(pct) {
		var t = tget();
		if (!t) { return; }
		pct = clamp(pct, 5, 2000);
		var fit = containRect(taspect());
		var cx = t.x + t.w / 2, cy = t.y + t.h / 2;
		var w = fit.w * pct / 100, h = fit.h * pct / 100;
		tset({ x: cx - w / 2, y: cy - h / 2, w: w, h: h, r: t.r || 0 });
		tdraw();
		updateAdj();
		commit();
	}

	adjScale.addEventListener('focus', function () { adjPending = true; });
	adjScale.addEventListener('input', function () {
		var v = parseFloat(adjScale.value);
		if (!isFinite(v) || v < 5 || !tget()) { return; }
		if (adjPending) { pushHist(); adjPending = false; }
		scaleBg(v);
	});
	adjRot.addEventListener('focus', function () { adjPending = true; });
	adjRot.addEventListener('input', function () {
		var v = parseFloat(adjRot.value), t = tget();
		if (!isFinite(v) || !t) { return; }
		if (adjPending) { pushHist(); adjPending = false; }
		t.r = ((v % 360) + 360) % 360;
		tdraw();
		commit();
	});

	bgAdjustBtn.addEventListener('click', function () {
		if (adjusting && adjTarget === 'bg') { stopAdjust(); } else { startAdjust('bg'); }
	});

	/** Rotate selected booths around the group center; labels are laid out again. */
	function rotateGroup(deg, noHist) {
		var bs = selIds().map(get);
		if (!bs.length || !deg) { return; }
		if (!noHist) { pushHist(); }
		var g = groupBox(bs.map(bbox));
		var gx = (g.x1 + g.x2) / 2, gy = (g.y1 + g.y2) / 2;
		var rad = deg * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
		bs.forEach(function (b) {
			var cx = b.x + b.w / 2 - gx, cy = b.y + b.h / 2 - gy;
			var nx = gx + cx * c - cy * sn, ny = gy + cx * sn + cy * c;
			b.x = r2(nx - b.w / 2);
			b.y = r2(ny - b.h / 2);
			if (b.shape !== 'circle') { b.r = r2((((b.r + deg) % 360) + 360) % 360); }
			drawBooth(b);
		});
		updateOverlay();
		if (bs.length === 1) { fillGeom(bs[0]); }
		commit();
	}

	/* Rotating with the handle: a single booth around its center, a group around the group center. */
	function startRotate(p, group) {
		var ids = selIds();
		if (!ids.length) { return null; }
		var cx, cy;
		if (group) {
			var gb = groupBox(ids.map(function (id) { return bbox(get(id)); }));
			cx = (gb.x1 + gb.x2) / 2;
			cy = (gb.y1 + gb.y2) / 2;
		} else {
			var b0 = get(S.sel);
			cx = b0.x + b0.w / 2;
			cy = b0.y + b0.h / 2;
		}
		return {
			mode: 'rotate', cx: cx, cy: cy, group: group, moved: false, snap: snapshot(),
			a0: Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI,
			base: group ? 0 : get(S.sel).r,
			starts: ids.map(function (id) { var b = get(id); return { b: b, x: b.x, y: b.y, r: b.r }; })
		};
	}

	function doRotate(d, p, shift) {
		var a = Math.atan2(p.y - d.cy, p.x - d.cx) * 180 / Math.PI;
		var delta = a - d.a0;
		// Resulting angle: booth rotation for a single booth, group rotation for a group.
		var target = d.base + delta;
		if (shift) {
			target = Math.round(target / 15) * 15;
		} else {
			var near = Math.round(target / 45) * 45;
			if (Math.abs(target - near) < 1.5) { target = near; }  // soft snapping to 0°, 45°, 90°…
			target = Math.round(target * 10) / 10;
		}
		delta = target - d.base;
		var rad = delta * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
		d.starts.forEach(function (st) {
			var b = st.b;
			var ox = st.x + b.w / 2 - d.cx, oy = st.y + b.h / 2 - d.cy;
			b.x = r2(d.cx + ox * c - oy * sn - b.w / 2);
			b.y = r2(d.cy + ox * sn + oy * c - b.h / 2);
			if (b.shape !== 'circle') { b.r = Math.round((((st.r + delta) % 360) + 360) % 360 * 100) / 100; }
			drawBooth(b);
		});
		updateOverlay();
		if (d.starts.length === 1) { fillGeom(d.starts[0].b); }
		var shown = ((target % 360) + 360) % 360;
		if (shown > 180) { shown -= 360; }
		angleLbl.textContent = fmt(shown, 1) + '°';
		angleLbl.setAttribute('x', r2(p.x));
		angleLbl.setAttribute('y', r2(p.y - 18 / S.zoom));
		angleLbl.setAttribute('font-size', r2(13 / S.zoom));
		angleLbl.style.display = '';
	}

	var logoFrame = null;
	function pickLogo() {
		if (!get(S.sel) || !window.wp || !wp.media) { return; }
		if (!logoFrame) {
			logoFrame = wp.media({
				title: 'Exhibitor logo',
				library: { type: 'image' },
				multiple: false,
				button: { text: 'Use as logo' }
			});
			logoFrame.on('select', function () {
				var a = logoFrame.state().get('selection').first().toJSON();
				var b = get(S.sel);
				if (!b) { return; }
				pushHist();
				b.logo = a.id;
				logos[a.id] = a.sizes && a.sizes.thumbnail ? a.sizes.thumbnail.url : a.url;
				fillProps();
				commit();
			});
		}
		logoFrame.open();
	}

	/* ================= Zones ================= */

	function zoneById(id) {
		for (var i = 0; i < S.zones.length; i++) { if (S.zones[i].id === id) { return S.zones[i]; } }
		return null;
	}

	function boothLabel(b) {
		return (b.num || '–') + (b.name ? ' – ' + b.name : ' – free');
	}

	function sortBooths(arr) {
		return arr.sort(function (a, b) {
			return a.num.localeCompare(b.num, 'en', { numeric: true, sensitivity: 'base' }) || a.name.localeCompare(b.name, 'en');
		});
	}

	/** Zone list in the “Zone” field of the selected booth. */
	function fillZoneSelect() {
		var keep = F.zone.value;
		while (F.zone.options.length > 1) { F.zone.remove(1); }
		S.zones.forEach(function (z) {
			var o = document.createElement('option');
			o.value = z.id;
			o.textContent = z.name || 'Unnamed zone';
			F.zone.appendChild(o);
		});
		F.zone.value = keep;
	}

	function freeZoneColor() {
		var used = S.zones.map(function (z) { return z.color; });
		for (var i = 0; i < PALETTE.length - 1; i++) { if (used.indexOf(PALETTE[i]) === -1) { return PALETTE[i]; } }
		return PALETTE[S.zones.length % (PALETTE.length - 1)];
	}

	function addZone() {
		pushHist();
		var z = normZone({ name: 'New zone', color: freeZoneColor() });
		S.zones.push(z);
		renderZones();
		fillProps();
		commit();
		var input = zonesBox.querySelector('[data-zone="' + z.id + '"] [data-zf="name"]');
		if (input) { input.focus(); input.select(); }
		zonePending = false;
	}

	function deleteZone(id) {
		var z = zoneById(id);
		if (!z) { return; }
		pushHist();
		S.zones = S.zones.filter(function (x) { return x.id !== id; });
		S.booths.forEach(function (b) { if (b.zone === id) { b.zone = ''; drawBooth(b); } });
		renderZones();
		fillProps();
		scheduleList();
		commit();
	}

	function moveZone(id, dir) {
		var i = S.zones.indexOf(zoneById(id)), j = i + dir;
		if (i < 0 || j < 0 || j >= S.zones.length) { return; }
		pushHist();
		var t = S.zones[i];
		S.zones[i] = S.zones[j];
		S.zones[j] = t;
		renderZones();
		fillProps();
		commit();
		var btn = zonesBox.querySelector('[data-zone="' + id + '"] [data-a="zone-' + (dir < 0 ? 'up' : 'down') + '"]');
		if (btn && !btn.disabled) { btn.focus(); }
	}

	/** Assign a booth to a zone ('' = no zone). */
	function setZone(boothId, zoneId) {
		var b = get(boothId);
		if (!b || b.zone === zoneId) { return; }
		pushHist();
		b.zone = zoneId;
		drawBooth(b);
		renderZones();
		fillProps();
		scheduleList();
		commit();
	}

	var zonesRaf = 0;
	function scheduleZones() {
		cancelAnimationFrame(zonesRaf);
		zonesRaf = requestAnimationFrame(renderZones);
	}

	function renderZones() {
		var focused = document.activeElement;
		var refocus = focused && zonesBox.contains(focused) && focused.getAttribute('data-zf') === 'add'
			? focused.closest('[data-zone]').getAttribute('data-zone') : null;

		zonesBox.innerHTML = '';
		zonesEmpty.hidden = S.zones.length > 0;

		S.zones.forEach(function (z, idx) {
			var members = sortBooths(S.booths.filter(function (b) { return b.zone === z.id; }));
			var card = document.createElement('div');
			card.className = 'bplan-ed__zone';
			card.setAttribute('data-zone', z.id);
			card.style.setProperty('--zone', z.color);

			var head = document.createElement('div');
			head.className = 'bplan-ed__zone-head';

			var color = document.createElement('input');
			color.type = 'color';
			color.value = z.color;
			color.setAttribute('form', 'bplan-detached');
			color.setAttribute('data-zf', 'color');
			color.setAttribute('aria-label', 'Zone color');

			var name = document.createElement('input');
			name.type = 'text';
			name.value = z.name;
			name.maxLength = 80;
			name.placeholder = 'Zone title';
			name.className = 'bplan-ed__zone-name';
			name.setAttribute('form', 'bplan-detached');
			name.setAttribute('data-zf', 'name');
			name.setAttribute('aria-label', 'Zone title');

			var count = document.createElement('span');
			count.className = 'bplan-ed__zone-count';
			count.textContent = members.length + ' ' + plural(members.length);

			head.appendChild(color);
			head.appendChild(name);
			head.appendChild(count);

			var tools = document.createElement('span');
			tools.className = 'bplan-ed__zone-tools';
			[['zone-up', '↑', 'Move up', idx === 0], ['zone-down', '↓', 'Move down', idx === S.zones.length - 1], ['zone-del', 'Delete', 'Delete zone (booths stay on the plan)', false]].forEach(function (t) {
				var bt = document.createElement('button');
				bt.type = 'button';
				bt.className = 'button-link bplan-ed__zone-btn' + (t[0] === 'zone-del' ? ' is-del' : '');
				bt.setAttribute('data-a', t[0]);
				bt.setAttribute('data-z', z.id);
				bt.title = t[2];
				bt.setAttribute('aria-label', t[2]);
				bt.textContent = t[1];
				bt.disabled = t[3];
				tools.appendChild(bt);
			});
			head.appendChild(tools);
			card.appendChild(head);

			var chips = document.createElement('div');
			chips.className = 'bplan-ed__chips';
			if (!members.length) {
				var none = document.createElement('span');
				none.className = 'bplan-ed__chips-empty';
				none.textContent = 'No exhibitors in this zone.';
				chips.appendChild(none);
			}
			members.forEach(function (b) {
				var chip = document.createElement('span');
				chip.className = 'bplan-ed__chip' + (b.name ? '' : ' is-free') + (isSel(b.id) ? ' is-sel' : '');
				var pick = document.createElement('button');
				pick.type = 'button';
				pick.className = 'bplan-ed__chip-pick';
				pick.setAttribute('data-a', 'zone-pick');
				pick.setAttribute('data-id', b.id);
				pick.title = 'Show on the plan';
				var n = document.createElement('b');
				n.textContent = b.num || '–';
				pick.appendChild(n);
				pick.appendChild(document.createTextNode(' ' + (b.name || 'free')));
				var rm = document.createElement('button');
				rm.type = 'button';
				rm.className = 'bplan-ed__chip-rm';
				rm.setAttribute('data-a', 'zone-rm');
				rm.setAttribute('data-id', b.id);
				rm.setAttribute('aria-label', 'Remove ' + boothLabel(b) + ' from zone');
				rm.title = 'Remove from zone';
				rm.textContent = '×';
				chip.appendChild(pick);
				chip.appendChild(rm);
				chips.appendChild(chip);
			});
			card.appendChild(chips);

			var add = document.createElement('select');
			add.className = 'bplan-ed__zone-add';
			add.setAttribute('form', 'bplan-detached');
			add.setAttribute('data-zf', 'add');
			add.setAttribute('aria-label', 'Add an exhibitor to the zone');
			var first = document.createElement('option');
			first.value = '';
			first.textContent = '+ Add an exhibitor to the zone…';
			add.appendChild(first);
			sortBooths(S.booths.filter(function (b) { return b.zone !== z.id; })).forEach(function (b) {
				var o = document.createElement('option');
				o.value = b.id;
				var other = zoneOf(b);
				o.textContent = boothLabel(b) + (other ? '  (teraz: ' + (other.name || 'unnamed zone') + ')' : '');
				add.appendChild(o);
			});
			add.disabled = add.options.length < 2;
			card.appendChild(add);

			zonesBox.appendChild(card);
		});

		if (refocus) {
			var sel = zonesBox.querySelector('[data-zone="' + refocus + '"] [data-zf="add"]');
			if (sel) { sel.focus(); }
		}
	}

	var zonePending = false;
	zonesBox.addEventListener('focusin', function (e) {
		if (e.target.getAttribute('data-zf') === 'name' || e.target.getAttribute('data-zf') === 'color') { zonePending = true; }
	});
	zonesBox.addEventListener('input', function (e) {
		var t = e.target, f = t.getAttribute('data-zf');
		var card = t.closest('[data-zone]');
		var z = card && zoneById(card.getAttribute('data-zone'));
		if (!z || (f !== 'name' && f !== 'color')) { return; }
		if (zonePending) { pushHist(); zonePending = false; }
		if (f === 'name') {
			z.name = t.value.slice(0, 80);
			fillZoneSelect();
			fillProps();
		} else if (/^#[0-9a-f]{6}$/i.test(t.value)) {
			z.color = t.value.toLowerCase();
			card.style.setProperty('--zone', z.color);
			S.booths.forEach(function (b) { if (b.zone === z.id) { drawBooth(b); } });
			scheduleList();
		}
		commit();
	});
	zonesBox.addEventListener('change', function (e) {
		var t = e.target;
		if (t.getAttribute('data-zf') !== 'add' || !t.value) { return; }
		var card = t.closest('[data-zone]');
		setZone(t.value, card.getAttribute('data-zone'));
	});

	/* ================= Scale in metres ================= */

	/** Scale bar in the bottom left corner of the plan (editor only). */
	function drawRuler() {
		while (rulerG.firstChild) { rulerG.removeChild(rulerG.firstChild); }
		if (!hasScale()) { return; }
		var target = toM(S.w) / 6, len = NICE_M[0];
		NICE_M.forEach(function (n) { if (n <= target) { len = n; } });
		var L = fromM(len), x = S.w * 0.02, y = S.h - S.h * 0.03, t = 6 / S.zoom, sw = 2 / S.zoom;
		var path = mk('path', { d: 'M' + r2(x) + ' ' + r2(y - t) + ' V' + r2(y) + ' H' + r2(x + L) + ' V' + r2(y - t), 'stroke-width': r2(sw) });
		var halo = mk('path', { d: path.getAttribute('d'), 'class': 'bplan-ed__ruler-halo', 'stroke-width': r2(sw * 3) });
		var txt = mk('text', { x: r2(x + L + 6 / S.zoom), y: r2(y), 'font-size': r2(12 / S.zoom), 'dominant-baseline': 'central' });
		txt.textContent = fmt(len) + ' m';
		rulerG.appendChild(halo);
		rulerG.appendChild(path);
		rulerG.appendChild(txt);
	}

	var measuring = null;

	function drawMeasure() {
		while (measureG.firstChild) { measureG.removeChild(measureG.firstChild); }
		if (!measuring || !measuring.pts.length) { return; }
		var p = measuring.pts, rr = 5 / S.zoom;
		if (p.length === 2) {
			measureG.appendChild(mk('line', { x1: r2(p[0].x), y1: r2(p[0].y), x2: r2(p[1].x), y2: r2(p[1].y), 'stroke-width': r2(2.5 / S.zoom) }));
			var d = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
			var lbl = mk('text', {
				x: r2((p[0].x + p[1].x) / 2), y: r2((p[0].y + p[1].y) / 2 - 10 / S.zoom),
				'font-size': r2(13 / S.zoom), 'text-anchor': 'middle'
			});
			lbl.textContent = hasScale() ? fmt(toM(d)) + ' m (current scale)' : fmt(d, 0) + ' units';
			measureG.appendChild(lbl);
		}
		p.forEach(function (q) { measureG.appendChild(mk('circle', { cx: r2(q.x), cy: r2(q.y), r: r2(rr), 'stroke-width': r2(2 / S.zoom) })); });
	}

	function updateScaleUI() {
		setVal(scW, hasScale() ? Math.round(toM(S.w) * 100) / 100 : '');
		scH.textContent = hasScale() ? 'height ≈ ' + fmt(toM(S.h), 1) + ' m' : '';
		scInfo.textContent = hasScale()
			? '1 m = ' + fmt(S.scale) + ' plan units. Grid every ' + fmt(toM(snapStep())) + ' m. Booth dimensions are entered in metres.'
			: 'The plan has no scale yet. Enter the width of the whole plan or measure a segment of known length on the drawing (e.g. a hall wall).';
	}

	function openScale() {
		if (adjusting) { stopAdjust(); }
		scaleBar.hidden = false;
		scaleBtn.classList.add('is-active');
		updateScaleUI();
	}

	function closeScale() {
		stopMeasure();
		scaleBar.hidden = true;
		scaleBtn.classList.remove('is-active');
	}

	/** New scale; optionally booths keep their size in metres (their size on the drawing changes). */
	function applyScale(ns) {
		if (!(ns > 0) || !isFinite(ns)) { return; }
		pushHist();
		if (scKeep.checked && S.scale > 0 && Math.abs(ns / S.scale - 1) > 1e-6) {
			var k = ns / S.scale;
			S.booths.forEach(function (b) {
				var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
				b.w = r2(b.w * k);
				b.h = r2(b.h * k);
				b.x = r2(cx - b.w / 2);
				b.y = r2(cy - b.h / 2);
			});
		}
		S.scale = ns;
		renderAll();
		commit();
		updateScaleUI();
	}

	function startMeasure() {
		measuring = { pts: [] };
		root.classList.add('is-measure');
		scMeasureBox.hidden = true;
		scInfo.textContent = 'Click the start and then the end of a segment of known length on the drawing.';
		select(null);
		try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); }
	}

	function stopMeasure() {
		measuring = null;
		root.classList.remove('is-measure');
		scMeasureBox.hidden = true;
		drawMeasure();
	}

	function measureClick(p) {
		if (measuring.pts.length >= 2) { measuring.pts = []; }
		measuring.pts.push({ x: p.x, y: p.y });
		drawMeasure();
		if (measuring.pts.length === 2) {
			scMeasureBox.hidden = false;
			scInfo.textContent = 'Enter the length of the marked segment in metres. The next click starts a new measurement.';
			scLen.value = '';
			scLen.focus();
		}
	}

	scW.addEventListener('change', function () {
		var m = parseFloat(scW.value);
		if (m > 0) { applyScale(S.w / m); }
	});
	scLen.addEventListener('keydown', function (e) {
		if (e.key === 'Enter') { e.preventDefault(); root.querySelector('[data-a="measure-apply"]').click(); }
	});

	/* ================= Toolbar ================= */

	root.addEventListener('click', function (e) {
		var add = e.target.closest('[data-add]');
		if (add) { if (adjusting) { stopAdjust(); } if (hallMode) { hallStop(); } addShape(add.getAttribute('data-add')); return; }
		var btn = e.target.closest('button[data-a]');
		if (!btn) { return; }
		var act = btn.getAttribute('data-a');
		if (adjusting && !/^(adj-|zoom-|fit$|max$|undo$|bg-adjust$|layer-)/.test(act)) { stopAdjust(); }
		if (measuring && !/^(measure|zoom-|fit$|max$|scale)/.test(act)) { stopMeasure(); }
		if (hallMode && !/^(hall|undo$|zoom-|fit$|max$)/.test(act)) { hallStop(); }
		switch (act) {
			case 'adj-in': if (tget()) { pushHist(); scaleBg(bgScalePct() + (e.shiftKey ? 10 : 1)); } break;
			case 'adj-out': if (tget()) { pushHist(); scaleBg(bgScalePct() - (e.shiftKey ? 10 : 1)); } break;
			case 'adj-fit':
				if (!tget()) { break; }
				pushHist();
				var fitR = containRect(taspect());
				fitR.r = 0;
				tset(fitR);
				tdraw();
				updateAdj();
				commit();
				break;
			case 'layer-add': if (adjusting) { stopAdjust(); } pickLayer(null); break;
			case 'layer-file': pickLayer(btn.getAttribute('data-l')); break;
			case 'layer-adjust':
				if (adjusting && adjTarget === btn.getAttribute('data-l')) { stopAdjust(); } else { startAdjust(btn.getAttribute('data-l')); }
				break;
			case 'layer-eye':
				var le = layerById(btn.getAttribute('data-l'));
				if (le) { le.hid = !le.hid; drawLayers(); renderLayersUI(); }
				break;
			case 'layer-up': moveLayer(btn.getAttribute('data-l'), 1); break;
			case 'layer-down': moveLayer(btn.getAttribute('data-l'), -1); break;
			case 'layer-del': deleteLayer(btn.getAttribute('data-l')); break;
			case 'rot-l15': rotateGroup(-15); break;
			case 'rot-r15': rotateGroup(15); break;
			case 'rot-l90': rotateGroup(-90); break;
			case 'rot-r90': rotateGroup(90); break;
			case 'rot-0':
				var rz = selIds().map(get).filter(function (x) { return x.r; });
				if (rz.length) {
					pushHist();
					rz.forEach(function (x) { x.r = 0; drawBooth(x); });
					updateOverlay();
					if (rz.length === 1) { fillGeom(rz[0]); }
					commit();
				}
				break;
			case 'grp-rot-l': rotateGroup(-(parseFloat(groupRot.value) || 0)); break;
			case 'grp-rot-r': rotateGroup(parseFloat(groupRot.value) || 0); break;
			case 'adj-done': stopAdjust(); break;
			case 'hall': if (hallMode) { hallStop(); } else { if (!scaleBar.hidden) { closeScale(); } hallStart(); } break;
			case 'hall-done': hallStop(); break;
			case 'hall-del': hallDelete(); break;
			case 'hall-dup': hallDuplicate(); break;
			case 'hall-front': hallOrder(true); break;
			case 'hall-back': hallOrder(false); break;
			case 'hall-rot-l15': hallRotateSel(-15); break;
			case 'hall-rot-r15': hallRotateSel(15); break;
			case 'hall-rot-l90': hallRotateSel(-90); break;
			case 'hall-rot-r90': hallRotateSel(90); break;
			case 'scale': if (scaleBar.hidden) { openScale(); } else { closeScale(); } break;
			case 'scale-done': closeScale(); break;
			case 'scale-off':
				if (S.scale) { pushHist(); S.scale = 0; renderAll(); commit(); }
				updateScaleUI();
				break;
			case 'measure': if (measuring) { stopMeasure(); updateScaleUI(); } else { startMeasure(); } break;
			case 'measure-apply':
				var mlen = parseFloat(scLen.value);
				if (measuring && measuring.pts.length === 2 && mlen > 0) {
					var du = Math.hypot(measuring.pts[1].x - measuring.pts[0].x, measuring.pts[1].y - measuring.pts[0].y);
					stopMeasure();
					if (du > 0) { applyScale(du / mlen); }
				}
				break;
			case 'al-left': case 'al-hcenter': case 'al-right': case 'al-top': case 'al-vmiddle': case 'al-bottom':
			case 'al-dist-h': case 'al-dist-v': case 'al-plan-h': case 'al-plan-v': case 'al-size':
				alignSel(act.slice(3));
				break;
			case 'bg': pickBg(); break;
			case 'bg-remove':
				pushHist();
				S.bg = 0;
				S.bgUrl = '';
				S.bgName = '';
				S.bgT = null;
				S.bgNat = null;
				stopAdjust();
				renderAll();
				commit();
				break;
			case 'undo': undo(); break;
			case 'zoom-in': S.autoFit = false; setZoom(S.zoom * 1.25); break;
			case 'zoom-out': S.autoFit = false; setZoom(S.zoom / 1.25); break;
			case 'fit': S.autoFit = true; fitZoom(); break;
			case 'max': toggleMax(); break;
			case 'dup': duplicateSel(false); break;
			case 'copy-data': duplicateSel(true); break;
			case 'del': removeSel(); break;
			case 'logo': pickLogo(); break;
			case 'logo-remove':
				var b = get(S.sel);
				if (b) { pushHist(); b.logo = 0; fillProps(); commit(); }
				break;
			case 'zone-add': addZone(); break;
			case 'zone-del': deleteZone(btn.getAttribute('data-z')); break;
			case 'zone-up': moveZone(btn.getAttribute('data-z'), -1); break;
			case 'zone-down': moveZone(btn.getAttribute('data-z'), 1); break;
			case 'zone-rm': setZone(btn.getAttribute('data-id'), ''); break;
			case 'zone-pick':
				if (e.shiftKey || e.ctrlKey || e.metaKey) { toggleSel(btn.getAttribute('data-id')); break; }
				select(btn.getAttribute('data-id'));
				reveal(btn.getAttribute('data-id'));
				break;
		}
	});

	$('[data-a="grid"]').addEventListener('change', function (e) {
		S.grid = e.target.checked;
		applyZoom();
	});

	function onDim(which, n) {
		var v = parseFloat(n.value);
		if (!isFinite(v) || v < 10) { n.value = r2(S[which]); return; }
		v = r2(clamp(v, 10, 50000));
		if (v === S[which]) { return; }
		pushHist();
		S[which] = v;
		renderAll();
		if (S.autoFit) { fitZoom(); }
		commit();
	}
	dimW.addEventListener('change', function () { onDim('w', dimW); });
	dimH.addEventListener('change', function () { onDim('h', dimH); });

	function toggleMax() {
		var on = !root.classList.contains('is-max');
		root.classList.toggle('is-max', on);
		document.documentElement.classList.toggle('bplan-ed-lock', on);
		var b = $('[data-a="max"]');
		b.textContent = on ? 'Close full view' : 'Full view';
		requestAnimationFrame(function () { if (S.autoFit) { fitZoom(); } });
	}

	/* ================= Mouse and touch on the canvas ================= */

	var drag = null;

	function rot(vx, vy, rad) {
		return { x: vx * Math.cos(rad) - vy * Math.sin(rad), y: vx * Math.sin(rad) + vy * Math.cos(rad) };
	}

	var spaceDown = false;

	svg.addEventListener('pointerdown', function (e) {
		if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) { return; }
		try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); }
		var p = toSvg(e.clientX, e.clientY);
		var b = get(S.sel);

		if (measuring) {
			if (e.pointerType === 'mouse' && e.button === 1) { drag = { mode: 'pan', cx: e.clientX, cy: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop, moved: false }; return; }
			measureClick(p);
			e.preventDefault();
			return;
		}
		if (hallMode) { hallDown(e, p); return; }
		if (adjusting && tget()) {
			drag = { mode: 'bg', sx: p.x, sy: p.y, x0: tget().x, y0: tget().y, moved: false, snap: snapshot() };
			try { svg.setPointerCapture(e.pointerId); } catch (err) {}
			e.preventDefault();
			return;
		}

		if ((e.target === rotHandle && b) || (e.target.getAttribute && e.target.getAttribute('data-group-rot-handle'))) {
			drag = startRotate(p, e.target !== rotHandle);
			if (drag) {
				try { svg.setPointerCapture(e.pointerId); } catch (err) {}
				e.preventDefault();
			}
			return;
		}

		if (e.target === handle && b) {
			var rad = b.r * Math.PI / 180;
			var c0 = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
			var tlv = rot(-b.w / 2, -b.h / 2, rad);
			var TL = { x: c0.x + tlv.x, y: c0.y + tlv.y };
			var loc = rot(p.x - TL.x, p.y - TL.y, -rad);
			drag = { mode: 'resize', id: b.id, TL: TL, rad: rad, offX: loc.x - b.w, offY: loc.y - b.h, w0: b.w, h0: b.h, x0: b.x, moved: false, snap: snapshot() };
		} else {
			var g = e.target.closest('.bplan-ed__booth');
			var panning = e.button === 1 || spaceDown || e.pointerType === 'touch';
			if (g && !panning) {
				var id = g.getAttribute('data-id');
				if (e.shiftKey || e.ctrlKey || e.metaKey) {
					toggleSel(id);
					e.preventDefault();
					return;
				}
				var wasSel = isSel(id);
				if (!wasSel) { select(id); } else if (S.sel !== id) { S.sel = id; fillProps(); }
				b = get(id);
				drag = {
					mode: 'move', id: id, sx: p.x, sy: p.y, ox: b.x, oy: b.y, moved: false, snap: snapshot(), wasSel: wasSel,
					starts: selIds().map(function (sid) { var sb = get(sid); return { b: sb, x: sb.x, y: sb.y }; })
				};
			} else if (panning) {
				drag = { mode: 'pan', cx: e.clientX, cy: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop, moved: false };
			} else {
				drag = { mode: 'marquee', sx: p.x, sy: p.y, add: e.shiftKey || e.ctrlKey || e.metaKey, base: S.sels.slice(), moved: false };
			}
		}
		try { svg.setPointerCapture(e.pointerId); } catch (err) {}
		e.preventDefault();
	});

	svg.addEventListener('pointermove', function (e) {
		if (!drag) { return; }
		if (drag.mode.indexOf('hall-') === 0) { hallMove(e); return; }
		if (drag.mode === 'bg') {
			var q = toSvg(e.clientX, e.clientY);
			var bx = q.x - drag.sx, by = q.y - drag.sy;
			if (!drag.moved && Math.hypot(bx, by) * S.zoom < 2) { return; }
			if (!drag.moved) { hist.push(drag.snap); if (hist.length > 100) { hist.shift(); } drag.moved = true; }
			var tt = tget();
			tt.x = drag.x0 + bx;
			tt.y = drag.y0 + by;
			tdraw();
			root.classList.add('is-panning');
			return;
		}
		if (drag.mode === 'rotate') {
			var rp = toSvg(e.clientX, e.clientY);
			if (!drag.moved) { hist.push(drag.snap); if (hist.length > 100) { hist.shift(); } drag.moved = true; }
			doRotate(drag, rp, e.shiftKey);
			return;
		}
		if (drag.mode === 'marquee') {
			var mq = toSvg(e.clientX, e.clientY);
			if (!drag.moved && Math.hypot(mq.x - drag.sx, mq.y - drag.sy) * S.zoom < 4) { return; }
			drag.moved = true;
			var x1 = Math.min(drag.sx, mq.x), y1 = Math.min(drag.sy, mq.y), x2 = Math.max(drag.sx, mq.x), y2 = Math.max(drag.sy, mq.y);
			marquee.style.display = '';
			marquee.setAttribute('x', r2(x1));
			marquee.setAttribute('y', r2(y1));
			marquee.setAttribute('width', r2(x2 - x1));
			marquee.setAttribute('height', r2(y2 - y1));
			marquee.setAttribute('stroke-width', r2(1 / S.zoom));
			var hits = S.booths.filter(function (sb) {
				var bx = bbox(sb);
				return bx.x2 >= x1 && bx.x1 <= x2 && bx.y2 >= y1 && bx.y1 <= y2;
			}).map(function (sb) { return sb.id; });
			setSelection(drag.add ? drag.base.concat(hits) : hits, null);
			return;
		}
		if (drag.mode === 'pan') {
			var dx = e.clientX - drag.cx, dy = e.clientY - drag.cy;
			if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) { return; }
			drag.moved = true;
			canvas.scrollLeft = drag.sl - dx;
			canvas.scrollTop = drag.st - dy;
			root.classList.add('is-panning');
			return;
		}

		var b = get(drag.id);
		if (!b) { return; }
		var p = toSvg(e.clientX, e.clientY);
		var snapOn = S.grid && !e.altKey;

		if (drag.mode === 'move') {
			var mx = p.x - drag.sx, my = p.y - drag.sy;
			if (!drag.moved && Math.hypot(mx, my) * S.zoom < 3) { return; }
			if (!drag.moved) { hist.push(drag.snap); if (hist.length > 100) { hist.shift(); } drag.moved = true; }
			var nx = drag.ox + mx, ny = drag.oy + my;
			if (snapOn) { nx = snapV(nx); ny = snapV(ny); }
			// The whole selection moves by the same vector as the grabbed booth.
			var ddx = nx - drag.ox, ddy = ny - drag.oy;
			drag.starts.forEach(function (st) {
				st.b.x = r2(st.x + ddx);
				st.b.y = r2(st.y + ddy);
				if (st.b !== b) { drawBooth(st.b); }
			});
		} else if (drag.mode === 'resize') {
			if (!drag.moved) { hist.push(drag.snap); if (hist.length > 100) { hist.shift(); } drag.moved = true; }
			var loc = rot(p.x - drag.TL.x, p.y - drag.TL.y, -drag.rad);
			var nw = loc.x - drag.offX, nh = loc.y - drag.offY;
			if (snapOn) {
				if (!b.r) { nw = snapV(drag.x0 + nw) - drag.x0; nh = snapV(b.y + nh) - b.y; } else { nw = snapV(nw); nh = snapV(nh); }
			}
			var minSz = hasScale() ? fromM(0.3) : 8;
			nw = Math.max(minSz, nw);
			nh = Math.max(minSz, nh);
			if (b.shape === 'circle' || b.shape === 'square') {
				var s = Math.abs(nw - drag.w0) >= Math.abs(nh - drag.h0) ? nw : nh;
				nw = nh = s;
			} else if (e.shiftKey) {
				nh = nw * drag.h0 / drag.w0;
			}
			var cv = rot(nw / 2, nh / 2, drag.rad);
			b.w = r2(nw);
			b.h = r2(nh);
			b.x = r2(drag.TL.x + cv.x - nw / 2);
			b.y = r2(drag.TL.y + cv.y - nh / 2);
		}
		drawBooth(b);
		updateOverlay();
		if (selIds().length === 1) { fillGeom(b); }
	});

	function endDrag() {
		if (!drag) { return; }
		var d = drag;
		drag = null;
		root.classList.remove('is-panning');
		if (d.mode.indexOf('hall-') === 0) { hallEnd(d); return; }
		if (d.mode === 'rotate') {
			angleLbl.style.display = 'none';
			if (d.moved) { commit(); }
			return;
		}
		if (d.mode === 'marquee') {
			marquee.style.display = 'none';
			if (!d.moved && !d.add) { select(null); }
			return;
		}
		if (d.mode === 'pan') { return; }
		if (d.mode === 'move' && !d.moved && d.wasSel && selIds().length > 1) {
			// A click (without moving) on a booth of a group selects only that booth.
			select(d.id);
			return;
		}
		if (d.mode === 'bg') {
			if (d.moved) { commit(); }
			return;
		}
		if (d.moved) { commit(); }
	}
	svg.addEventListener('pointerup', endDrag);
	svg.addEventListener('pointercancel', endDrag);

	canvas.addEventListener('wheel', function (e) {
		if (!(e.ctrlKey || e.metaKey)) { return; }
		e.preventDefault();
		S.autoFit = false;
		var dy = e.deltaY * (e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? 400 : 1));
		setZoom(S.zoom * Math.exp(-clamp(dy, -300, 300) * 0.002), e.clientX, e.clientY);
	}, { passive: false });

	/* ================= Hall drawing tools: walls and rooms ================= */

	var HALL_COLORS = ['#e5e7eb', '#cbd5e1', '#bbf7d0', '#bfdbfe', '#fde68a', '#fecaca', '#334155', '#111827'];
	var hallMode = false;
	var hallTool = 'select';
	var hallDraft = null;
	var hallSel = null;
	var hallBar = $('[data-hallbar]');
	var hallBtn = $('[data-a="hall"]');
	var hallProps = $('[data-hall-props]');
	var hallInfo = $('[data-hall-info]');
	var hallSwatches = $('[data-hall-swatches]');
	var HF = {};
	each(root.querySelectorAll('[data-hf]'), function (n) { HF[n.getAttribute('data-hf')] = n; });
	var lastHallHist = 0;

	HALL_COLORS.forEach(function (c) {
		var b = document.createElement('button');
		b.type = 'button';
		b.className = 'bplan-ed__swatch';
		b.style.background = c;
		b.setAttribute('data-hcolor', c);
		b.setAttribute('aria-label', 'Color ' + c);
		hallSwatches.appendChild(b);
	});

	function hallGet(id) {
		for (var i = 0; i < S.hall.length; i++) { if (S.hall[i].id === id) { return S.hall[i]; } }
		return null;
	}

	function hallHist() {
		var t = Date.now();
		if (t - lastHallHist > 700) { pushHist(); }
		lastHallHist = t;
	}

	function hallDefaultWall() {
		return hasScale() ? 0.25 * S.scale : Math.max(2, Math.min(S.w, S.h) / 200);
	}

	function ptsStr(pts) {
		return pts.map(function (p) { return r2(p.x) + ',' + r2(p.y); }).join(' ');
	}

	function hallLabelNode(h) {
		if (!h.n || h.pts.length < 3) { return null; }
		var xs = h.pts.map(function (p) { return p.x; }), ys = h.pts.map(function (p) { return p.y; });
		var minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs), miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
		var bw = maxx - minx, bh = maxy - miny, a = 0, cx = 0, cy = 0, n = h.pts.length;
		for (var i = 0; i < n; i++) {
			var p = h.pts[i], q = h.pts[(i + 1) % n], cr = p.x * q.y - q.x * p.y;
			a += cr; cx += (p.x + q.x) * cr; cy += (p.y + q.y) * cr;
		}
		if (Math.abs(a) < 1e-6) { cx = minx + bw / 2; cy = miny + bh / 2; } else { cx /= 3 * a; cy /= 3 * a; }
		var ref = Math.min(S.w, S.h);
		var fs = Math.min(bw * 0.9 / (Math.max(1, h.n.length) * 0.6), bh * 0.35, ref / 18);
		if (fs < ref / 220) { return null; }
		var t = mk('text', { 'class': 'bplan-ed__hall-name', x: r2(cx), y: r2(cy), 'font-size': r2(fs), 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: textColor(h.c) });
		t.textContent = h.n;
		return t;
	}

	function hallNode(h) {
		var g = mk('g', { 'class': 'bplan-ed__hall-el is-' + h.k, 'data-id': h.id });
		var pts = ptsStr(h.pts);
		if (h.k === 'floor') {
			g.appendChild(mk('polygon', { points: pts, fill: h.c, 'fill-opacity': h.op, stroke: shade(h.c, -0.32), 'stroke-width': r2(Math.max(1.5 / S.zoom, 0.2)), 'stroke-linejoin': 'round' }));
			var lbl = hallLabelNode(h);
			if (lbl) { g.appendChild(lbl); }
		} else {
			var tag = h.cl ? 'polygon' : 'polyline';
			g.appendChild(mk(tag, { points: pts, fill: 'none', stroke: h.c, 'stroke-width': r2(h.wd), 'stroke-linejoin': 'miter', 'stroke-linecap': 'square' }));
			g.appendChild(mk(tag, { 'class': 'bplan-ed__hall-hit', points: pts, fill: 'none', stroke: 'rgba(0,0,0,0)', 'stroke-width': r2(Math.max(h.wd, 12 / S.zoom)), 'stroke-linejoin': 'round' }));
		}
		return g;
	}

	function renderHall() {
		while (hallG.firstChild) { hallG.removeChild(hallG.firstChild); }
		S.hall.filter(function (h) { return h.k === 'floor'; }).forEach(function (h) { hallG.appendChild(hallNode(h)); });
		S.hall.filter(function (h) { return h.k !== 'floor'; }).forEach(function (h) { hallG.appendChild(hallNode(h)); });
		renderHallList();
	}

	var hallListEl = $('[data-hall-list]');
	/** Hall element list: a click selects the element. */
	function renderHallList() {
		if (!hallListEl) { return; }
		hallListEl.innerHTML = '';
		var nf = 0, nw = 0;
		S.hall.forEach(function (h) {
			var label = h.k === 'floor' ? (h.n ? h.n : 'Room ' + (++nf)) : 'Wall ' + (++nw);
			var b = document.createElement('button');
			b.type = 'button';
			b.className = 'bplan-ed__hall-chip' + (h.id === hallSel ? ' is-on' : '');
			b.setAttribute('data-hall-pick', h.id);
			var dot = document.createElement('span');
			dot.className = 'bplan-ed__hall-dot';
			dot.style.background = h.c;
			b.appendChild(dot);
			b.appendChild(document.createTextNode(label));
			hallListEl.appendChild(b);
		});
		hallListEl.hidden = !S.hall.length;
	}

	function hallBox(h) {
		var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		h.pts.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
		return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
	}

	function hallRotate(h, deg) {
		var bx = hallBox(h), rad = deg * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
		h.pts.forEach(function (p) {
			var dx = p.x - bx.cx, dy = p.y - bx.cy;
			p.x = r2(bx.cx + dx * c - dy * s);
			p.y = r2(bx.cy + dx * s + dy * c);
		});
	}

	function hallLenText(a, b) {
		var d = Math.hypot(b.x - a.x, b.y - a.y);
		return hasScale() ? fmt(toM(d), 2) + ' m' : String(Math.round(d));
	}

	function hallLabel(x, y, text) {
		var t = mk('text', { 'class': 'bplan-ed__hall-len', x: r2(x), y: r2(y), 'font-size': r2(12 / S.zoom), 'text-anchor': 'middle' });
		t.textContent = text;
		return t;
	}

	/** Selection, vertex handles and preview of the element being drawn. */
	function drawHallUI() {
		while (hallUI.firstChild) { hallUI.removeChild(hallUI.firstChild); }
		if (!hallMode) { return; }
		var z = S.zoom, h = hallSel ? hallGet(hallSel) : null;
		if (h && !hallDraft) {
			var tag = h.k === 'floor' || h.cl ? 'polygon' : 'polyline';
			hallUI.appendChild(mk(tag, { 'class': 'bplan-ed__hall-sel', points: ptsStr(h.pts), fill: 'none', 'stroke-width': r2(2 / z), 'stroke-dasharray': r2(6 / z) + ' ' + r2(4 / z) }));
			var n = h.pts.length, closed = h.k === 'floor' || h.cl, segs = closed ? n : n - 1, i;
			for (i = 0; i < segs; i++) {
				var a = h.pts[i], b = h.pts[(i + 1) % n];
				hallUI.appendChild(mk('circle', { 'class': 'bplan-ed__hall-m', 'data-hm': i, cx: r2((a.x + b.x) / 2), cy: r2((a.y + b.y) / 2), r: r2(4 / z), 'stroke-width': r2(1.5 / z) }));
			}
			for (i = 0; i < n; i++) {
				hallUI.appendChild(mk('circle', { 'class': 'bplan-ed__hall-v', 'data-hv': i, cx: r2(h.pts[i].x), cy: r2(h.pts[i].y), r: r2(6 / z), 'stroke-width': r2(2 / z) }));
			}
		}
		if (hallDraft) {
			var d = hallDraft, pts = d.pts.slice();
			if (d.cur) { pts.push(d.cur); }
			if (d.rect) {
				var r = d.rect;
				hallUI.appendChild(mk('rect', { 'class': 'bplan-ed__hall-draft', x: r2(Math.min(r.x0, r.x1)), y: r2(Math.min(r.y0, r.y1)), width: r2(Math.abs(r.x1 - r.x0)), height: r2(Math.abs(r.y1 - r.y0)), fill: 'none', 'stroke-width': r2(2 / z) }));
				var rw = Math.abs(r.x1 - r.x0), rh = Math.abs(r.y1 - r.y0);
				hallUI.appendChild(hallLabel((r.x0 + r.x1) / 2, Math.min(r.y0, r.y1) - 6 / z, hallLenText({ x: 0, y: 0 }, { x: rw, y: 0 }) + ' × ' + hallLenText({ x: 0, y: 0 }, { x: rh, y: 0 })));
			} else {
				hallUI.appendChild(mk(d.k === 'floor' ? 'polygon' : 'polyline', { 'class': 'bplan-ed__hall-draft', points: ptsStr(pts), fill: 'none', 'stroke-width': r2(2 / z), 'stroke-dasharray': r2(6 / z) + ' ' + r2(4 / z) }));
				d.pts.forEach(function (p, i) {
					hallUI.appendChild(mk('circle', { 'class': 'bplan-ed__hall-v' + (i === 0 ? ' is-first' : ''), cx: r2(p.x), cy: r2(p.y), r: r2((i === 0 ? 7 : 4) / z), 'stroke-width': r2(2 / z), 'pointer-events': 'none' }));
				});
				if (d.cur && d.pts.length) {
					var last = d.pts[d.pts.length - 1];
					hallUI.appendChild(hallLabel((last.x + d.cur.x) / 2, (last.y + d.cur.y) / 2 - 8 / z, hallLenText(last, d.cur)));
				}
			}
		}
	}

	function hallMessage() {
		var t = {
			select: 'Click an element to select it. Drag to move; corner handles change the shape, the smaller circles on edges add a corner (Alt + click or double-click on a corner removes it). Delete removes the element.',
			wall: 'Click successive wall points. Double-click or Enter ends the wall, clicking the first point closes the outline. Shift = 45° angles, Alt = no snapping, Backspace removes a point, Esc cancels.',
			floor: 'Click the corners of a room or area. Clicking the first point or Enter closes the shape. Shift = 45° angles, Alt = no snapping, Backspace removes a point, Esc cancels.',
			rectwall: 'Drag on the plan to draw four walls as a rectangle.',
			rectfloor: 'Drag on the plan to draw a rectangular room or area.'
		};
		hallInfo.textContent = t[hallTool] || '';
	}

	function hallSetTool(t) {
		hallDraft = null;
		hallTool = t;
		each(hallBar.querySelectorAll('[data-hall-tool]'), function (b) { b.classList.toggle('is-active', b.getAttribute('data-hall-tool') === t); });
		root.classList.toggle('is-halldraw', t !== 'select');
		if (t !== 'select') { hallSel = null; fillHallProps(); }
		hallMessage();
		drawHallUI();
	}

	function hallStart(id) {
		if (hallMode) { return; }
		hallMode = true;
		select(null);
		root.classList.add('is-hall');
		hallBar.hidden = false;
		hallBtn.classList.add('is-active');
		hallSetTool(S.hall.length ? 'select' : 'rectfloor');
		if (id && hallGet(id)) { hallSel = id; }
		fillHallProps();
		drawHallUI();
		try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); }
	}

	function hallStop() {
		if (!hallMode) { return; }
		hallDraft = null;
		hallMode = false;
		hallSel = null;
		root.classList.remove('is-hall', 'is-halldraw');
		hallBar.hidden = true;
		hallBtn.classList.remove('is-active');
		drawHallUI();
	}

	function fillHallProps() {
		var h = hallSel ? hallGet(hallSel) : null;
		if (!hallProps) { return; }
		hallProps.hidden = !h;
		if (!h) { return; }
		each(hallProps.querySelectorAll('[data-hf-box]'), function (b) { b.hidden = b.getAttribute('data-hf-box') !== h.k; });
		if (document.activeElement !== HF.c) { HF.c.value = h.c; }
		each(hallSwatches.children, function (b) { b.classList.toggle('is-on', b.getAttribute('data-hcolor') === h.c); });
		if (document.activeElement !== HF.wd) { HF.wd.value = hasScale() ? r2(toM(h.wd)) : r2(h.wd); }
		HF.cl.checked = !!h.cl;
		HF.cl.disabled = h.pts.length < 3;
		if (document.activeElement !== HF.n) { HF.n.value = h.n; }
		HF.op.value = Math.round(h.op * 100);
		var bx = hallBox(h), m = function (v) { return hasScale() ? r2(toM(v)) : r2(v); };
		if (document.activeElement !== HF.bw) { HF.bw.value = m(bx.w); }
		if (document.activeElement !== HF.bh) { HF.bh.value = m(bx.h); }
		if (document.activeElement !== HF.bx) { HF.bx.value = m(bx.x); }
		if (document.activeElement !== HF.by) { HF.by.value = m(bx.y); }
		each(hallProps.querySelectorAll('[data-unit]'), function (u) { u.textContent = hasScale() ? ' (m)' : ' (units)'; });
		hallInfo.textContent = hasScale() ? hallInfo.textContent : 'Dimensions are in plan units. Set the scale in metres and width, length and position will be in metres.';
		renderHallList();
	}

	function hallSelect(id) {
		hallSel = id;
		fillHallProps();
		renderHallList();
		drawHallUI();
	}

	function onHallField(e) {
		var h = hallSel ? hallGet(hallSel) : null;
		var k = e.target && e.target.getAttribute && e.target.getAttribute('data-hf');
		if (!h || !k) { return; }
		hallHist();
		if (k === 'c') { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { h.c = e.target.value.toLowerCase(); } }
		else if (k === 'wd') {
			var v = parseFloat(String(e.target.value).replace(',', '.'));
			if (v > 0) { h.wd = clamp(hasScale() ? fromM(v) : v, 0.1, Math.max(1, Math.min(S.w, S.h) * 0.2)); }
		}
		else if (k === 'n') { h.n = e.target.value.slice(0, 80); }
		else if (k === 'op') { h.op = clamp(parseInt(e.target.value, 10) / 100 || 1, 0.1, 1); }
		else if (k === 'cl') { h.cl = !!e.target.checked && h.pts.length >= 3; }
		else if (k === 'bw' || k === 'bh' || k === 'bx' || k === 'by') {
			var nv = parseFloat(String(e.target.value).replace(',', '.'));
			if (!isFinite(nv)) { return; }
			var u = hasScale() ? fromM(nv) : nv, bb = hallBox(h);
			if (k === 'bw' || k === 'bh') {
				if (u <= 0.01) { return; }
				var sxw = k === 'bw' && bb.w > 1e-6 ? u / bb.w : 1, syh = k === 'bh' && bb.h > 1e-6 ? u / bb.h : 1;
				h.pts.forEach(function (p) { p.x = r2(bb.x + (p.x - bb.x) * sxw); p.y = r2(bb.y + (p.y - bb.y) * syh); });
			} else {
				var ddx = k === 'bx' ? u - bb.x : 0, ddy = k === 'by' ? u - bb.y : 0;
				h.pts.forEach(function (p) { p.x = r2(p.x + ddx); p.y = r2(p.y + ddy); });
			}
		}
		renderHall();
		drawHallUI();
		fillHallProps();
		commit();
	}
	hallBar.addEventListener('input', onHallField);
	hallBar.addEventListener('change', onHallField);
	hallBar.addEventListener('click', function (e) {
		var sw = e.target.closest('[data-hcolor]');
		if (sw) {
			var h = hallSel ? hallGet(hallSel) : null;
			if (h) { pushHist(); h.c = sw.getAttribute('data-hcolor'); renderHall(); drawHallUI(); fillHallProps(); commit(); }
			return;
		}
		var pick = e.target.closest('[data-hall-pick]');
		if (pick) {
			if (hallTool !== 'select') { hallSetTool('select'); }
			hallSelect(pick.getAttribute('data-hall-pick'));
			renderHallList();
			return;
		}
		var tb = e.target.closest('[data-hall-tool]');
		if (tb) { hallSetTool(tb.getAttribute('data-hall-tool')); try { canvas.focus({ preventScroll: true }); } catch (er) { canvas.focus(); } }
	});

	function hallDelete() {
		var h = hallSel ? hallGet(hallSel) : null;
		if (!h) { return; }
		pushHist();
		S.hall = S.hall.filter(function (x) { return x.id !== h.id; });
		hallSel = null;
		renderHall();
		fillHallProps();
		drawHallUI();
		commit();
	}

	function hallOrder(front) {
		var h = hallSel ? hallGet(hallSel) : null;
		if (!h) { return; }
		pushHist();
		S.hall = S.hall.filter(function (x) { return x.id !== h.id; });
		if (front) { S.hall.push(h); } else { S.hall.unshift(h); }
		renderHall();
		drawHallUI();
		commit();
	}

	function hallRotateSel(deg) {
		var h = hallSel ? hallGet(hallSel) : null;
		if (!h) { return; }
		pushHist();
		hallRotate(h, deg);
		renderHall();
		fillHallProps();
		drawHallUI();
		commit();
	}

	function hallDuplicate() {
		var h = hallSel ? hallGet(hallSel) : null;
		if (!h) { return; }
		pushHist();
		var c = normHall(JSON.parse(JSON.stringify(h)));
		c.id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
		var off = snapStep() * 2;
		c.pts.forEach(function (p) { p.x += off; p.y += off; });
		S.hall.push(c);
		hallSel = c.id;
		renderHall();
		fillHallProps();
		drawHallUI();
		commit();
	}

	/** Point snapped to the grid, to existing corners and (with Shift) to 45° angles. */
	function hallSnap(p, e, from, skip) {
		var q = { x: p.x, y: p.y };
		var free = e && e.altKey;
		if (!free) {
			var best = null, bd = 10 / S.zoom;
			var cand = function (v, id, i) {
				if (skip && skip.id === id && skip.i === i) { return; }
				var dd = Math.hypot(v.x - p.x, v.y - p.y);
				if (dd < bd) { bd = dd; best = v; }
			};
			S.hall.forEach(function (h) { h.pts.forEach(function (v, i) { cand(v, h.id, i); }); });
			if (hallDraft) { hallDraft.pts.forEach(function (v, i) { cand(v, '__draft', i); }); }
			if (best) { return { x: best.x, y: best.y }; }
			q.x = snapV(q.x);
			q.y = snapV(q.y);
		}
		if (e && e.shiftKey && from) {
			var dx = p.x - from.x, dy = p.y - from.y, len = Math.hypot(dx, dy);
			var ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
			q = { x: from.x + Math.cos(ang) * len, y: from.y + Math.sin(ang) * len };
			if (!free) { q.x = r2(q.x); q.y = r2(q.y); }
		}
		var lim = Math.max(S.w, S.h) * 3;
		q.x = clamp(q.x, -lim, lim);
		q.y = clamp(q.y, -lim, lim);
		return q;
	}

	function hallAdd(k, pts, cl) {
		var h = normHall({ k: k, pts: pts.map(function (p) { return [p.x, p.y]; }), wd: hallDefaultWall(), op: k === 'floor' ? 0.9 : 1, cl: cl });
		if (k === 'floor') { h.c = '#e5e7eb'; }
		pushHist();
		S.hall.push(h);
		hallSel = h.id;
		renderHall();
		fillHallProps();
		drawHallUI();
		commit();
		return h;
	}

	function hallFinish(close) {
		var d = hallDraft;
		if (!d) { return; }
		var pts = d.pts.slice();
		// Remove a duplicated last point (after a double-click).
		while (pts.length > 1 && Math.hypot(pts[pts.length - 1].x - pts[pts.length - 2].x, pts[pts.length - 1].y - pts[pts.length - 2].y) < 1e-6) { pts.pop(); }
		hallDraft = null;
		if (d.k === 'floor' ? pts.length < 3 : pts.length < 2) { drawHallUI(); return; }
		hallAdd(d.k, pts, d.k === 'wall' && close && pts.length >= 3);
	}

	function hallRemoveVertex(h, i) {
		var min = h.k === 'floor' ? 3 : 2;
		pushHist();
		if (h.pts.length <= min) {
			S.hall = S.hall.filter(function (x) { return x.id !== h.id; });
			hallSel = null;
		} else {
			h.pts.splice(i, 1);
			if (h.pts.length < 3) { h.cl = false; }
		}
		renderHall();
		fillHallProps();
		drawHallUI();
		commit();
	}

	function hallDown(e, p) {
		var mouse = e.pointerType === 'mouse';
		if ((mouse && e.button === 1) || spaceDown) {
			drag = { mode: 'pan', cx: e.clientX, cy: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop, moved: false };
			try { svg.setPointerCapture(e.pointerId); } catch (err) {}
			e.preventDefault();
			return;
		}
		var t = e.target, sp;
		if (hallTool === 'select') {
			var h = hallSel ? hallGet(hallSel) : null;
			var hv = t.closest && t.closest('[data-hv]'), hm = t.closest && t.closest('[data-hm]');
			if (h && hv) {
				var vi = +hv.getAttribute('data-hv');
				if (e.altKey) { hallRemoveVertex(h, vi); e.preventDefault(); return; }
				drag = { mode: 'hall-v', id: h.id, i: vi, moved: false, snap: snapshot() };
			} else if (h && hm) {
				var mi = +hm.getAttribute('data-hm');
				var a = h.pts[mi], b = h.pts[(mi + 1) % h.pts.length];
				pushHist();
				h.pts.splice(mi + 1, 0, { x: r2((a.x + b.x) / 2), y: r2((a.y + b.y) / 2) });
				renderHall();
				drawHallUI();
				drag = { mode: 'hall-v', id: h.id, i: mi + 1, moved: true, snap: null };
			} else {
				var el = t.closest && t.closest('.bplan-ed__hall-el');
				if (el) {
					var eh = hallGet(el.getAttribute('data-id'));
					if (eh) {
						hallSelect(eh.id);
						drag = { mode: 'hall-move', id: eh.id, sx: p.x, sy: p.y, starts: eh.pts.map(function (q) { return { x: q.x, y: q.y }; }), moved: false, snap: snapshot() };
					}
				} else {
					hallSelect(null);
					drag = { mode: 'pan', cx: e.clientX, cy: e.clientY, sl: canvas.scrollLeft, st: canvas.scrollTop, moved: false };
				}
			}
		} else if (hallTool === 'rectwall' || hallTool === 'rectfloor') {
			sp = hallSnap(p, e);
			hallDraft = { k: hallTool === 'rectwall' ? 'wall' : 'floor', pts: [], rect: { x0: sp.x, y0: sp.y, x1: sp.x, y1: sp.y } };
			drag = { mode: 'hall-rect', moved: false };
		} else {
			var from = hallDraft && hallDraft.pts.length ? hallDraft.pts[hallDraft.pts.length - 1] : null;
			sp = hallSnap(p, e, from);
			if (!hallDraft) {
				hallDraft = { k: hallTool, pts: [sp], cur: sp };
			} else {
				var first = hallDraft.pts[0];
				if (hallDraft.pts.length >= 3 && Math.hypot(first.x - p.x, first.y - p.y) < 10 / S.zoom) {
					hallFinish(true);
					e.preventDefault();
					return;
				}
				if (Math.hypot(from.x - sp.x, from.y - sp.y) < 3 / S.zoom) {
					hallFinish(false);
					e.preventDefault();
					return;
				}
				hallDraft.pts.push(sp);
				hallDraft.cur = sp;
			}
			drawHallUI();
			e.preventDefault();
			return;
		}
		if (drag) { try { svg.setPointerCapture(e.pointerId); } catch (err) {} }
		drawHallUI();
		e.preventDefault();
	}

	function hallMove(e) {
		var d = drag, p = toSvg(e.clientX, e.clientY), h;
		if (d.mode === 'hall-rect') {
			var sp = hallSnap(p, e);
			hallDraft.rect.x1 = sp.x;
			hallDraft.rect.y1 = sp.y;
			d.moved = true;
			drawHallUI();
			return;
		}
		h = hallGet(d.id);
		if (!h) { return; }
		if (d.mode === 'hall-v') {
			var q = hallSnap(p, e, null, { id: h.id, i: d.i });
			if (e.shiftKey) {
				var n = h.pts.length, prev = h.pts[(d.i + n - 1) % n];
				q = hallSnap(p, e, prev, { id: h.id, i: d.i });
			}
			if (!d.moved) { if (d.snap) { hist.push(d.snap); if (hist.length > 100) { hist.shift(); } } d.moved = true; }
			h.pts[d.i].x = r2(q.x);
			h.pts[d.i].y = r2(q.y);
		} else if (d.mode === 'hall-move') {
			var dx = p.x - d.sx, dy = p.y - d.sy;
			if (!d.moved && Math.hypot(dx, dy) * S.zoom < 3) { return; }
			if (!d.moved) { hist.push(d.snap); if (hist.length > 100) { hist.shift(); } d.moved = true; }
			if (!e.altKey) {
				dx = snapV(d.starts[0].x + dx) - d.starts[0].x;
				dy = snapV(d.starts[0].y + dy) - d.starts[0].y;
			}
			h.pts.forEach(function (pt, i) { pt.x = r2(d.starts[i].x + dx); pt.y = r2(d.starts[i].y + dy); });
		}
		renderHall();
		drawHallUI();
	}

	function hallEnd(d) {
		if (d.mode === 'hall-rect') {
			var r = hallDraft && hallDraft.rect, k = hallDraft && hallDraft.k;
			hallDraft = null;
			if (r && Math.abs(r.x1 - r.x0) > snapStep() / 2 && Math.abs(r.y1 - r.y0) > snapStep() / 2) {
				var x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
				hallAdd(k, [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], k === 'wall');
			} else {
				drawHallUI();
			}
			return;
		}
		if (d.moved) { fillHallProps(); commit(); }
		drawHallUI();
	}

	/** Preview of the segment under the cursor (without dragging). */
	svg.addEventListener('pointermove', function (e) {
		if (!hallMode || drag || !hallDraft || !hallDraft.pts.length) { return; }
		var last = hallDraft.pts[hallDraft.pts.length - 1];
		hallDraft.cur = hallSnap(toSvg(e.clientX, e.clientY), e, last);
		drawHallUI();
	});

	svg.addEventListener('dblclick', function (e) {
		if (!hallMode) {
			var el0 = e.target.closest && e.target.closest('.bplan-ed__hall-el');
			if (el0 && !e.target.closest('.bplan-ed__booth') && !adjusting && !measuring) { hallStart(el0.getAttribute('data-id')); }
			return;
		}
		if (hallTool !== 'select') { return; }
		var hv = e.target.closest && e.target.closest('[data-hv]');
		var h = hallSel ? hallGet(hallSel) : null;
		if (hv && h) { hallRemoveVertex(h, +hv.getAttribute('data-hv')); }
	});

	/** Keys in drawing mode; returns true when the key was handled. */
	function hallKey(e) {
		var key = e.key, mod = e.ctrlKey || e.metaKey;
		if (key === 'Escape') {
			if (hallDraft) { hallDraft = null; drawHallUI(); } else if (hallSel) { hallSelect(null); } else if (hallTool !== 'select') { hallSetTool('select'); } else { hallStop(); }
			return true;
		}
		if (key === 'Enter' && hallDraft && hallDraft.pts.length) { hallFinish(false); return true; }
		if (key === 'Backspace' && hallDraft && hallDraft.pts.length) {
			hallDraft.pts.pop();
			if (!hallDraft.pts.length) { hallDraft = null; } else { hallDraft.cur = hallDraft.pts[hallDraft.pts.length - 1]; }
			drawHallUI();
			return true;
		}
		if ((key === 'Delete' || key === 'Backspace') && hallSel) { hallDelete(); return true; }
		if (mod && (key === 'd' || key === 'D') && hallSel) { hallDuplicate(); return true; }
		if (hallSel && hallTool === 'select' && /^Arrow/.test(key)) {
			var h = hallGet(hallSel), st = e.shiftKey ? snapStep() : 1, mx = 0, my = 0;
			if (key === 'ArrowLeft') { mx = -st; } else if (key === 'ArrowRight') { mx = st; } else if (key === 'ArrowUp') { my = -st; } else { my = st; }
			if (h) {
				hallHist();
				h.pts.forEach(function (p) { p.x = r2(p.x + mx); p.y = r2(p.y + my); });
				renderHall();
				drawHallUI();
				fillHallProps();
				commit();
			}
			return true;
		}
		return false;
	}

	/* ================= Keyboard ================= */

	var lastKeyHist = 0;
	root.addEventListener('keydown', function (e) {
		var t = e.target, tag = (t.tagName || '').toLowerCase();
		var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
		var mod = e.ctrlKey || e.metaKey;
		var key = e.key;

		if (typing) {
			if (key === 'Escape') { t.blur(); }
			return;
		}
		if (mod && (key === 'z' || key === 'Z') && !e.shiftKey) { e.preventDefault(); undo(); return; }
		if (hallMode && hallKey(e)) { e.preventDefault(); return; }
		if (mod && (key === 'd' || key === 'D')) { e.preventDefault(); duplicateSel(e.shiftKey); return; }
		if (mod && (key === 'a' || key === 'A') && t === canvas) {
			e.preventDefault();
			setSelection(S.booths.map(function (x) { return x.id; }), S.sel);
			return;
		}
		if (key === ' ' && t === canvas) { e.preventDefault(); spaceDown = true; root.classList.add('is-space'); return; }
		if (adjusting && (key === 'Escape' || key === 'Enter') && t === canvas) { e.preventDefault(); stopAdjust(); return; }
		if (key === 'Escape') {
			if (measuring) { stopMeasure(); updateScaleUI(); return; }
			if (adjusting) { stopAdjust(); return; }
			if (selIds().length) { select(null); } else if (root.classList.contains('is-max')) { toggleMax(); }
			return;
		}
		if (t !== canvas) { return; }

		if (adjusting && tget()) {
			var st = e.shiftKey ? snapStep() : 1, mx = 0, my = 0;
			if (key === 'ArrowLeft') { mx = -st; } else if (key === 'ArrowRight') { mx = st; }
			else if (key === 'ArrowUp') { my = -st; } else if (key === 'ArrowDown') { my = st; } else { return; }
			e.preventDefault();
			var tnow = Date.now();
			if (tnow - lastKeyHist > 700) { pushHist(); }
			lastKeyHist = tnow;
			tget().x += mx;
			tget().y += my;
			tdraw();
			commit();
			return;
		}

		var moving = selIds().map(get);
		if (!moving.length) { return; }
		if (key === 'Delete' || key === 'Backspace') { e.preventDefault(); removeSel(); return; }
		if (key === '[' || key === ']' || key === '{' || key === '}') {
			// [ ] rotates by 1°, with Shift by 15°.
			e.preventDefault();
			var rnow = Date.now();
			if (rnow - lastKeyHist > 700) { pushHist(); }
			lastKeyHist = rnow;
			var rdeg = (e.shiftKey ? 15 : 1) * ((key === ']' || key === '}') ? 1 : -1);
			rotateGroup(rdeg, true);
			return;
		}

		var step = e.shiftKey ? snapStep() : 1, dx = 0, dy = 0;
		if (key === 'ArrowLeft') { dx = -step; }
		else if (key === 'ArrowRight') { dx = step; }
		else if (key === 'ArrowUp') { dy = -step; }
		else if (key === 'ArrowDown') { dy = step; }
		else { return; }
		e.preventDefault();
		var now = Date.now();
		if (now - lastKeyHist > 700) { pushHist(); }
		lastKeyHist = now;
		moving.forEach(function (mb) {
			mb.x = r2(mb.x + dx);
			mb.y = r2(mb.y + dy);
			drawBooth(mb);
		});
		updateOverlay();
		if (moving.length === 1) { fillGeom(moving[0]); }
		commit();
	});
	root.addEventListener('keyup', function (e) {
		if (e.key === ' ') { spaceDown = false; root.classList.remove('is-space'); }
	});
	window.addEventListener('blur', function () { spaceDown = false; root.classList.remove('is-space'); });

	/* ================= Copying the code ================= */

	document.addEventListener('click', function (e) {
		var btn = e.target.closest('[data-bplan-copy]');
		if (!btn) { return; }
		var text = btn.getAttribute('data-bplan-copy');
		var label = btn.textContent;
		function done() {
			btn.textContent = 'Copied';
			setTimeout(function () { btn.textContent = label; }, 1600);
		}
		if (navigator.clipboard && window.isSecureContext) {
			navigator.clipboard.writeText(text).then(done, fallback);
		} else {
			fallback();
		}
		function fallback() {
			var ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try { document.execCommand('copy'); done(); } catch (err) {}
			document.body.removeChild(ta);
		}
	});

	// Preview label alignment right after changing it in the “Display settings” box.
	var alignOpt = document.getElementById('bplan-opt-align');
	if (alignOpt) { alignOpt.addEventListener('change', scheduleLabels); }
	var rotOpt = document.getElementById('bplan-opt-lrot');
	if (rotOpt) { rotOpt.addEventListener('change', scheduleLabels); }
	var numOpt = document.getElementById('bplan-opt-num-pos');
	if (numOpt) { numOpt.addEventListener('change', scheduleLabels); }

	// Title font: preview on booths in the editor; the “Custom” field only for that option.
	var FONTS = CFG.fonts || {};
	function fontStack(part) {
		var sel = document.querySelector('[data-font-select="' + part + '"]');
		if (!sel) { return ''; }
		if (sel.value === 'custom') {
			var inp = document.getElementById('bplan-opt-font-' + part + '-custom');
			var n = inp ? inp.value.replace(/[^\p{L}\p{N} _-]/gu, '').trim() : '';
			return n ? '"' + n + '", system-ui, sans-serif' : '';
		}
		return FONTS[sel.value] || '';
	}
	function syncFonts() {
		each(document.querySelectorAll('[data-font-custom]'), function (box) {
			var sel = document.querySelector('[data-font-select="' + box.getAttribute('data-font-custom') + '"]');
			box.hidden = !sel || sel.value !== 'custom';
		});
		var st = fontStack('title');
		if (st) { root.style.setProperty('--bplan-ed-font', st); } else { root.style.removeProperty('--bplan-ed-font'); }
		refitAll();
	}
	each(document.querySelectorAll('[data-font-select], [id^="bplan-opt-font-"][id$="-custom"]'), function (n) {
		n.addEventListener(n.tagName === 'SELECT' ? 'change' : 'input', syncFonts);
	});
	if (fontStack('title')) { root.style.setProperty('--bplan-ed-font', fontStack('title')); }

	/* ================= Start ================= */

	renderAll();
	sync();
	requestAnimationFrame(function () {
		fitZoom();
		if (needsFit) { refitAll(); }
	});

	if (window.ResizeObserver) {
		new ResizeObserver(function () {
			if (S.autoFit) { fitZoom(); }
			if (needsFit) { refitAll(); }
		}).observe(canvas);
	}
})();
