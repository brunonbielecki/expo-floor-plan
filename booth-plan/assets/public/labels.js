/*!
 * Booth Plan — booth label layout (shared by the page and the editor). Numbers: one common size on the whole plan. Label rotation: horizontal, vertical, diagonal, along the booth or automatic, where each booth gets the angle at which the label reaches the common size. Exhibitor names: uppercase, wrapped to 3 lines, one common size chosen so that the hardest name fits. The same math exists in PHP (BoothPlan_Labels) with estimated character widths; here they are measured in the browser.
 */
(function (w) {
	'use strict';

	var NS = 'http://www.w3.org/2000/svg';
	var LH = 1.12;        // name line spacing (em)
	var GAP = 0.34;       // gap between number and name (em of the name)
	var MAX_LINES = 3;
	var OUTLIER = 0.55;   // an exceptionally tight booth does not shrink the rest below 55% of the median

	function upper(s) {
		s = String(s == null ? '' : s).trim();
		try { return s.toLocaleUpperCase('en-US'); } catch (e) { return s.toUpperCase(); }
	}

	/** Words for wrapping; single letters are joined with the next word so they never end a line. */
	function words(name) {
		var out = [];
		String(name).trim().split(/\s+/).forEach(function (w) {
			var last = out.length - 1;
			if (last >= 0 && (out[last].length === 1 || / \S$/.test(out[last]))) {
				out[last] += ' ' + w;
			} else {
				out.push(w);
			}
		});
		return out;
	}

	/** Rectangles where a label can go (in shape coordinates, before rotation). */
	function boxes(b) {
		var W = b.w, H = b.h, out = [];
		if (b.shape === 'circle' || b.shape === 'ellipse') {
			[16, 26, 36, 46, 56].forEach(function (deg) {
				var t = deg * Math.PI / 180;
				out.push({ w: W * Math.cos(t) * 0.94, h: H * Math.sin(t) * 0.94, dy: 0 });
			});
		} else if (b.shape === 'hexagon') {
			[0.3, 0.5, 0.7, 0.88].forEach(function (k) {
				out.push({ w: W * (1 - k / 2) * 0.93, h: H * k * 0.93, dy: 0 });
			});
		} else if (b.shape === 'diamond') {
			[0.3, 0.45, 0.6].forEach(function (k) {
				out.push({ w: W * (1 - k) * 0.92, h: H * k * 0.92, dy: 0 });
			});
		} else if (b.shape === 'octagon') {
			[[1, 0.414], [0.707, 0.707], [0.414, 1]].forEach(function (q) {
				out.push({ w: W * q[0] * 0.92, h: H * q[1] * 0.92, dy: 0 });
			});
		} else if (b.shape === 'triangle') {
			[0.4, 0.5, 0.6, 0.7].forEach(function (t) {
				out.push({ w: W * t * 0.9, h: H * (1 - t) * 0.84, dy: H * t / 2 - H * 0.03 });
			});
		} else {
			var pad = Math.min(W, H) * 0.08;
			out.push({ w: Math.max(1, W - 2 * pad), h: Math.max(1, H - 2 * pad), dy: 0 });
		}
		return out;
	}

	/** Label rotation: setting keys → angle in degrees (negative = up, read from the bottom). */
	var ROT = { h: 0, v: -90, d: -45, d2: 45 };
	/**
	 * Preference order in automatic mode: along the booth rotation first (always readable), then horizontal, vertical, diagonal. For an unrotated booth “along” is simply horizontal.
	 */
	var PREF = ['along', 'h', 'v', 'd', 'd2'];
	/*
	 * When to rotate a label in automatic mode: the booth drags the common size down (horizontal is below 90% of the plan median), or rotating gives at least 40% larger letters. A rotation is chosen only when it gives over 12% more than a more natural angle.
	 */
	var ROT_GAIN = 0.88;
	var ROT_DRAG = 0.9;
	var ROT_BIG = 1.4;

	function shapeRot(b) { return b.shape === 'circle' ? 0 : (+b.r || 0); }

	/** “Along the booth” angle normalized to the readable range [-90°, 90°). */
	function alongAngle(b) {
		var a = ((shapeRot(b) % 180) + 180) % 180;
		return a >= 90 ? a - 180 : a;
	}

	function angleFor(key, b) { return key === 'along' ? alongAngle(b) : (ROT[key] || 0); }

	/** Angles to check for a booth: the booth setting, otherwise the plan setting. */
	function candidates(b, planRot) {
		var key = b.lrot || planRot || 'auto';
		if (key !== 'auto') { return [angleFor(key, b)]; }
		var out = [];
		PREF.forEach(function (k) {
			var a = Math.round(angleFor(k, b) * 100) / 100;
			if (out.indexOf(a) === -1) { out.push(a); }
		});
		return out;
	}

	function trigOf(deg) {
		var r = deg * Math.PI / 180;
		return { r: r, c: Math.abs(Math.cos(r)), s: Math.abs(Math.sin(r)) };
	}

	/** Does an a × h block (rotated by angle t) fit in box bx. */
	function fitsBox(a, h, bx, t) {
		return a * t.c + h * t.s <= bx.w + 1e-6 && a * t.s + h * t.c <= bx.h + 1e-6;
	}

	/** Best split of words into n lines (narrowest widest line). m(text) = width at 1 px. */
	function split(words, n, m) {
		var k = words.length, best = null, i, j, ww;
		if (n > k) { return null; }
		function lw(a, b) { return m(words.slice(a, b).join(' ')); }
		if (n === 1) {
			best = { w: lw(0, k), cut: [] };
		} else if (n === 2) {
			for (i = 1; i < k; i++) {
				ww = Math.max(lw(0, i), lw(i, k));
				if (!best || ww < best.w) { best = { w: ww, cut: [i] }; }
			}
		} else {
			for (i = 1; i < k - 1; i++) {
				for (j = i + 1; j < k; j++) {
					ww = Math.max(lw(0, i), lw(i, j), lw(j, k));
					if (!best || ww < best.w) { best = { w: ww, cut: [i, j] }; }
				}
			}
		}
		var cuts = [0].concat(best.cut, [k]);
		best.lines = [];
		for (i = 0; i < cuts.length - 1; i++) { best.lines.push(words.slice(cuts[i], cuts[i + 1]).join(' ')); }
		best.n = best.lines.length;
		return best;
	}

	/** Largest value in [0, hi] for which test() is true (monotonic test). */
	function maxSize(test, hi) {
		if (!(hi > 0)) { return 0; }
		if (test(hi)) { return hi; }
		var lo = 0;
		for (var k = 0; k < 26; k++) {
			var mid = (lo + hi) / 2;
			if (test(mid)) { lo = mid; } else { hi = mid; }
		}
		return lo;
	}

	/**
	 * Analysis of one booth: name wrapping variants and, for each label angle, the largest number (fnMax) and the largest name for a given number (fbFor). Returns null when measuring failed (plan not visible yet).
	 */
	var NUMMARK = '\u0001';

	/** Lines typed by hand in “Name on the plan” (Enter = new line). */
	function manualLines(b) {
		var t = String(b.lname == null ? '' : b.lname);
		if (!t.trim()) { return null; }
		var out = t.split(/\r?\n/).map(function (x) { return upper(x).replace(/\s+/g, ' ').trim(); }).filter(Boolean);
		return out.length ? out.slice(0, 6) : null;
	}

	function analyze(b, mode, mNum, mName, numPos) {
		var num = mode === 'none' ? '' : String(b.num == null ? '' : b.num).trim();
		var manual = mode === 'both' ? manualLines(b) : null;
		var name = mode === 'both' ? (manual ? manual.join(' ') : upper(b.name)) : '';
		if (!num && !name) { return { empty: true }; }

		// Number before the name: it starts the first line of the name (same size).
		var inlineNum = '';
		if (numPos === 'inline' && num && name) { inlineNum = num; num = ''; }
		var mLine = mName;
		if (inlineNum) {
			var nW = mNum(inlineNum);
			if (!isFinite(nW)) { return null; }
			mLine = function (str) {
				if (str.charAt(0) !== NUMMARK) { return mName(str); }
				var rest = str.slice(1 + inlineNum.length);
				return nW + mName(rest);
			};
		}

		// Booth scale for label proportions. An elongated booth is not “small”: the label can run along it.
		var bx = boxes(b), base = Math.min(Math.sqrt(b.w * b.h), 2 * Math.min(b.w, b.h));
		var numW = num ? mNum(num) : 0;
		if (!isFinite(numW)) { return null; }

		var opts = [];
		if (name && manual) {
			// Split from “Name on the plan”, exactly as typed.
			var ml = manual.slice();
			if (inlineNum) { ml[0] = NUMMARK + inlineNum + ' ' + ml[0]; }
			var mw = 0;
			for (var q = 0; q < ml.length; q++) { mw = Math.max(mw, mLine(ml[q])); }
			if (!isFinite(mw)) { return null; }
			opts.push({ lines: ml, n: ml.length, w: mw });
		} else if (name) {
			var ws = words(name);
			if (inlineNum) { ws[0] = NUMMARK + inlineNum + ' ' + ws[0]; }
			for (var n = 1; n <= MAX_LINES; n++) {
				var sp = split(ws, n, mLine);
				if (!sp) { break; }
				if (!isFinite(sp.w)) { return null; }
				opts.push(sp);
			}
		}

		var orients = {};

		/** Fit at label angle phi (degrees). */
		function orient(phi) {
			if (orients[phi]) { return orients[phi]; }
			var t = trigOf(shapeRot(b) - phi);

			function fitOpt(fn, f, o) {
				var a = Math.max(numW * fn, o ? o.w * f : 0);
				var h = (num ? fn : 0) + (o ? (num ? f * GAP : 0) + o.n * f * LH : 0);
				for (var i = 0; i < bx.length; i++) { if (fitsBox(a, h, bx[i], t)) { return i; } }
				return -1;
			}
			function anyOpt(fn, f) {
				for (var i = 0; i < opts.length; i++) { if (fitOpt(fn, f, opts[i]) >= 0) { return true; } }
				return false;
			}

			// Largest number at which the name still fits (at least 0.42 of the number size).
			function numFits(s) { return name ? anyOpt(s, s * 0.42) : fitOpt(s, 0, null) >= 0; }
			// fnMax: proportional to the booth (sets the common number size).
			var fnMax = num ? maxSize(numFits, base * (name ? 0.26 : 0.4)) : 0;
			// fnFit(limit): without proportion; a tight booth gets the common size if it physically fits.
			var fitMemo = {};
			function fnFit(limit) {
				if (!num) { return 0; }
				if (limit <= fnMax) { return limit; }
				if (!fitMemo.hasOwnProperty(limit)) { fitMemo[limit] = maxSize(numFits, limit); }
				return fitMemo[limit];
			}

			/*
			 * Largest name at number fn. Upper limit: 80% of the common number size (FN), so a tight booth does not shrink names on the whole plan.
			 */
			var memo = {};
			function fbFor(fn, FN) {
				if (!name) { return 0; }
				var key = fn + '|' + FN;
				if (!memo.hasOwnProperty(key)) {
					memo[key] = maxSize(function (f) { return anyOpt(fn, f); }, num ? Math.max(fn, FN || 0) * 0.8 : base * 0.24);
				}
				return memo[key];
			}

			orients[phi] = { phi: phi, t: t, fitOpt: fitOpt, fnMax: fnMax, fnFit: fnFit, fbFor: fbFor };
			return orients[phi];
		}

		return { num: num, inlineNum: inlineNum, name: name, numW: numW, opts: opts, bx: bx, rot: shapeRot(b) * Math.PI / 180, orient: orient };
	}

	/** Smallest value among booths that are not exceptionally tight (below 55% of the median). */
	function guardedMin(list) {
		if (!list.length) { return 0; }
		list.sort(function (a, c) { return a - c; });
		var floor = list[Math.floor(list.length / 2)] * OUTLIER;
		for (var i = 0; i < list.length; i++) { if (list[i] >= floor) { return list[i]; } }
		return list[list.length - 1];
	}

	/**
	 * Shift the label block to the left or right edge of the label box. Block of width a and height h; returns x and text-anchor.
	 */
	function alignX(lx, a, h, box, t, align) {
		if (align !== 'left' && align !== 'right') { return { x: lx, anchor: 'middle' }; }
		var wide = Infinity;
		if (t.c > 1e-6) { wide = Math.min(wide, (box.w - h * t.s) / t.c); }
		if (t.s > 1e-6) { wide = Math.min(wide, (box.h - h * t.c) / t.s); }
		var shift = Math.max(0, (wide - a) / 2);
		return align === 'left'
			? { x: lx - a / 2 - shift, anchor: 'start' }
			: { x: lx + a / 2 + shift, anchor: 'end' };
	}

	/**
	 * Line placement: number fn, name f, angle from o.phi. Lines are computed in block coordinates (as for a horizontal label) and the whole block is rotated around its center (rot, rcx, rcy).
	 */
	function place(b, an, o, fn, f, align) {
		if (!an || an.empty) { return []; }
		var opt = null, bi = -1, i;
		if (an.name) {
			for (i = 0; i < an.opts.length; i++) {
				bi = o.fitOpt(fn, f, an.opts[i]);
				if (bi >= 0) { opt = an.opts[i]; break; }
			}
			if (!opt) { opt = an.opts[an.opts.length - 1]; bi = 0; }
		} else {
			bi = o.fitOpt(fn, 0, null);
		}
		if (bi < 0) { bi = 0; }

		var box = an.bx[bi];
		var lx = b.x + b.w / 2 - Math.sin(an.rot) * box.dy;
		var ly = b.y + b.h / 2 + Math.cos(an.rot) * box.dy;
		var hNum = an.num ? fn : 0;
		var gap = an.num && opt ? f * GAP : 0;
		var hName = opt ? opt.n * f * LH : 0;
		var top = ly - (hNum + gap + hName) / 2;
		var a = Math.max(an.num ? an.numW * fn : 0, opt ? opt.w * f : 0);
		var ax = alignX(lx, a, hNum + gap + hName, box, o.t, align);
		var rot = Math.round(o.phi * 100) / 100;
		var lines = [];

		function line(cls, text, y, fs) {
			var l = { cls: cls, text: text, x: ax.x, y: y, fs: fs, anchor: ax.anchor, rot: rot, rcx: lx, rcy: ly };
			if (text.charAt(0) === NUMMARK) {
				l.num = an.inlineNum;
				l.text = text.slice(1 + an.inlineNum.length + 1);
			}
			lines.push(l);
		}
		if (an.num) { line('num', an.num, top + hNum / 2, fn); }
		if (opt) {
			opt.lines.forEach(function (txt, k) { line('name', txt, top + hNum + gap + (k + 0.5) * f * LH, f); });
		}
		return lines;
	}

	/**
	 * Label layout of all booths. booths: [{id, shape, x, y, w, h, r, num, name, lrot}], mode: 'both' | 'num' | 'none'. align: 'left' | 'center' | 'right'. planRot: 'auto' | 'h' | 'v' | 'd' | 'd2' | 'along'. Automatic mode picks for each booth an angle at which number and name reach the common size, preferring the most natural one. Returns { FN, F, lines: { id: [...] } } or null when text cannot be measured.
	 */
	function layoutAll(booths, mode, mNum, mName, cache, align, planRot, numPos) {
		var ans = {}, cands = {}, best = {}, fns = [], fbs = [], i, b, an, sig;

		for (i = 0; i < booths.length; i++) {
			b = booths[i];
			sig = [b.shape, b.w, b.h, b.r, b.num, b.name, b.lname || '', mode, numPos || ''].join('|');
			if (cache && cache[b.id] && cache[b.id].sig === sig) {
				an = cache[b.id].an;
			} else {
				an = analyze(b, mode, mNum, mName, numPos);
				if (an === null) { return null; }
				if (cache) { cache[b.id] = { sig: sig, an: an }; }
			}
			ans[b.id] = an;
			if (an.empty) { continue; }
			cands[b.id] = candidates(b, planRot);
			var mx = 0;
			cands[b.id].forEach(function (phi) { mx = Math.max(mx, an.orient(phi).fnMax); });
			best[b.id] = { fnMax: mx };
			if (an.num && mx > 0) { fns.push(mx); }
		}

		// 1. One number size.
		var FN = guardedMin(fns);

		// 2. Name size of each booth at that number size: natural angle, or rotation when needed.
		function usable(an, o, fn) { return !an.num || o.fnFit(FN) >= fn * 0.999; }
		for (i = 0; i < booths.length; i++) {
			b = booths[i];
			an = ans[b.id];
			if (an.empty) { continue; }
			var avail = 0;
			cands[b.id].forEach(function (phi) { avail = Math.max(avail, an.orient(phi).fnFit(FN)); });
			var fn = an.num ? Math.min(FN, avail) : 0;
			var vals = [], top1 = 0;
			cands[b.id].forEach(function (phi) {
				var o = an.orient(phi);
				var v = usable(an, o, fn) ? o.fbFor(fn, FN) : 0;
				vals.push(v);
				top1 = Math.max(top1, v);
			});
			// Most natural angle that gives almost as much as the best one.
			var nat = top1;
			for (var q = 0; q < vals.length; q++) { if (vals[q] >= top1 * ROT_GAIN) { nat = vals[q]; break; } }
			best[b.id].fn = fn;
			best[b.id].first = vals[0];
			best[b.id].nat = nat;
		}

		// Median size at the natural angle, to find booths that drag the size down.
		var firsts = [];
		for (i = 0; i < booths.length; i++) {
			an = ans[booths[i].id];
			if (!an.empty && an.name && best[booths[i].id].first > 0) { firsts.push(best[booths[i].id].first); }
		}
		firsts.sort(function (x, y) { return x - y; });
		var M = firsts.length ? firsts[Math.floor(firsts.length / 2)] : 0;
		for (i = 0; i < booths.length; i++) {
			b = booths[i];
			an = ans[b.id];
			if (an.empty) { continue; }
			var bs0 = best[b.id];
			var rotate = bs0.first < M * ROT_DRAG || bs0.nat >= bs0.first * ROT_BIG;
			bs0.fb = rotate ? Math.max(bs0.nat, bs0.first) : bs0.first;
			if (an.name && bs0.fb > 0) { fbs.push(bs0.fb); }
		}

		// 3. One name size.
		var F = guardedMin(fbs);

		// 4. For each booth the most natural angle that reaches the common sizes.
		var lines = {};
		for (i = 0; i < booths.length; i++) {
			b = booths[i];
			an = ans[b.id];
			if (an.empty) { lines[b.id] = []; continue; }
			var bs = best[b.id];
			var need = an.name ? Math.min(F, bs.fb) : 0;
			var chosen = null;
			if (numPos === 'inline' && !an.name && an.num && F > 0) {
				// Number before name: a lone number (free booth) uses the name size.
				var fa = 0;
				cands[b.id].forEach(function (phi) {
					var ox = an.orient(phi), v = ox.fnFit(F);
					if (v > fa) { fa = v; if (!chosen || v >= F * 0.999) { chosen = ox; } }
				});
				lines[b.id] = place(b, an, chosen || an.orient(cands[b.id][0]), Math.min(F, fa), 0, align || 'center');
				continue;
			}
			for (var k = 0; k < cands[b.id].length && !chosen; k++) {
				var o2 = an.orient(cands[b.id][k]);
				if (usable(an, o2, bs.fn) && (!an.name || o2.fbFor(bs.fn, FN) >= need * 0.999)) { chosen = o2; }
			}
			if (!chosen) { chosen = an.orient(cands[b.id][0]); }
			lines[b.id] = place(b, an, chosen, bs.fn, need, align || 'center');
		}
		return { FN: FN, F: F, lines: lines };
	}

	/** Function measuring text width (at 1 px) in the given SVG and CSS class. */
	function measurer(svg, cls) {
		var t = document.createElementNS(NS, 'text');
		t.setAttribute('class', cls);
		t.setAttribute('font-size', '100');
		t.setAttribute('x', '0');
		t.setAttribute('y', '0');
		t.setAttribute('visibility', 'hidden');
		t.setAttribute('aria-hidden', 'true');
		t.style.pointerEvents = 'none';
		svg.appendChild(t);
		var memo = {};
		var fn = function (s) {
			if (memo.hasOwnProperty(s)) { return memo[s]; }
			t.textContent = s;
			var v = t.getComputedTextLength() / 100;
			if (!v && s) { return NaN; }
			memo[s] = v;
			return v;
		};
		fn.reset = function () { memo = {}; };
		return fn;
	}

	/** Inserts labels into the booth group (previous labels are removed). */
	function render(g, lines, cls, fill) {
		var old = g.querySelectorAll('.' + cls.split(' ')[0]);
		for (var i = 0; i < old.length; i++) { old[i].parentNode.removeChild(old[i]); }
		lines.forEach(function (l) {
			var t = document.createElementNS(NS, 'text');
			t.setAttribute('class', cls + ' ' + cls.split(' ')[0] + '--' + l.cls);
			t.setAttribute('x', Math.round(l.x * 100) / 100);
			t.setAttribute('y', Math.round(l.y * 100) / 100);
			t.setAttribute('font-size', Math.round(l.fs * 100) / 100);
			t.setAttribute('fill', fill);
			t.setAttribute('text-anchor', l.anchor || 'middle');
			if (l.rot) { t.setAttribute('transform', 'rotate(' + l.rot + ' ' + (Math.round(l.rcx * 100) / 100) + ' ' + (Math.round(l.rcy * 100) / 100) + ')'); }
			t.setAttribute('dominant-baseline', 'central');
			t.setAttribute('aria-hidden', 'true');
			if (l.num) {
				var ts = document.createElementNS(NS, 'tspan');
				ts.setAttribute('class', cls.split(' ')[0] + '--num');
				ts.textContent = l.num;
				t.appendChild(ts);
				t.appendChild(document.createTextNode(l.text ? ' ' + l.text : ''));
			} else {
				t.textContent = l.text;
			}
			g.appendChild(t);
		});
	}

	w.BoothPlanLabels = { layoutAll: layoutAll, measurer: measurer, render: render, upper: upper, angleFor: angleFor };
})(window);
