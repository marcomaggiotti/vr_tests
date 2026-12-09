/* global AFRAME, THREE */
/*
 * Oil Markets VR: an A-Frame scene for phone headsets (Cardboard style).
 *
 * In front of you: one chart panel per ticker, in two rows on an arc.
 * Below them: time-range buttons (1M / 3M / 6M / 1Y).
 * Behind you: 3D bars comparing % change over the selected range.
 *
 * Data comes from data/oil.json (written by scripts/fetch_oil_data.py).
 * If that file is missing, clearly labelled random demo data is shown.
 */
(function () {
  'use strict';

  var RANGES = [
    { label: '1M', days: 21 },
    { label: '3M', days: 63 },
    { label: '6M', days: 126 },
    { label: '1Y', days: Infinity }
  ];
  var DEFAULT_RANGE = 1;

  var C = {
    up: '#3ddc84', down: '#ff5c5c', commodity: '#f5a623', stock: '#4fc3f7',
    text: '#e8eef7', muted: '#8a97ab', panel: '#0f1724', panelHover: '#18263e'
  };
  var FONT = 'Roboto, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

  // Layout, in metres. The camera sits at (0, 1.6, 0) looking down -z.
  var PANEL_W = 1.9, PANEL_H = 1.2, PANEL_R = 3.4, PANEL_STEP_DEG = 34;
  var ROW_Y = [2.35, 1.0];
  var FOCUS_R = 2.1, FOCUS_Y = 1.6, FOCUS_SCALE = 1.1;
  var TOWER_Z = 3.8, TOWER_BASE = 1.4, TOWER_MAX = 1.2, TOWER_SPACING = 0.8;

  // ---------------------------------------------------------------- data

  function loadData() {
    return fetch('data/oil.json', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) { throw new Error('HTTP ' + res.status); }
        return res.json();
      })
      .then(function (json) {
        if (!json.series || !json.series.length) { throw new Error('no series'); }
        return json;
      })
      .catch(function (err) {
        console.warn('oil-vr: data/oil.json unavailable (' + err.message + '), using demo data');
        return demoData();
      });
  }

  // Random walks, so the scene can be tried before real data exists. Labelled as demo everywhere.
  function demoData() {
    var seed = 7;
    function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var defs = [
      ['CL=F', 'WTI Crude', 'commodity', 70], ['BZ=F', 'Brent Crude', 'commodity', 74],
      ['XOM', 'ExxonMobil', 'stock', 110], ['CVX', 'Chevron', 'stock', 150],
      ['SHEL', 'Shell', 'stock', 68], ['BP', 'BP', 'stock', 33],
      ['TTE', 'TotalEnergies', 'stock', 62], ['COP', 'ConocoPhillips', 'stock', 100]
    ];
    var dates = [];
    var d = new Date(); d.setDate(d.getDate() - 365);
    var end = new Date();
    while (d <= end) {
      if (d.getDay() > 0 && d.getDay() < 6) { dates.push(d.toISOString().slice(0, 10)); }
      d.setDate(d.getDate() + 1);
    }
    var series = defs.map(function (def) {
      var p = def[3];
      var close = dates.map(function () {
        p *= 1 + (rand() - 0.5) * 0.035;
        return Math.round(p * 100) / 100;
      });
      return { symbol: def[0], name: def[1], kind: def[2], currency: 'USD', dates: dates, close: close };
    });
    return { demo: true, updated: null, source: 'demo', series: series };
  }

  function stats(s, range) {
    var n = s.close.length;
    var k = range.days === Infinity ? n : Math.min(n, range.days + 1);
    var close = s.close.slice(n - k), dates = s.dates.slice(n - k);
    var hi = -Infinity, lo = Infinity, sum = 0, sum2 = 0, m = 0;
    for (var i = 0; i < close.length; i++) {
      hi = Math.max(hi, close[i]); lo = Math.min(lo, close[i]);
      if (i > 0 && close[i - 1] > 0 && close[i] > 0) {
        var r = Math.log(close[i] / close[i - 1]);
        sum += r; sum2 += r * r; m++;
      }
    }
    var mean = m ? sum / m : 0;
    var vol = m > 1 ? Math.sqrt(Math.max(0, (sum2 - m * mean * mean) / (m - 1))) * Math.sqrt(252) * 100 : 0;
    var first = close[0], last = close[close.length - 1];
    return { close: close, dates: dates, first: first, last: last, hi: hi, lo: lo,
      pct: (last / first - 1) * 100, vol: vol };
  }

  function money(v, cur) { return (cur === 'USD' || !cur ? '$' : cur + ' ') + v.toFixed(2); }
  function pct(v) { return (v >= 0 ? '+' : '') + v.toFixed(1) + '%'; }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  // ------------------------------------------------------- canvas planes

  // A flat mesh whose texture is a 2D canvas we draw on: crisp text with no font downloads.
  function canvasPlane(w, h, pxW, draw) {
    var pxH = Math.round(pxW * h / w);
    var canvas = document.createElement('canvas');
    canvas.width = pxW; canvas.height = pxH;
    var ctx = canvas.getContext('2d');
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    var mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true })
    );
    function redraw() {
      ctx.clearRect(0, 0, pxW, pxH);
      var args = [ctx, pxW, pxH].concat(Array.prototype.slice.call(arguments));
      draw.apply(null, args);
      tex.needsUpdate = true;
    }
    return { mesh: mesh, redraw: redraw };
  }

  function card(ctx, W, H, fill, stroke, lineWidth, radius) {
    var inset = lineWidth / 2 + 2;
    ctx.beginPath();
    ctx.roundRect(inset, inset, W - inset * 2, H - inset * 2, radius);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawChart(ctx, vals, x, y, w, h, color) {
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi === lo) { hi += 1; lo -= 1; }
    var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    function X(i) { return x + (vals.length === 1 ? 0 : i * w / (vals.length - 1)); }
    function Y(v) { return y + h - (v - lo) / (hi - lo) * h; }

    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2;
    for (var g = 0; g <= 3; g++) {
      ctx.beginPath(); ctx.moveTo(x, y + g * h / 3); ctx.lineTo(x + w, y + g * h / 3); ctx.stroke();
    }
    // Dashed line at the starting price: above it is a gain over the range.
    ctx.setLineDash([14, 12]); ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.moveTo(x, Y(vals[0])); ctx.lineTo(x + w, Y(vals[0])); ctx.stroke();
    ctx.setLineDash([]);

    function path() {
      ctx.beginPath();
      for (var i = 0; i < vals.length; i++) {
        if (i) { ctx.lineTo(X(i), Y(vals[i])); } else { ctx.moveTo(X(i), Y(vals[i])); }
      }
    }
    var grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, rgba(color, 0.35)); grad.addColorStop(1, rgba(color, 0));
    path(); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
    ctx.fillStyle = grad; ctx.fill();
    path(); ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();

    ctx.beginPath(); ctx.arc(X(vals.length - 1), Y(vals[vals.length - 1]), 11, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
  }

  function drawPanel(ctx, W, H, s, st, range, state) {
    var accent = C[s.kind] || C.stock;
    var up = st.pct >= 0, chg = up ? C.up : C.down;
    var lit = state.hover || state.focus;
    card(ctx, W, H, lit ? C.panelHover : C.panel, lit ? accent : 'rgba(255,255,255,0.14)', lit ? 12 : 4, 36);

    ctx.fillStyle = accent; ctx.fillRect(40, 44, 12, 88);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = C.text; ctx.font = '700 58px ' + FONT; ctx.fillText(s.name, 72, 92);
    ctx.fillStyle = C.muted; ctx.font = '500 34px ' + FONT;
    ctx.fillText(s.symbol + (s.kind === 'commodity' ? ' · futures' : ' · stock'), 72, 134);

    ctx.textAlign = 'right';
    ctx.fillStyle = C.text; ctx.font = '700 70px ' + FONT; ctx.fillText(money(st.last, s.currency), W - 44, 94);
    ctx.fillStyle = chg; ctx.font = '700 44px ' + FONT;
    ctx.fillText((up ? '▲ ' : '▼ ') + pct(st.pct) + '  ' + range.label, W - 44, 144);

    var cx = 44, cy = 178, cw = W - 88, ch = H - 178 - 128;
    drawChart(ctx, st.close, cx, cy, cw, ch, chg);

    ctx.fillStyle = C.muted; ctx.font = '500 28px ' + FONT;
    ctx.textAlign = 'left'; ctx.fillText(st.dates[0], cx, cy + ch + 36);
    ctx.textAlign = 'right'; ctx.fillText(st.dates[st.dates.length - 1], cx + cw, cy + ch + 36);

    var items = [['High', money(st.hi, s.currency)], ['Low', money(st.lo, s.currency)],
      ['Volatility', st.vol.toFixed(0) + '%']];
    ctx.textAlign = 'left';
    items.forEach(function (item, i) {
      var x = cx + i * cw / 3;
      ctx.fillStyle = C.muted; ctx.font = '500 30px ' + FONT; ctx.fillText(item[0], x, H - 46);
      var lw = ctx.measureText(item[0] + ' ').width;
      ctx.fillStyle = C.text; ctx.font = '700 38px ' + FONT; ctx.fillText(item[1], x + lw, H - 46);
    });
  }

  function drawButton(ctx, W, H, label, selected, hover) {
    card(ctx, W, H, selected ? C.commodity : (hover ? C.panelHover : C.panel),
      hover || selected ? C.commodity : 'rgba(255,255,255,0.25)', hover ? 10 : 4, H / 2);
    ctx.fillStyle = selected ? '#0b0f17' : C.text;
    ctx.font = '700 ' + Math.round(H * 0.5) + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, W / 2, H / 2 + 2);
  }

  function drawText(ctx, W, H, lines, opts) {
    opts = opts || {};
    if (opts.bg) { card(ctx, W, H, opts.bg, opts.border || null, 4, opts.radius || 28); }
    ctx.textAlign = opts.align || 'center'; ctx.textBaseline = 'middle';
    var total = lines.reduce(function (a, l) { return a + l.size * 1.25; }, 0);
    var y = (H - total) / 2;
    var x = ctx.textAlign === 'center' ? W / 2 : 40;
    lines.forEach(function (l) {
      y += l.size * 0.625;
      ctx.fillStyle = l.color || C.text;
      ctx.font = (l.weight || 700) + ' ' + l.size + 'px ' + FONT;
      ctx.fillText(l.text, x, y);
      y += l.size * 0.625;
    });
  }

  // ----------------------------------------------------------- components

  AFRAME.registerComponent('floor-grid', {
    init: function () {
      var grid = new THREE.GridHelper(40, 40, 0x2a3b55, 0x16202f);
      this.el.setObject3D('grid', grid);
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.6, 64),
        new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0.6 })
      );
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
      this.el.setObject3D('ring', ring);
    }
  });

  AFRAME.registerComponent('oil-dashboard', {
    init: function () {
      this.range = RANGES[DEFAULT_RANGE];
      this.panels = [];
      this.bars = [];
      this.buttons = [];
      this.focused = null;
      var self = this;
      var start = function () { loadData().then(function (d) { self.build(d); }); };
      if (this.el.hasLoaded) { start(); } else { this.el.addEventListener('loaded', start); }
    },

    build: function (data) {
      this.dataset = data;
      this.root = document.createElement('a-entity');
      this.el.appendChild(this.root);
      this.buildHeader();
      this.buildPanels();
      this.buildButtons();
      this.buildTowers();
      this.buildHints();
      this.refresh();
      var loading = document.getElementById('loading');
      if (loading) { loading.remove(); }
    },

    // Adds an entity holding a ready-made THREE object. Position in metres, rotations in degrees.
    add: function (obj, pos, rot, clickable) {
      var el = document.createElement('a-entity');
      if (clickable) { el.classList.add('clickable'); }
      el.setAttribute('position', { x: pos.x, y: pos.y, z: pos.z });
      el.setAttribute('rotation', { x: (rot && rot.x) || 0, y: (rot && rot.y) || 0, z: 0 });
      this.root.appendChild(el);
      el.setObject3D('mesh', obj);
      return el;
    },

    buildHeader: function () {
      var d = this.dataset;
      var header = canvasPlane(4.6, 0.62, 1536, function (ctx, W, H) {
        var sub = d.demo
          ? { text: 'DEMO DATA · random prices, not real', size: 46, color: C.down }
          : { text: 'Daily closes · updated ' + d.updated + ' · source: ' + d.source, size: 40, color: C.muted };
        drawText(ctx, W, H, [{ text: 'OIL MARKETS', size: 92, color: C.commodity }, sub]);
      });
      header.redraw();
      this.add(header.mesh, { x: 0, y: 3.45, z: -3.3 }, { x: 14 });
    },

    buildPanels: function () {
      var self = this;
      var series = this.dataset.series;
      var perRow = Math.ceil(series.length / 2);
      series.forEach(function (s, i) {
        var row = series.length > 4 ? Math.floor(i / perRow) : 1;
        var col = series.length > 4 ? i % perRow : i;
        var inRow = series.length > 4 ? (row === 0 ? perRow : series.length - perRow) : series.length;
        var a = THREE.MathUtils.degToRad((col - (inRow - 1) / 2) * PANEL_STEP_DEG);
        var home = new THREE.Vector3(PANEL_R * Math.sin(a), ROW_Y[row], -PANEL_R * Math.cos(a));
        var focus = new THREE.Vector3(FOCUS_R * Math.sin(a), FOCUS_Y, -FOCUS_R * Math.cos(a));
        var plane = canvasPlane(PANEL_W, PANEL_H, 1024, drawPanel);
        var el = self.add(plane.mesh, home, { y: -THREE.MathUtils.radToDeg(a) }, true);
        var p = { s: s, el: el, plane: plane, home: home, focus: focus, hover: false, st: null };
        el.addEventListener('mouseenter', function () { p.hover = true; self.drawPanel(p); });
        el.addEventListener('mouseleave', function () { p.hover = false; self.drawPanel(p); });
        el.addEventListener('click', function () { self.toggleFocus(p); });
        self.panels.push(p);
      });
    },

    drawPanel: function (p) {
      p.plane.redraw(p.s, p.st, this.range, { hover: p.hover, focus: this.focused === p });
    },

    toggleFocus: function (p) {
      var prev = this.focused;
      this.focused = prev === p ? null : p;
      if (prev) { this.drawPanel(prev); }
      this.drawPanel(p);
    },

    buildButtons: function () {
      var self = this;
      var label = canvasPlane(1.6, 0.16, 800, function (ctx, W, H) {
        drawText(ctx, W, H, [{ text: 'TIME RANGE · stare or tap to choose', size: 46, color: C.muted, weight: 600 }]);
      });
      label.redraw();
      this.add(label.mesh, { x: 0, y: 0.74, z: -1.55 }, { x: -38 });

      RANGES.forEach(function (range, i) {
        var plane = canvasPlane(0.36, 0.18, 360, drawButton);
        var x = (i - (RANGES.length - 1) / 2) * 0.42;
        var el = self.add(plane.mesh, { x: x, y: 0.56, z: -1.5 }, { x: -38 }, true);
        var b = { range: range, plane: plane, hover: false };
        b.draw = function () { plane.redraw(range.label, self.range === range, b.hover); };
        el.addEventListener('mouseenter', function () { b.hover = true; b.draw(); });
        el.addEventListener('mouseleave', function () { b.hover = false; b.draw(); });
        el.addEventListener('click', function () { self.setRange(range); });
        self.buttons.push(b);
      });
    },

    setRange: function (range) {
      if (this.range === range) { return; }
      this.range = range;
      this.refresh();
    },

    // Behind the viewer: one bar per ticker, height = % change over the selected range.
    buildTowers: function () {
      var self = this;
      var group = new THREE.Group();
      var series = this.dataset.series;
      var width = series.length * TOWER_SPACING;

      var base = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.4, 0.03, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x2a3b55, roughness: 0.8 })
      );
      base.position.y = TOWER_BASE;
      group.add(base);

      series.forEach(function (s, i) {
        var x = (i - (series.length - 1) / 2) * TOWER_SPACING;
        var mat = new THREE.MeshStandardMaterial({ color: C.up, roughness: 0.45, metalness: 0.1 });
        var bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1, 0.42), mat);
        bar.position.set(x, TOWER_BASE, 0);
        bar.scale.y = 0.001;
        group.add(bar);
        var label = canvasPlane(0.78, 0.4, 468, function (ctx, W, H, txt, value, color) {
          drawText(ctx, W, H, [{ text: txt, size: 78 }, { text: value, size: 72, color: color }]);
        });
        label.mesh.position.set(x, TOWER_BASE, 0.3);
        group.add(label.mesh);
        self.bars.push({ s: s, bar: bar, mat: mat, label: label, h: 0, target: 0 });
      });

      this.towerTitle = canvasPlane(4.6, 0.6, 1536, function (ctx, W, H, range) {
        drawText(ctx, W, H, [
          { text: 'PERFORMANCE · ' + range.label, size: 92, color: C.commodity },
          { text: '% change over the period · charts are behind you', size: 46, color: C.muted }
        ]);
      });
      this.towerTitle.mesh.position.set(0, 3.55, 0);
      group.add(this.towerTitle.mesh);

      // Facing the viewer when they turn around (+z), local +x is on their right.
      this.add(group, { x: 0, y: 0, z: TOWER_Z }, { y: 180 });
    },

    buildHints: function () {
      var self = this;
      [-1, 1].forEach(function (side) {
        var hint = canvasPlane(1.4, 0.5, 700, function (ctx, W, H) {
          drawText(ctx, W, H, [
            { text: side < 0 ? '↶ Keep turning' : 'Keep turning ↷', size: 52 },
            { text: 'Performance bars are behind you', size: 34, color: C.muted, weight: 500 }
          ], { bg: 'rgba(15,23,36,0.85)', border: 'rgba(255,255,255,0.15)' });
        });
        hint.redraw();
        var a = THREE.MathUtils.degToRad(side * 100);
        self.add(hint.mesh, { x: 3 * Math.sin(a), y: 1.6, z: -3 * Math.cos(a) },
          { y: -THREE.MathUtils.radToDeg(a) });
      });
    },

    refresh: function () {
      var self = this;
      this.panels.forEach(function (p) {
        p.st = stats(p.s, self.range);
        self.drawPanel(p);
      });
      this.buttons.forEach(function (b) { b.draw(); });

      var maxAbs = 0.5;
      var pcts = this.bars.map(function (b) { return stats(b.s, self.range).pct; });
      pcts.forEach(function (v) { maxAbs = Math.max(maxAbs, Math.abs(v)); });
      this.bars.forEach(function (b, i) {
        var v = pcts[i];
        var color = v >= 0 ? C.up : C.down;
        b.target = v / maxAbs * TOWER_MAX;
        b.mat.color.set(color);
        b.label.redraw(b.s.symbol, pct(v), color);
      });
      this.towerTitle.redraw(this.range);
    },

    tick: function (t, dt) {
      if (!this.panels.length || !dt) { return; }
      var k = 1 - Math.exp(-Math.min(dt, 100) / 140);
      var focused = this.focused;
      this.panels.forEach(function (p) {
        var o = p.el.object3D;
        var isF = focused === p;
        o.position.lerp(isF ? p.focus : p.home, k);
        var sc = THREE.MathUtils.lerp(o.scale.x, isF ? FOCUS_SCALE : 1, k);
        o.scale.set(sc, sc, sc);
      });
      this.bars.forEach(function (b) {
        b.h = THREE.MathUtils.lerp(b.h, b.target, k);
        var h = Math.max(Math.abs(b.h), 0.002);
        b.bar.scale.y = h;
        b.bar.position.y = TOWER_BASE + b.h / 2;
        b.label.mesh.position.y = b.h >= 0 ? TOWER_BASE + h + 0.25 : TOWER_BASE - h - 0.25;
      });
    }
  });

  // Side-by-side stereo for phone headsets, without WebXR: each half of the screen
  // shows one eye's view. Head tracking comes from the phone's motion sensors.
  AFRAME.registerComponent('cardboard-stereo', {
    schema: { enabled: { default: false }, eyeSep: { default: 0.064 } },
    init: function () {
      var self = this;
      var setup = function () {
        var r = self.el.renderer;
        if (!r || r.__stereoWrapped) { return; }
        r.__stereoWrapped = true;
        var orig = r.render.bind(r);
        var stereo = new THREE.StereoCamera();
        stereo.aspect = 0.5;
        var size = new THREE.Vector2();
        r.render = function (scene, camera) {
          if (!self.data.enabled || r.xr.isPresenting) { return orig(scene, camera); }
          stereo.eyeSep = self.data.eyeSep;
          if (scene.matrixWorldAutoUpdate) { scene.updateMatrixWorld(); }
          if (camera.parent === null && camera.matrixWorldAutoUpdate) { camera.updateMatrixWorld(); }
          stereo.update(camera);
          r.getSize(size);
          var hw = size.width / 2;
          r.setScissorTest(true);
          r.setScissor(0, 0, hw, size.height); r.setViewport(0, 0, hw, size.height);
          orig(scene, stereo.cameraL);
          r.setScissor(hw, 0, hw, size.height); r.setViewport(hw, 0, hw, size.height);
          orig(scene, stereo.cameraR);
          r.setScissorTest(false);
          r.setViewport(0, 0, size.width, size.height);
        };
      };
      if (this.el.renderer) { setup(); } else { this.el.addEventListener('renderstart', setup); }
    }
  });

  // ------------------------------------------------------------ page UI

  document.addEventListener('DOMContentLoaded', function () {
    var scene = document.querySelector('a-scene');
    var btnCardboard = document.getElementById('btn-cardboard');
    var btnXR = document.getElementById('btn-webxr');
    var wakeLock = null;

    function setStereo(on) {
      scene.setAttribute('cardboard-stereo', 'enabled', on);
      document.body.classList.toggle('stereo', on);
      // The canvas keeps its size; the camera aspect must still match the full screen.
      setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 300);
    }

    btnCardboard.addEventListener('click', function () {
      var el = document.documentElement;
      var fs = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : Promise.resolve();
      Promise.resolve(fs).catch(function () {}).then(function () {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(function () {});
        }
        if (navigator.wakeLock) {
          navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () {});
        }
        setStereo(true);
      });
    });

    // Leaving fullscreen (Android back gesture) leaves Cardboard mode.
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement) {
        setStereo(false);
        if (wakeLock) { wakeLock.release().catch(function () {}); wakeLock = null; }
      }
    });

    if (navigator.xr && navigator.xr.isSessionSupported) {
      navigator.xr.isSessionSupported('immersive-vr').then(function (ok) {
        btnXR.hidden = !ok;
      }).catch(function () {});
    }
    btnXR.addEventListener('click', function () { scene.enterVR(); });
  });
})();
