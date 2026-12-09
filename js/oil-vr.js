/* global AFRAME, THREE */
/*
 * Oil Ride VR: ride through the crude oil price chart in a phone headset.
 *
 * Time runs forward (-z), price is height. You travel along the closing-price
 * line, so rallies lift you up and sell-offs drop you down. Around you:
 *   - left:  candlesticks (open/high/low/close) for each day
 *   - right: daily volume bars
 *   - gates at each month start with a price ruler on both posts
 *   - labels on the biggest daily moves
 * Look down for the dashboard: play/pause, restart, speed, range, overview.
 *
 * Data comes from data/oil.json (written by scripts/fetch_oil_data.py).
 * If that file is missing, clearly labelled random demo data is shown.
 */
(function () {
  'use strict';

  if (typeof AFRAME === 'undefined') {
    window.oilVrError('The 3D library did not load. This browser may be too old: update Chrome and try again.');
    return;
  }

  // Older Chrome versions (before 99) have no roundRect on canvas.
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }

  var C = {
    up: '#3ddc84', down: '#ff5c5c', accent: '#f5a623', text: '#e8eef7',
    muted: '#8a97ab', panel: '#0f1724', panelHover: '#18263e'
  };
  var FONT = 'Roboto, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

  var RANGES = [
    { label: '3M', days: 63 }, { label: '6M', days: 126 },
    { label: '1Y', days: 252 }, { label: '2Y', days: Infinity }
  ];
  var DEFAULT_RANGE = 2;
  var SPEEDS = [2, 5, 10, 20]; // trading days per second
  var DEFAULT_SPEED = 1;

  // Chart space, in metres.
  var DAY = 0.5;        // distance between trading days along -z
  var BASE = 1.2;       // height of the lowest price in the range
  var HEIGHT = 6;       // height between the lowest and highest price
  var EYE = 0.65;       // rider's eye above the price line
  var CANDLE_X = -1.15, VOLUME_X = 1.15, GATE_X = 2.5, VOLUME_H = 1.4;
  var TOP = BASE + HEIGHT + 0.7;

  // ---------------------------------------------------------------- data

  function loadData() {
    return fetch('data/oil.json', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) { throw new Error('HTTP ' + res.status); }
        return res.json();
      })
      .then(function (d) {
        if (!d.close || d.close.length < 20 || !d.open) { throw new Error('unexpected format'); }
        return d;
      })
      .catch(function (err) {
        console.warn('oil-vr: data/oil.json unavailable (' + err.message + '), using demo data');
        return demoData();
      });
  }

  // A random walk, so the scene can be tried before real data exists. Labelled as demo in the scene.
  function demoData() {
    var seed = 11;
    function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var d = { demo: true, symbol: 'DEMO', name: 'Demo oil price', currency: 'USD',
      dates: [], open: [], high: [], low: [], close: [], volume: [] };
    var day = new Date(); day.setDate(day.getDate() - 730);
    var end = new Date(), p = 75;
    while (day <= end) {
      if (day.getDay() > 0 && day.getDay() < 6) {
        var o = p;
        p = Math.max(20, p * (1 + (rand() - 0.5) * 0.05));
        d.dates.push(day.toISOString().slice(0, 10));
        d.open.push(o); d.close.push(p);
        d.high.push(Math.max(o, p) * (1 + rand() * 0.015));
        d.low.push(Math.min(o, p) * (1 - rand() * 0.015));
        d.volume.push(150000 + rand() * 250000);
      }
      day.setDate(day.getDate() + 1);
    }
    return d;
  }

  // The last `days` trading days (plus one, so the first day has a previous close).
  function slice(d, range) {
    var n = d.close.length;
    var k = range.days === Infinity ? n : Math.min(n, range.days + 1);
    var s = {};
    ['dates', 'open', 'high', 'low', 'close', 'volume'].forEach(function (key) {
      s[key] = d[key].slice(n - k);
    });
    s.n = k;
    return s;
  }

  function money(v) { return '$' + v.toFixed(2); }
  function pct(v) { return (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; }
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  // Round price steps (1, 2, 2.5, 5 × 10^k) giving about `count` levels.
  function niceStep(span, count) {
    var raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) { if (steps[i] * mag >= raw) { return steps[i] * mag; } }
    return 10 * mag;
  }

  // ------------------------------------------------------- canvas planes

  function canvasPlane(w, h, pxW, draw) {
    var pxH = Math.round(pxW * h / w);
    var canvas = document.createElement('canvas');
    canvas.width = pxW; canvas.height = pxH;
    var ctx = canvas.getContext('2d');
    var tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    function redraw() {
      ctx.clearRect(0, 0, pxW, pxH);
      draw.apply(null, [ctx, pxW, pxH].concat(Array.prototype.slice.call(arguments)));
      tex.needsUpdate = true;
    }
    return { mesh: mesh, redraw: redraw, texture: tex };
  }

  function card(ctx, W, H, fill, stroke, lineWidth, radius) {
    var inset = lineWidth / 2 + 2;
    ctx.beginPath();
    ctx.roundRect(inset, inset, W - inset * 2, H - inset * 2, radius);
    ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = lineWidth; ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  function drawText(ctx, W, H, lines, bg) {
    if (bg) { card(ctx, W, H, bg, 'rgba(255,255,255,0.15)', 4, 24); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var total = lines.reduce(function (a, l) { return a + l.size * 1.2; }, 0);
    var y = (H - total) / 2;
    lines.forEach(function (l) {
      y += l.size * 0.6;
      ctx.fillStyle = l.color || C.text;
      ctx.font = (l.weight || 700) + ' ' + l.size + 'px ' + FONT;
      ctx.fillText(l.text, W / 2, y);
      y += l.size * 0.6;
    });
  }

  // Dashboard meshes draw over the chart, so the price line can never hide them.
  function onTop(mesh) {
    mesh.material.depthTest = false;
    mesh.renderOrder = 10;
    return mesh;
  }

  function disposeTree(obj) {
    obj.traverse(function (o) {
      if (o.geometry) { o.geometry.dispose(); }
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
          if (m.map) { m.map.dispose(); }
          m.dispose();
        });
      }
    });
  }

  // ------------------------------------------------------------ the chart

  // Builds the 3D chart for one range. Returns the THREE group plus the ride path.
  function buildChart(s, meta) {
    var group = new THREE.Group();
    var n = s.n;
    var lo = Math.min.apply(null, s.low), hi = Math.max.apply(null, s.high);
    function Y(p) { return BASE + (p - lo) / (hi - lo) * HEIGHT; }
    function Z(i) { return -i * DAY; }
    var length = (n - 1) * DAY;
    var upCol = new THREE.Color(C.up), downCol = new THREE.Color(C.down);
    function dayColor(i) { return s.close[i] >= (i ? s.close[i - 1] : s.open[i]) ? upCol : downCol; }

    // Ride path: a smooth curve through every closing price.
    var pts = s.close.map(function (c, i) { return new THREE.Vector3(0, Y(c), Z(i)); });
    var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');

    // The price line itself: a glowing tube, green on up days and red on down days.
    var segs = (n - 1) * 4, radial = 6;
    var tube = new THREE.TubeGeometry(curve, segs, 0.035, radial, false);
    var colors = new Float32Array(tube.attributes.position.count * 3);
    for (var j = 0; j <= segs; j++) {
      var col = dayColor(Math.min(n - 1, Math.ceil(j / 4)));
      for (var r = 0; r <= radial; r++) { col.toArray(colors, (j * (radial + 1) + r) * 3); }
    }
    tube.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    group.add(new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ vertexColors: true })));

    // A translucent curtain from the floor up to the price line: the "area" of the chart.
    var samples = curve.getPoints(segs);
    var cPos = [], cCol = [], cIdx = [];
    var top = new THREE.Color(C.accent), bottom = new THREE.Color('#0b0f17');
    samples.forEach(function (p, k) {
      cPos.push(0, p.y - 0.06, p.z, 0, 0, p.z);
      cCol.push(top.r, top.g, top.b, bottom.r, bottom.g, bottom.b);
      if (k) { var a = (k - 1) * 2; cIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    var curtain = new THREE.BufferGeometry();
    curtain.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    curtain.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
    curtain.setIndex(cIdx);
    group.add(new THREE.Mesh(curtain, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false
    })));

    // Candlesticks on the left, volume on the right: one instanced mesh each.
    var box = new THREE.BoxGeometry(1, 1, 1);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    function place(mesh, i, x, y, z, sx, sy, sz) {
      mesh.setMatrixAt(i, m4.compose(pos.set(x, y, z), q, scl.set(sx, sy, sz)));
    }
    var bodies = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: 0.5 }), n);
    var wicks = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), n);
    var vols = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({
      roughness: 0.8, transparent: true, opacity: 0.7 }), n);
    var maxVol = Math.max.apply(null, s.volume) || 1;
    for (var i = 0; i < n; i++) {
      var o = s.open[i], c = s.close[i], up = c >= o;
      var yo = Y(o), yc = Y(c);
      place(bodies, i, CANDLE_X, (yo + yc) / 2, Z(i), 0.34, Math.max(0.03, Math.abs(yc - yo)), DAY * 0.7);
      place(wicks, i, CANDLE_X, (Y(s.high[i]) + Y(s.low[i])) / 2, Z(i), 0.04,
        Math.max(0.03, Y(s.high[i]) - Y(s.low[i])), 0.04);
      var vh = Math.max(0.02, s.volume[i] / maxVol * VOLUME_H);
      place(vols, i, VOLUME_X, vh / 2, Z(i), 0.3, vh, DAY * 0.7);
      var colr = up ? upCol : downCol;
      bodies.setColorAt(i, colr); wicks.setColorAt(i, colr); vols.setColorAt(i, dayColor(i));
    }
    [bodies, wicks, vols].forEach(function (m) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.frustumCulled = false;
      group.add(m);
    });

    // Price levels: faint rails along both walls, and a ruler texture on every gate post.
    var step = niceStep(hi - lo, 6);
    var levels = [];
    for (var lv = Math.ceil(lo / step) * step; lv <= hi; lv += step) { levels.push(lv); }
    var rail = [];
    levels.forEach(function (lvl) {
      [-GATE_X, GATE_X].forEach(function (x) { rail.push(x, Y(lvl), 2, x, Y(lvl), -length - 2); });
    });
    var railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(rail, 3));
    group.add(new THREE.LineSegments(railGeo, new THREE.LineBasicMaterial({
      color: 0x3a4f70, transparent: true, opacity: 0.6 })));

    var rulerH = TOP;
    var ruler = canvasPlane(0.7, rulerH, 180, function (ctx, W, H) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      levels.forEach(function (lvl) {
        var y = H - Y(lvl) / rulerH * H;
        ctx.fillStyle = 'rgba(15,23,36,0.85)'; ctx.fillRect(4, y - 22, W - 8, 44);
        ctx.fillStyle = C.text; ctx.font = '700 32px ' + FONT;
        ctx.fillText('$' + (step < 1 ? lvl.toFixed(1) : lvl.toFixed(0)), W / 2, y + 1);
      });
    });
    ruler.redraw();

    // Gates at each month start (and at the very start).
    var gateIdx = [0];
    for (var g = 1; g < n; g++) { if (s.dates[g].slice(5, 7) !== s.dates[g - 1].slice(5, 7)) { gateIdx.push(g); } }
    var frame = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({
      color: 0x2a3b55, roughness: 0.7 }), gateIdx.length * 3);
    gateIdx.forEach(function (gi, k) {
      var z = Z(gi) + DAY / 2;
      place(frame, k * 3, -GATE_X - 0.06, TOP / 2, z, 0.08, TOP, 0.08);
      place(frame, k * 3 + 1, GATE_X + 0.06, TOP / 2, z, 0.08, TOP, 0.08);
      place(frame, k * 3 + 2, 0, TOP, z, GATE_X * 2 + 0.2, 0.08, 0.08);
      [-GATE_X + 0.4, GATE_X - 0.4].forEach(function (x) {
        var m = new THREE.Mesh(ruler.mesh.geometry, ruler.mesh.material);
        m.position.set(x, rulerH / 2, z);
        group.add(m);
      });
      var parts = s.dates[gi].split('-');
      var label = canvasPlane(1.3, 0.36, 390, function (ctx, W, H) {
        drawText(ctx, W, H, [{ text: MONTHS[+parts[1] - 1] + ' ' + parts[0], size: 72, color: C.accent }],
          'rgba(15,23,36,0.9)');
      });
      label.redraw();
      label.mesh.position.set(0, TOP + 0.25, z);
      group.add(label.mesh);
    });
    frame.instanceMatrix.needsUpdate = true;
    frame.frustumCulled = false;
    group.add(frame);

    // Labels over the biggest daily moves.
    var moves = [];
    for (var mi = 1; mi < n; mi++) { moves.push({ i: mi, r: (s.close[mi] / s.close[mi - 1] - 1) * 100 }); }
    moves.sort(function (a, b) { return Math.abs(b.r) - Math.abs(a.r); });
    moves.slice(0, Math.min(10, Math.ceil(n / 25))).forEach(function (mv) {
      var up = mv.r >= 0;
      var tag = canvasPlane(1.1, 0.42, 440, function (ctx, W, H) {
        drawText(ctx, W, H, [
          { text: (up ? '▲ ' : '▼ ') + pct(mv.r), size: 70, color: up ? C.up : C.down },
          { text: s.dates[mv.i], size: 40, color: C.muted, weight: 500 }
        ], 'rgba(15,23,36,0.88)');
      });
      tag.redraw();
      tag.mesh.position.set(0, Y(s.close[mv.i]) + (up ? 1.1 : -0.9), Z(mv.i));
      group.add(tag.mesh);
    });

    // Finish banner after the last day.
    var finish = canvasPlane(3.2, 0.9, 1100, function (ctx, W, H) {
      drawText(ctx, W, H, [
        { text: 'LATEST · ' + money(s.close[n - 1]), size: 100, color: C.accent },
        { text: s.dates[n - 1] + ' · ' + meta.name, size: 50, color: C.muted, weight: 500 }
      ], 'rgba(15,23,36,0.9)');
    });
    finish.redraw();
    finish.mesh.position.set(0, Y(s.close[n - 1]) + 0.4, Z(n - 1) - 4);
    group.add(finish.mesh);

    // Start banner, behind the rider at the start.
    var start = canvasPlane(3.6, 1.0, 1100, function (ctx, W, H) {
      drawText(ctx, W, H, [
        { text: meta.demo ? 'DEMO DATA' : meta.name.toUpperCase(), size: 96, color: meta.demo ? C.down : C.accent },
        { text: meta.demo ? 'random prices, not real' : meta.symbol + ' · ' + (meta.note || ''), size: 46,
          color: C.muted, weight: 500 }
      ], 'rgba(15,23,36,0.9)');
    });
    start.redraw();
    start.mesh.position.set(0, Y(s.close[0]) + 0.3, 5);
    start.mesh.rotation.y = Math.PI;
    group.add(start.mesh);

    return { group: group, curve: curve, length: length, Y: Y, lo: lo, hi: hi };
  }

  // ----------------------------------------------------------- components

  AFRAME.registerComponent('floor-grid', {
    init: function () {
      var grid = new THREE.GridHelper(600, 300, 0x2a3b55, 0x141d2b);
      grid.position.z = -280;
      this.el.setObject3D('grid', grid);
    }
  });

  AFRAME.registerComponent('oil-ride', {
    init: function () {
      this.rangeIdx = DEFAULT_RANGE;
      this.speedIdx = DEFAULT_SPEED;
      this.playing = false;
      this.overview = false;
      this.t = 0;          // position along the ride, in trading days
      this.shownDay = -1;
      this.buttons = {};
      this.rig = document.getElementById('rig');
      this.marker = null;
      var self = this;
      var start = function () {
        loadData().then(function (d) { self.setup(d); }).catch(function (err) {
          console.error(err);
          window.oilVrError((err && (err.stack || err.message)) || String(err));
        });
      };
      if (this.el.hasLoaded) { start(); } else { this.el.addEventListener('loaded', start); }
    },

    setup: function (data) {
      this.raw = data;
      this.meta = { demo: !!data.demo, name: data.name || data.symbol, symbol: data.symbol, note: data.note };
      this.chartEl = document.createElement('a-entity');
      this.el.appendChild(this.chartEl);

      var marker = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      marker.visible = false;
      this.chartEl.setObject3D('marker', marker);
      this.marker = marker;

      this.buildDashboard();
      this.rebuild();
      var loading = document.getElementById('loading');
      if (loading) { loading.remove(); }
    },

    rebuild: function () {
      if (this.chart) {
        this.chartEl.removeObject3D('chart');
        disposeTree(this.chart.group);
      }
      this.s = slice(this.raw, RANGES[this.rangeIdx]);
      this.chart = buildChart(this.s, this.meta);
      this.chartEl.setObject3D('chart', this.chart.group);
      this.t = 0;
      this.shownDay = -1;
      this.playing = false;
      this.applyView();
      this.advance(0);
      this.drawButtons();
    },

    // The dashboard rides with you, below eye level: look down to use it.
    buildDashboard: function () {
      var self = this;
      var dash = document.createElement('a-entity');
      dash.setAttribute('position', '0 -0.62 -1.05');
      dash.setAttribute('rotation', '-38 0 0');
      this.rig.appendChild(dash);

      this.hud = canvasPlane(1.0, 0.3, 1000, function (ctx, W, H, st) {
        card(ctx, W, H, 'rgba(15,23,36,0.92)', 'rgba(255,255,255,0.15)', 4, 28);
        var chg = st.dayChange >= 0 ? C.up : C.down, tot = st.total >= 0 ? C.up : C.down;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillStyle = st.demo ? C.down : C.muted; ctx.font = '600 26px ' + FONT;
        ctx.fillText(st.title, 30, 46);
        ctx.fillStyle = C.text; ctx.font = '700 64px ' + FONT;
        ctx.fillText(money(st.close), 30, 122);
        ctx.fillStyle = chg; ctx.font = '700 36px ' + FONT;
        ctx.fillText((st.dayChange >= 0 ? '▲ ' : '▼ ') + pct(st.dayChange) + ' day', 30, 172);
        ctx.textAlign = 'right';
        ctx.fillStyle = C.text; ctx.font = '700 46px ' + FONT;
        ctx.fillText(st.date, W - 30, 82);
        ctx.fillStyle = tot; ctx.font = '700 36px ' + FONT;
        ctx.fillText(pct(st.total) + ' since ' + st.startDate, W - 30, 128);
        ctx.fillStyle = C.muted; ctx.font = '500 28px ' + FONT;
        ctx.fillText(st.status, W - 30, 172);
        // progress bar
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(30, H - 70, W - 60, 12);
        ctx.fillStyle = C.accent; ctx.fillRect(30, H - 70, (W - 60) * st.progress, 12);
        ctx.fillStyle = C.muted; ctx.font = '500 26px ' + FONT; ctx.textAlign = 'center';
        ctx.fillText('Look at a button for a second, or tap, to choose', W / 2, H - 22);
      });
      var hudEl = document.createElement('a-entity');
      hudEl.setAttribute('position', '0 0.1 0');
      dash.appendChild(hudEl);
      hudEl.setObject3D('mesh', onTop(this.hud.mesh));

      var defs = [
        { id: 'restart', action: function () { self.t = 0; self.playing = true; self.applyView(); } },
        { id: 'play', action: function () {
          if (self.t >= self.s.n - 1) { self.t = 0; }
          self.playing = !self.playing;
        } },
        { id: 'speed', action: function () { self.speedIdx = (self.speedIdx + 1) % SPEEDS.length; } },
        { id: 'range', action: function () { self.rangeIdx = (self.rangeIdx + 1) % RANGES.length; self.rebuild(); } },
        { id: 'view', action: function () { self.overview = !self.overview; self.applyView(); } }
      ];
      defs.forEach(function (def, i) {
        var plane = canvasPlane(0.18, 0.11, 270, function (ctx, W, H, label, hover, on) {
          card(ctx, W, H, on ? C.accent : (hover ? C.panelHover : C.panel),
            hover || on ? C.accent : 'rgba(255,255,255,0.25)', hover ? 10 : 4, 24);
          ctx.fillStyle = on ? '#0b0f17' : C.text;
          ctx.font = '700 ' + (label.length > 4 ? 44 : 56) + 'px ' + FONT;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, W / 2, H / 2 + 2);
        });
        var el = document.createElement('a-entity');
        el.classList.add('clickable');
        el.setAttribute('position', { x: (i - (defs.length - 1) / 2) * 0.205, y: -0.13, z: 0 });
        dash.appendChild(el);
        el.setObject3D('mesh', onTop(plane.mesh));
        var b = { plane: plane, hover: false, def: def };
        el.addEventListener('mouseenter', function () { b.hover = true; self.drawButtons(); });
        el.addEventListener('mouseleave', function () { b.hover = false; self.drawButtons(); });
        el.addEventListener('click', function () { def.action(); self.drawButtons(); self.shownDay = -1; });
        self.buttons[def.id] = b;
      });
    },

    drawButtons: function () {
      var b = this.buttons;
      if (!b.play) { return; }
      b.restart.plane.redraw('⏮', b.restart.hover, false);
      b.play.plane.redraw(this.playing ? '❚❚' : '▶', b.play.hover, this.playing);
      b.speed.plane.redraw(SPEEDS[this.speedIdx] + 'd/s', b.speed.hover, false);
      b.range.plane.redraw(RANGES[this.rangeIdx].label, b.range.hover, false);
      b.view.plane.redraw(this.overview ? 'RIDE' : 'VIEW', b.view.hover, this.overview);
    },

    // Ride: you sit on the price line, facing forward in time.
    // Overview: you stand beside the whole chart and watch the white marker ride.
    applyView: function () {
      var o = this.rig.object3D;
      if (this.overview) {
        var len = this.chart.length;
        // Close enough that the chart fills your view; turn your head to scan through time.
        o.position.set(Math.max(12, len * 0.22), BASE + HEIGHT / 2 + 1, -len / 2);
        o.rotation.set(0, Math.PI / 2, 0);
        this.el.setAttribute('fog', 'density', 0.004);
      } else {
        o.rotation.set(0, 0, 0);
        this.el.setAttribute('fog', 'density', 0.03);
      }
      this.marker.visible = this.overview;
    },

    advance: function (dtSec) {
      var s = this.s, n = s.n;
      if (this.playing) {
        this.t = Math.min(n - 1, this.t + dtSec * SPEEDS[this.speedIdx]);
        if (this.t >= n - 1) { this.playing = false; this.drawButtons(); }
      }
      var p = this.chart.curve.getPoint(this.t / (n - 1));
      this.marker.position.copy(p);
      if (!this.overview) { this.rig.object3D.position.set(p.x, p.y + EYE, p.z); }

      var day = Math.round(this.t);
      if (day !== this.shownDay) {
        this.shownDay = day;
        var prev = day ? s.close[day - 1] : s.open[day];
        this.hud.redraw({
          title: this.meta.demo ? 'DEMO DATA · random prices, not real' : this.meta.name + ' · ' + this.meta.symbol,
          demo: this.meta.demo,
          close: s.close[day],
          dayChange: (s.close[day] / prev - 1) * 100,
          total: (s.close[day] / s.close[0] - 1) * 100,
          date: s.dates[day],
          startDate: s.dates[0],
          status: 'day ' + (day + 1) + ' of ' + n + (this.playing ? '' : ' · paused'),
          progress: n > 1 ? day / (n - 1) : 1
        });
      }
    },

    tick: function (t, dt) {
      if (!this.chart || !dt) { return; }
      this.advance(Math.min(dt, 100) / 1000);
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
