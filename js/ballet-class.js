/* global AFRAME, THREE */
/*
 * Ballet Class VR: a guided beginner class you follow step by step.
 *
 * In front of you, a model dancer faces the same way you do, so her left is your
 * left: copy her. To the right, a teacher faces you and mirrors you. A board on
 * the left shows each instruction and its counts; a voice can read them aloud.
 *
 * A phone in a headset only knows where your head points, so it cannot see your
 * arms or feet. Where an instruction has a head direction (look along your hand,
 * look up), a glowing ring shows where to look, and the step gets a tick once you
 * have held your gaze there.
 *
 * Needs js/ballet-vr.js loaded first (it provides window.BalletKit).
 */
(function () {
  'use strict';

  if (typeof AFRAME === 'undefined' || !window.BalletKit) { return; }
  var K = window.BalletKit;
  var P = K.P, STAND = K.STAND, ARMS = K.ARMS, LEGS = K.LEGS, BEAT = K.BEAT;

  // Swaps left and right: what a mirror (or a teacher facing you) shows.
  function mirror(pose) {
    var out = {};
    Object.keys(pose).forEach(function (k) {
      var v = pose[k];
      if (!Array.isArray(v)) { out[k] = v; return; }
      var flipped = [v[0], -v[1], -v[2]];
      if (/^l[A-Z]/.test(k)) { out['r' + k.slice(1)] = flipped; }
      else if (/^r[A-Z]/.test(k)) { out['l' + k.slice(1)] = flipped; }
      else { out[k] = flipped; }
    });
    return out;
  }

  // Feet positions (right foot in front for 3rd, 4th, 5th), arms low.
  var FEET = {
    first: { lHip: [0, 0.55, 0.04], rHip: [0, -0.55, -0.04] },
    second: { lHip: [0, 0.55, 0.34], rHip: [0, -0.55, -0.34] },
    third: { lHip: [0.04, 0.55, 0], rHip: [-0.07, -0.55, 0.05] },
    fourth: { lHip: [0.1, 0.55, 0], rHip: [-0.32, -0.55, 0.06] },
    fifth: { lHip: [0.05, 0.55, -0.05], rHip: [-0.1, -0.55, 0.12] }
  };

  var CLASS_MOVES = {
    plie: { beats: 8, keys: K.keys([[0, {}], [0.5, P(LEGS.plie)], [1, {}]]) },
    releve: { beats: 8, keys: K.keys([[0, {}], [0.5, P(LEGS.releve)], [1, {}]]) },
    portDeBras: K.MOVES.portDeBras,
    retire: { beats: 12, keys: K.keys([
      [0, P(FEET.fifth, ARMS.second)],
      [0.25, P(mirror(LEGS.retire), ARMS.second)],
      [0.75, P(mirror(LEGS.retire), ARMS.second)],
      [1, P(FEET.fifth, ARMS.second)]
    ]) },
    bow: K.MOVES.bowF
  };

  // yaw > 0 is to your left, pitch > 0 is up (radians).
  var STEPS = [
    { title: 'Welcome to class', counts: 6, pose: {},
      text: 'Clear the space around you and stand tall, feet together. Hold the back of a chair if you need balance. First, look at the glowing ring.',
      look: { yaw: 0, pitch: 0.28, label: 'Look at the ring' } },
    { title: 'First position · feet', counts: 8, pose: FEET.first,
      text: 'Heels together, toes turned out to the sides. Turn out from the top of your legs, not from your knees.' },
    { title: 'Second position · feet', counts: 8, pose: FEET.second,
      text: 'Slide your right foot out to the side, about one and a half of your foot lengths. Heels in line, weight on both feet.' },
    { title: 'Third position · feet', counts: 8, pose: FEET.third,
      text: 'Bring your right heel in to the middle of your left foot, right foot in front.' },
    { title: 'Fourth position · feet', counts: 8, pose: FEET.fourth,
      text: 'Slide your right foot forward, about one foot length in front of the left. Keep both feet turned out.' },
    { title: 'Fifth position · feet', counts: 8, pose: FEET.fifth,
      text: 'Close your right foot in front, right heel to your left big toe. Pull up through your legs and spine.' },
    { title: 'Bras bas · arms', counts: 8, pose: P(FEET.first, ARMS.bas),
      text: 'Now the arms. Bras bas: arms low and rounded in front of your thighs, fingertips almost touching, elbows soft.' },
    { title: 'First position · arms', counts: 8, pose: P(FEET.first, ARMS.first),
      text: 'Lift your rounded arms in front of you to the height of your stomach, as if you were hugging a large ball.' },
    { title: 'Second position · arms', counts: 8, pose: P(FEET.first, ARMS.second, { head: [0, -0.6, 0] }),
      text: 'Open your arms to the sides, a little in front of your shoulders. Elbows lifted, palms forward. Look along your right hand.',
      look: { yaw: -0.75, pitch: 0.05, label: 'Look along your right hand' } },
    { title: 'Fifth position · arms', counts: 8, pose: P(FEET.first, ARMS.fifth, { head: [-0.35, 0, 0] }),
      text: 'Raise your rounded arms above and slightly in front of your head. Lift your eyes and look up through the arch.',
      look: { yaw: 0, pitch: 0.6, label: 'Look up through your arms' } },
    { title: 'Demi-plié', counts: 16, move: 'plie',
      text: 'In first position, bend your knees over your toes, heels on the floor. Down for four counts, up for four. Twice.' },
    { title: 'Relevé', counts: 16, move: 'releve',
      text: 'Rise onto the balls of your feet for four counts, then lower slowly for four. Keep your ankles straight. Twice.' },
    { title: 'Port de bras', counts: 12, move: 'portDeBras',
      text: 'Carry your arms through: bras bas, first, up to fifth, open to second, and down. Let your head follow your hands.' },
    { title: 'Retiré', counts: 12, move: 'retire',
      text: 'From fifth, draw your right foot up the side of your left leg to the knee, toe pointed, knee turned out. Hold, then lower.' },
    { title: 'Arabesque', counts: 8, pose: P(LEGS.arabesque, ARMS.arabesque),
      text: 'Stand on your right leg. Stretch your left leg straight behind you, toe pointed. Left arm forward, right arm to the side.',
      look: { yaw: 0.15, pitch: 0.2, label: 'Look past your front hand' } },
    { title: 'Révérence', counts: 6, move: 'bow',
      text: 'Finish with a révérence: step back on your left foot, bend both knees and bow your head. Thank you for class!' }
  ];

  var GOLD = '#e0b860', CREAM = '#f3e3c0', MUTED = '#b7a58a', OK = '#6fdc8c';

  function wrapLines(ctx, text, maxW) {
    var words = text.split(' '), lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else { line = test; }
    });
    if (line) { lines.push(line); }
    return lines;
  }

  function drawBoard(ctx, W, H, s) {
    ctx.beginPath(); ctx.roundRect(5, 5, W - 10, H - 10, 40);
    ctx.fillStyle = 'rgba(20,10,14,0.92)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(184,145,58,0.8)'; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD; ctx.font = '700 34px ' + K.UI_FONT;
    ctx.fillText(s.kicker, 60, 84);
    ctx.fillStyle = CREAM; ctx.font = 'italic 700 74px ' + K.FONT;
    ctx.fillText(s.title, 60, 170);
    ctx.fillStyle = '#e8dcc6'; ctx.font = '500 40px ' + K.UI_FONT;
    var y = 240;
    wrapLines(ctx, s.text, W - 120).forEach(function (l) { ctx.fillText(l, 60, y); y += 54; });

    // Counts as dots, filled as they pass.
    if (s.counts) {
      var n = s.counts, gap = Math.min(66, (W - 120) / n), r = Math.min(22, gap * 0.36);
      for (var i = 0; i < n; i++) {
        ctx.beginPath(); ctx.arc(60 + r + i * gap, H - 160, r, 0, Math.PI * 2);
        ctx.fillStyle = i < s.count ? GOLD : 'rgba(255,255,255,0.12)'; ctx.fill();
      }
    }
    ctx.font = '700 40px ' + K.UI_FONT;
    ctx.fillStyle = s.statusColor || MUTED;
    ctx.fillText(s.status, 60, H - 80);
    if (s.look) {
      ctx.textAlign = 'right';
      ctx.fillStyle = s.lookDone ? OK : MUTED;
      ctx.fillText((s.lookDone ? '✓ ' : '◎ ') + s.look, W - 60, H - 80);
    }
  }

  AFRAME.registerComponent('ballet-class', {
    init: function () {
      var self = this;
      var scene = this.el.object3D;
      this.step = 0;
      this.phase = 'ready';     // ready → intro → hold → (next) … → finished
      this.auto = true;
      this.voice = !!window.speechSynthesis;
      this.paused = false;
      this.sound = new K.Music();
      this.lastCount = -1;

      scene.add(K.buildTheatre());
      scene.add(new THREE.AmbientLight(0xffffff, 0.45));
      scene.add(new THREE.HemisphereLight(0xffe7c4, 0x1a1020, 0.7));
      var key = new THREE.SpotLight(0xfff0d8, 3.0, 0, 0.8, 0.6, 0);
      key.position.set(0, 11, -6); key.target.position.set(0, 0, -1);
      scene.add(key, key.target);
      var back = new THREE.SpotLight(0x8aa8ff, 1.4, 0, 0.8, 0.7, 0);
      back.position.set(0, 10, 9); back.target.position.set(0, 0, -1);
      scene.add(back, back.target);

      // The model faces away from you (same side as you); the teacher faces you (mirror).
      this.model = K.makeDancer({ female: true, skin: 0xe8c4a8, costume: 0x2a2440, legs: 0xf1d4cc,
        hair: 0x2b1a12, tutu: 0x6a5c8a, shoes: 0xf3c9c0 });
      this.model.root.position.set(0, 0, -1.9);
      this.model.root.rotation.y = Math.PI;
      this.teacher = K.makeDancer({ female: true, skin: 0x9a6648, costume: 0x101018, legs: 0x8a5a40,
        hair: 0x120c08, tutu: 0x2a2a38, shoes: 0x8a5a40 });
      this.teacher.root.position.set(2.0, 0, -2.4);
      this.teacher.root.rotation.y = Math.atan2(-2.0, 2.4);
      scene.add(this.model.root, this.teacher.root);
      this.target = P(STAND);

      this.addLabel('Copy me · same side as you', 0, 2.15, -1.9, 0);
      this.addLabel('Teacher · mirror view', 2.0, 2.15, -2.4, Math.atan2(-2.0, 2.4));

      // Instruction board, on your left.
      this.board = K.canvasPlane(1.9, 1.33, 1280, drawBoard);
      this.board.mesh.material.depthTest = true;
      this.board.mesh.position.set(-1.55, 1.7, -1.6);
      this.board.mesh.rotation.y = Math.atan2(1.55, 1.6);
      scene.add(this.board.mesh);

      // Gaze target ring for head directions.
      this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.014, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }));
      this.ring.renderOrder = 11;
      this.ring.visible = false;
      scene.add(this.ring);
      this.lookProgress = 0;
      this.lookDone = false;

      this.buildDashboard();
      this.drawBoard();

      // Start (with voice and sound) when the person taps "Put in headset".
      document.addEventListener('vr-user-start', function () {
        self.unlockSound();
        if (self.phase === 'ready' || self.phase === 'finished') { self.startStep(0); }
      });

      var loading = document.getElementById('loading');
      if (loading) { loading.remove(); }
    },

    addLabel: function (text, x, y, z, rotY) {
      var label = K.canvasPlane(0.9, 0.12, 720, function (ctx, W, H) {
        K.pill(ctx, W, H, 'rgba(20,10,14,0.8)', 'rgba(184,145,58,0.6)', 3);
        ctx.fillStyle = CREAM; ctx.font = '600 44px ' + K.UI_FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, W / 2, H / 2 + 2);
      });
      label.redraw();
      label.mesh.material.depthTest = true;
      label.mesh.position.set(x, y, z);
      label.mesh.rotation.y = rotY;
      this.el.object3D.add(label.mesh);
    },

    unlockSound: function () {
      var ctx = this.sound.ensure();
      if (ctx && ctx.state === 'suspended') { ctx.resume(); }
      if (window.speechSynthesis) { window.speechSynthesis.cancel(); }
    },

    blip: function (midi, vol, dur) {
      var ctx = this.sound.ctx;
      if (!ctx || ctx.state !== 'running') { return; }
      this.sound.note(midi, ctx.currentTime + 0.01, dur || 0.12, vol || 0.05, 'sine');
    },

    speak: function (text) {
      var self = this;
      this.speechDone = true;
      if (!this.voice || !window.speechSynthesis) { return; }
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 0.95;
      var token = this.stepToken;
      u.onend = function () { if (token === self.stepToken) { self.speechDone = true; } };
      this.speechDone = false;
      window.speechSynthesis.speak(u);
    },

    startStep: function (i) {
      this.step = Math.max(0, Math.min(STEPS.length - 1, i));
      var s = STEPS[this.step];
      this.stepToken = {};
      this.phase = 'intro';
      this.phaseT = 0;
      this.count = 0;
      this.lastCount = -1;
      this.lookProgress = 0;
      this.lookDone = false;
      this.paused = false;
      // Reading time if there is no voice, or the most to wait for it.
      this.introMin = 2.5;
      this.introMax = 2 + s.text.split(' ').length / 2.3;
      this.speak(s.title.split(' · ')[0] + '. ' + s.text);
      if (s.look) {
        var y = s.look.yaw, p = s.look.pitch;
        this.lookDir = new THREE.Vector3(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
      } else {
        this.lookDir = null;
      }
      this.ring.visible = !!s.look;
      this.ring.material.color.set(0xffffff);
      this.drawBoard();
      this.drawDashboard();
    },

    finish: function () {
      this.phase = 'finished';
      this.ring.visible = false;
      this.speak('Class complete. Well done!');
      this.drawBoard();
      this.drawDashboard();
    },

    drawBoard: function () {
      var s = STEPS[this.step];
      if (this.phase === 'ready') {
        this.board.redraw({ kicker: 'BALLET CLASS · ' + STEPS.length + ' STEPS', title: 'Ready when you are',
          text: 'Tap "Put in headset" to begin with voice, or look at ▶ on your right. Copy the dancer in front of you: she faces the same way as you. Clear the space around you first.',
          status: 'Waiting to start' });
        return;
      }
      if (this.phase === 'finished') {
        this.board.redraw({ kicker: 'CLASS COMPLETE', title: 'Brava!',
          text: 'You went through the five feet positions, the arm positions, plié, relevé, port de bras, retiré, arabesque and révérence. Look at ⏮ to take the class again.',
          status: '✓ Done', statusColor: OK });
        return;
      }
      var status = this.paused ? '❚❚ Paused' : this.phase === 'intro' ? 'Listen and watch…'
        : this.phase === 'hold' ? 'Count ' + Math.min(s.counts, Math.floor(this.count) + 1) + ' of ' + s.counts
        : this.auto ? 'Next step coming…' : 'Look at ▶▶ when you are ready';
      this.board.redraw({
        kicker: 'STEP ' + (this.step + 1) + ' OF ' + STEPS.length, title: s.title, text: s.text,
        counts: s.counts, count: this.phase === 'intro' ? 0 : this.phase === 'hold' ? Math.floor(this.count) + 1 : s.counts,
        status: status, statusColor: this.phase === 'hold' ? GOLD : MUTED,
        look: s.look && s.look.label, lookDone: this.lookDone
      });
    },

    buildDashboard: function () {
      var self = this;
      var dash = document.createElement('a-entity');
      dash.setAttribute('position', '0.72 0.92 -0.72');
      dash.setAttribute('rotation', '-40 -45 0');
      this.el.appendChild(dash);
      var defs = [
        { label: function () { return '◀'; }, on: function () { return false; },
          action: function () { self.startStep(self.phase === 'ready' ? 0 : self.step - 1); } },
        { label: function () { return self.phase === 'ready' ? '▶' : self.paused ? '▶' : '❚❚'; },
          on: function () { return self.phase === 'ready' || self.paused; },
          action: function () {
            if (self.phase === 'ready') { self.unlockSound(); self.startStep(0); return; }
            self.paused = !self.paused;
            if (self.paused && window.speechSynthesis) { window.speechSynthesis.cancel(); self.speechDone = true; }
            self.drawBoard();
          } },
        { label: function () { return '▶▶'; }, on: function () { return self.phase === 'wait' && !self.auto; },
          action: function () {
            if (self.phase === 'ready') { self.startStep(0); }
            else if (self.step === STEPS.length - 1) { self.finish(); }
            else { self.startStep(self.step + 1); }
          } },
        { label: function () { return '⏮'; }, on: function () { return self.phase === 'finished'; },
          action: function () { self.startStep(0); } },
        { label: function () { return self.auto ? 'AUTO' : 'STEP'; }, on: function () { return self.auto; }, small: true,
          action: function () { self.auto = !self.auto; self.drawBoard(); } },
        { label: function () { return self.voice ? 'VOICE' : 'MUTE'; }, on: function () { return self.voice; }, small: true,
          action: function () {
            self.voice = !self.voice && !!window.speechSynthesis;
            if (!self.voice && window.speechSynthesis) { window.speechSynthesis.cancel(); self.speechDone = true; }
          } }
      ];
      this.buttons = defs.map(function (def, i) {
        var plane = K.canvasPlane(0.2, 0.13, 300, function (ctx, W, H, label, hover, on) {
          K.pill(ctx, W, H, on ? '#b8913a' : (hover ? '#3a1c24' : 'rgba(20,10,14,0.85)'),
            hover || on ? GOLD : 'rgba(255,255,255,0.25)', hover ? 9 : 4);
          ctx.fillStyle = on ? '#1a0e10' : CREAM;
          ctx.font = '700 ' + (label.length > 2 ? 40 : 56) + 'px ' + K.UI_FONT;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, W / 2, H / 2 + 2);
        });
        var el = document.createElement('a-entity');
        el.classList.add('clickable');
        var row = i < 4 ? 0 : 1, col = i < 4 ? i - 1.5 : (i - 4) - 0.5;
        el.setAttribute('position', { x: col * 0.23, y: -row * 0.16, z: 0 });
        dash.appendChild(el);
        el.setObject3D('mesh', plane.mesh);
        var b = { def: def, plane: plane, hover: false };
        el.addEventListener('mouseenter', function () { b.hover = true; self.drawDashboard(); });
        el.addEventListener('mouseleave', function () { b.hover = false; self.drawDashboard(); });
        el.addEventListener('click', function () { def.action(); self.drawDashboard(); });
        return b;
      });
      this.drawDashboard();
    },

    drawDashboard: function () {
      if (!this.buttons) { return; }
      this.buttons.forEach(function (b) { b.plane.redraw(b.def.label(), b.hover, b.def.on()); });
    },

    // The pose the dancers should be in now.
    desiredPose: function () {
      var s = STEPS[this.step];
      if (this.phase === 'ready' || this.phase === 'finished') { return P(STAND); }
      if (!s.move) { return P(STAND, s.pose); }
      var out = {};
      K.JOINTS.forEach(function (j) { out[j] = [0, 0, 0]; });
      var mv = CLASS_MOVES[s.move];
      var u = this.phase === 'hold' ? (this.count % mv.beats) / mv.beats : 0;
      K.sampleMove(mv, u, out);
      return out;
    },

    tick: function (t, dt) {
      if (!dt) { return; }
      dt = Math.min(dt, 100) / 1000;
      var s = STEPS[this.step];

      if (!this.paused) {
        if (this.phase === 'intro') {
          this.phaseT += dt;
          if (this.phaseT > this.introMax || (this.phaseT > this.introMin && this.speechDone)) {
            this.phase = 'hold'; this.count = 0; this.lastCount = -1;
          }
        } else if (this.phase === 'hold') {
          this.count += dt / BEAT;
          var c = Math.floor(this.count);
          if (c !== this.lastCount && c < s.counts) {
            this.lastCount = c;
            this.blip(c % 4 === 0 ? 84 : 79, 0.05, 0.08);
            this.drawBoard();
          }
          if (this.count >= s.counts) { this.phase = 'wait'; this.phaseT = 0; this.drawBoard(); this.drawDashboard(); }
        } else if (this.phase === 'wait' && this.auto) {
          this.phaseT += dt;
          if (this.phaseT > 1.2) {
            if (this.step === STEPS.length - 1) { this.finish(); } else { this.startStep(this.step + 1); }
          }
        }
      }

      // Head check: hold your gaze on the ring.
      if (this.lookDir && !this.lookDone && this.phase !== 'ready' && this.phase !== 'finished') {
        var cam = this.el.camera;
        var camPos = cam.getWorldPosition(new THREE.Vector3());
        var camDir = cam.getWorldDirection(new THREE.Vector3());
        this.ring.position.copy(camPos).addScaledVector(this.lookDir, 2.2);
        this.ring.lookAt(camPos);
        var on = camDir.angleTo(this.lookDir) < 0.17;
        this.lookProgress = Math.max(0, Math.min(1, this.lookProgress + (on ? dt / 1.2 : -dt / 2)));
        this.ring.scale.setScalar(1 + 0.25 * this.lookProgress + (on ? 0.05 * Math.sin(t / 120) : 0));
        this.ring.material.color.setRGB(1 - 0.6 * this.lookProgress, 1, 1 - 0.5 * this.lookProgress);
        if (this.lookProgress >= 1) {
          this.lookDone = true;
          this.ring.material.color.set(OK);
          this.blip(86, 0.07, 0.25);
          this.blip(91, 0.05, 0.35);
          this.drawBoard();
        }
      } else if (this.lookDone && this.ring.visible) {
        this.ring.scale.multiplyScalar(0.94);
        if (this.ring.scale.x < 0.05) { this.ring.visible = false; }
      }

      // Ease the dancers toward the pose; the teacher shows its mirror image.
      var want = this.desiredPose();
      var k = 1 - Math.exp(-dt / 0.22);
      var self = this;
      K.JOINTS.forEach(function (j) {
        var cur = self.target[j] = self.target[j] ? self.target[j].slice() : STAND[j].slice();
        for (var a = 0; a < 3; a++) { cur[a] += (want[j][a] - cur[a]) * k; }
      });
      var mirrored = mirror(this.target);
      K.JOINTS.forEach(function (j) {
        self.model.pose[j] = self.target[j];
        self.teacher.pose[j] = mirrored[j];
      });
      K.applyPose(this.model, 0);
      K.applyPose(this.teacher, 0);
    }
  });
})();
