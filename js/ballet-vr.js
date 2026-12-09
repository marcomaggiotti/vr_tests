/* global AFRAME, THREE */
/*
 * Ballet Theatre VR: stand at the centre of an opera-house stage while a
 * company of eight stylized dancers performs a waltz around you.
 *
 * Everything is made in code: the theatre, the dancers (jointed figures posed
 * with keyframes) and the music (a waltz synthesized with the Web Audio API).
 * The dancers are original figures, not likenesses of real performers.
 *
 * Coordinates: you stand at the origin facing the audience (-z).
 */
(function () {
  'use strict';

  if (typeof AFRAME === 'undefined') { return; }

  var TEMPO = 84;               // beats per minute, 3 beats per bar
  var BEAT = 60 / TEMPO;
  var FONT = 'Georgia, "Times New Roman", serif';
  var UI_FONT = 'Roboto, "Segoe UI", Arial, sans-serif';

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return t * t * (3 - 2 * t); }
  function wrapAngle(a) { while (a > Math.PI) { a -= 2 * Math.PI; } while (a < -Math.PI) { a += 2 * Math.PI; } return a; }

  // ================================================================ poses
  //
  // A pose sets joint rotations (radians, [x, y, z]). Conventions, for a dancer facing +z:
  //   hips (order YXZ): y = turn-out, x < 0 lifts the leg forward, x > 0 lifts it back,
  //                     z > 0 opens the left leg sideways (z < 0 for the right leg)
  //   knees: x > 0 bends.  ankles: x = -1.35 flat foot, -0.2 fully pointed
  //   shoulders: z > 0 raises the left arm sideways (z < 0 the right), x < 0 raises forward
  //   spine: x > 0 leans forward.  `lift`: extra height off the floor (jumps).
  // Feet are kept on the floor automatically, so pointing the feet rises onto pointe.

  var JOINTS = ['spine', 'head', 'lSh', 'lEl', 'rSh', 'rEl', 'lHip', 'lKnee', 'lAnk', 'rHip', 'rKnee', 'rAnk'];

  var STAND = {
    spine: [0, 0, 0], head: [0, 0, 0],
    lSh: [-0.15, 0, 0.25], lEl: [-0.35, 0, -0.2], rSh: [-0.15, 0, -0.25], rEl: [-0.35, 0, 0.2],
    lHip: [0, 0.55, 0.04], lKnee: [0, 0, 0], lAnk: [-1.35, 0, 0],
    rHip: [0, -0.55, -0.04], rKnee: [0, 0, 0], rAnk: [-1.35, 0, 0],
    lift: 0
  };

  function P() {
    var out = {};
    for (var i = 0; i < arguments.length; i++) {
      var src = arguments[i];
      for (var k in src) { if (Object.prototype.hasOwnProperty.call(src, k)) { out[k] = src[k]; } }
    }
    return out;
  }

  var ARMS = {
    bas: { lSh: [-0.15, 0, 0.25], lEl: [-0.35, 0, -0.2], rSh: [-0.15, 0, -0.25], rEl: [-0.35, 0, 0.2] },
    first: { lSh: [-1.15, 0, 0.3], lEl: [-0.3, 0, -0.9], rSh: [-1.15, 0, -0.3], rEl: [-0.3, 0, 0.9] },
    second: { lSh: [-0.25, 0, 1.25], lEl: [-0.25, 0, -0.15], rSh: [-0.25, 0, -1.25], rEl: [-0.25, 0, 0.15] },
    fifth: { lSh: [-0.3, 0, 2.7], lEl: [-0.2, 0, -0.6], rSh: [-0.3, 0, -2.7], rEl: [-0.2, 0, 0.6] },
    arabesque: { lSh: [-1.95, 0, 0.15], lEl: [-0.1, 0, 0], rSh: [0.35, 0, -1.3], rEl: [-0.1, 0, 0] },
    leap: { lSh: [-1.7, 0, 0.3], lEl: [-0.1, 0, 0], rSh: [-0.2, 0, -1.45], rEl: [-0.1, 0, 0] },
    bowLow: { lSh: [-0.45, 0, 0.75], lEl: [-0.2, 0, 0], rSh: [-0.45, 0, -0.75], rEl: [-0.2, 0, 0] },
    bowMale: { lSh: [-0.2, 0, 1.0], lEl: [-0.1, 0, 0], rSh: [-0.9, 0, 0.1], rEl: [-1.9, 0, 0] }
  };

  var LEGS = {
    first: { lHip: [0, 0.55, 0.04], lKnee: [0, 0, 0], rHip: [0, -0.55, -0.04], rKnee: [0, 0, 0] },
    plie: { lHip: [-0.55, 0.6, 0.12], lKnee: [1.1, 0, 0], rHip: [-0.55, -0.6, -0.12], rKnee: [1.1, 0, 0] },
    releve: { lHip: [0, 0.5, 0.02], rHip: [0, -0.5, -0.02], lAnk: [-0.35, 0, 0], rAnk: [-0.35, 0, 0] },
    retire: { lHip: [-1.25, 0.95, 0], lKnee: [2.4, 0, 0], lAnk: [-0.2, 0, 0],
      rHip: [0, -0.4, 0], rKnee: [0, 0, 0], rAnk: [-0.3, 0, 0] },
    arabesque: { lHip: [1.35, 0.3, 0.05], lKnee: [0, 0, 0], lAnk: [-0.15, 0, 0],
      rHip: [0, -0.4, 0], rKnee: [0, 0, 0], rAnk: [-0.35, 0, 0], spine: [0.3, 0, 0], head: [-0.15, 0, 0] },
    leap: { rHip: [-1.45, -0.2, 0], rKnee: [0, 0, 0], rAnk: [-0.15, 0, 0],
      lHip: [1.25, 0.2, 0], lKnee: [0.1, 0, 0], lAnk: [-0.15, 0, 0], spine: [-0.1, 0, 0] },
    prep: { rHip: [-0.5, -0.3, 0], rKnee: [0.9, 0, 0], lHip: [0.35, 0.3, 0], lKnee: [0.5, 0, 0], spine: [0.15, 0, 0] },
    bowF: { rHip: [-0.3, -0.5, 0], rKnee: [0.8, 0, 0], lHip: [0.55, 0.3, 0], lKnee: [1.0, 0, 0], lAnk: [-0.3, 0, 0],
      spine: [0.45, 0, 0], head: [0.35, 0, 0] },
    bowM: { lHip: [0.25, 0.4, 0], rHip: [0, -0.4, 0], spine: [0.75, 0, 0], head: [0.3, 0, 0] }
  };

  // ================================================================ moves
  //
  // A move is keyframes over u in [0, 1], plus optional spin (turns) and jump height.

  function keys(list) { return list.map(function (k) { return { u: k[0], pose: P(STAND, k[1]) }; }); }

  var MOVES = {
    stand: { beats: 3, keys: keys([[0, {}], [1, {}]]) },
    balance: { beats: 3, keys: keys([
      [0, P(LEGS.plie, ARMS.second, { spine: [0, 0, 0.12], head: [0, 0, 0.15] })],
      [0.33, P(LEGS.releve, ARMS.second, { lSh: [-0.3, 0, 1.6], rSh: [-0.25, 0, -1.0], spine: [0, 0, -0.08] })],
      [0.66, P(LEGS.releve, ARMS.second, { lSh: [-0.25, 0, 1.0], rSh: [-0.3, 0, -1.6], spine: [0, 0, -0.12], head: [0, 0, -0.15] })],
      [1, P(LEGS.plie, ARMS.second, { spine: [0, 0, 0.12], head: [0, 0, 0.15] })]
    ]) },
    portDeBras: { beats: 12, keys: keys([
      [0, P(ARMS.bas)],
      [0.25, P(LEGS.plie, ARMS.first, { head: [0.2, 0, 0] })],
      [0.5, P(LEGS.releve, ARMS.fifth, { head: [-0.25, 0, 0], spine: [-0.1, 0, 0] })],
      [0.75, P(ARMS.second, { head: [0, 0.4, 0] })],
      [1, P(ARMS.bas)]
    ]) },
    pirouette: { beats: 6, spinFrom: 0.33, spinTo: 0.8, turns: 2, keys: keys([
      [0, P(ARMS.second)],
      [0.22, P(LEGS.prep, ARMS.first)],
      [0.33, P(LEGS.retire, ARMS.first)],
      [0.8, P(LEGS.retire, ARMS.first)],
      [0.9, P(LEGS.plie, ARMS.second)],
      [1, P(ARMS.bas)]
    ]) },
    arabesque: { beats: 6, keys: keys([
      [0, P(ARMS.bas)],
      [0.15, P(LEGS.plie, ARMS.first)],
      [0.35, P(LEGS.arabesque, ARMS.arabesque)],
      [0.8, P(LEGS.arabesque, ARMS.arabesque, { lHip: [1.5, 0.3, 0.05] })],
      [1, P(ARMS.bas)]
    ]) },
    jete: { beats: 3, jumpFrom: 0.2, jumpTo: 0.7, jump: 0.55, keys: keys([
      [0, P(LEGS.prep, ARMS.first)],
      [0.2, P(LEGS.prep, ARMS.first)],
      [0.45, P(LEGS.leap, ARMS.leap)],
      [0.7, P(LEGS.prep, ARMS.second)],
      [0.85, P(LEGS.plie, ARMS.second)],
      [1, P(LEGS.prep, ARMS.first)]
    ]) },
    chaines: { beats: 3, spinFrom: 0, spinTo: 1, turns: 2, keys: keys([
      [0, P(LEGS.releve, ARMS.first)],
      [1, P(LEGS.releve, ARMS.first)]
    ]) },
    bowF: { beats: 6, keys: keys([
      [0, P(ARMS.second)],
      [0.4, P(LEGS.bowF, ARMS.bowLow)],
      [0.7, P(LEGS.bowF, ARMS.bowLow)],
      [1, P(ARMS.bas)]
    ]) },
    bowM: { beats: 6, keys: keys([
      [0, P(ARMS.second)],
      [0.4, P(LEGS.bowM, ARMS.bowMale)],
      [0.7, P(LEGS.bowM, ARMS.bowMale)],
      [1, P(ARMS.bas)]
    ]) }
  };

  // Interpolates a move at u into `out` (joint arrays) and returns {spin, lift}.
  function sampleMove(move, u, out) {
    var ks = move.keys, a = ks[0], b = ks[ks.length - 1];
    for (var i = 0; i < ks.length - 1; i++) {
      if (u >= ks[i].u && u <= ks[i + 1].u) { a = ks[i]; b = ks[i + 1]; break; }
    }
    var t = b.u > a.u ? ease((u - a.u) / (b.u - a.u)) : 0;
    JOINTS.forEach(function (j) {
      var pa = a.pose[j], pb = b.pose[j], o = out[j];
      o[0] = pa[0] + (pb[0] - pa[0]) * t;
      o[1] = pa[1] + (pb[1] - pa[1]) * t;
      o[2] = pa[2] + (pb[2] - pa[2]) * t;
    });
    var spin = 0, lift = 0;
    if (move.turns) {
      spin = ease(clamp01((u - move.spinFrom) / (move.spinTo - move.spinFrom))) * move.turns * 2 * Math.PI;
    }
    if (move.jump) {
      var ju = (u - move.jumpFrom) / (move.jumpTo - move.jumpFrom);
      if (ju > 0 && ju < 1) { lift = Math.sin(Math.PI * ju) * move.jump; }
    }
    return { spin: spin, lift: lift };
  }

  // ================================================================ dancers

  var geoCache = {};
  function capsule(r, len) {
    var key = r + ':' + len;
    if (!geoCache[key]) { geoCache[key] = new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10); }
    return geoCache[key];
  }
  function limb(parent, r, len, mat) {
    var m = new THREE.Mesh(capsule(r, len), mat);
    m.position.y = -len / 2;
    parent.add(m);
    return m;
  }
  function group(parent, x, y, z) {
    var g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }

  // opts: female, skin, costume, legs, hair, tutu, scale
  function makeDancer(opts) {
    var std = function (color, extra) {
      return new THREE.MeshStandardMaterial(P({ color: color, roughness: 0.55 }, extra || {}));
    };
    var skin = std(opts.skin), costume = std(opts.costume, { roughness: 0.4 });
    var legsMat = std(opts.legs, { roughness: 0.45 }), hairMat = std(opts.hair, { roughness: 0.8 });
    var shoeMat = std(opts.shoes || opts.legs, { roughness: 0.3 });
    var f = opts.female;

    var root = new THREE.Group();
    root.scale.setScalar(opts.scale || 1);
    var hips = group(root, 0, 0.92, 0);
    var pelvis = new THREE.Mesh(new THREE.SphereGeometry(f ? 0.12 : 0.13, 14, 10), f ? costume : legsMat);
    pelvis.scale.set(1.25, 0.7, 0.85);
    hips.add(pelvis);

    var spine = group(hips, 0, 0.02, 0);
    var torso = new THREE.Mesh(capsule(f ? 0.11 : 0.13, 0.5), costume);
    torso.position.y = 0.26;
    torso.scale.set(f ? 1.15 : 1.3, 1, 0.75);
    spine.add(torso);
    var neck = new THREE.Mesh(capsule(0.04, 0.14), skin);
    neck.position.y = 0.56;
    spine.add(neck);
    var head = group(spine, 0, 0.62, 0);
    var face = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 14), skin);
    face.scale.set(0.9, 1.08, 0.95);
    face.position.y = 0.09;
    head.add(face);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hair.position.set(0, 0.1, -0.012);
    hair.rotation.x = -0.35;
    head.add(hair);
    if (f) {
      var bun = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), hairMat);
      bun.position.set(0, 0.17, -0.07);
      head.add(bun);
    }

    var sh = f ? 0.16 : 0.2;
    var J = { spine: spine, head: head };
    [['l', 1], ['r', -1]].forEach(function (side) {
      var s = side[0], d = side[1];
      var shoulder = group(spine, d * sh, 0.47, 0);
      limb(shoulder, f ? 0.035 : 0.045, 0.29, f ? skin : costume);
      var elbow = group(shoulder, 0, -0.29, 0);
      limb(elbow, f ? 0.03 : 0.037, 0.26, skin);
      var hand = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), skin);
      hand.position.y = -0.28;
      hand.scale.set(0.7, 1.3, 0.5);
      elbow.add(hand);

      var hip = group(hips, d * 0.085, -0.02, 0);
      hip.rotation.order = 'YXZ';
      limb(hip, f ? 0.06 : 0.07, 0.44, legsMat);
      var knee = group(hip, 0, -0.44, 0);
      limb(knee, f ? 0.045 : 0.05, 0.42, legsMat);
      var ankle = group(knee, 0, -0.42, 0);
      var foot = new THREE.Mesh(capsule(0.032, 0.17), shoeMat);
      foot.position.y = -0.085;
      ankle.add(foot);
      var toe = group(ankle, 0, -0.17, 0);
      var heel = group(knee, 0, -0.47, 0);

      J[s + 'Sh'] = shoulder; J[s + 'El'] = elbow;
      J[s + 'Hip'] = hip; J[s + 'Knee'] = knee; J[s + 'Ank'] = ankle;
      J[s + 'Toe'] = toe; J[s + 'Heel'] = heel;
    });

    if (opts.tutu) {
      var tutuMat = new THREE.MeshStandardMaterial({
        color: opts.tutu, roughness: 0.9, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
      [[0.46, 0.0], [0.4, 0.035]].forEach(function (l) {
        var t = new THREE.Mesh(new THREE.CylinderGeometry(0.13, l[0], 0.06, 28, 1, true), tutuMat);
        t.position.y = -0.03 + l[1];
        hips.add(t);
      });
      var top = new THREE.Mesh(new THREE.CircleGeometry(0.4, 28), tutuMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.035;
      hips.add(top);
    }

    var pose = {};
    JOINTS.forEach(function (j) { pose[j] = STAND[j].slice(); });
    return { root: root, hips: hips, J: J, pose: pose, base: 0.92 };
  }

  var tmpV = new THREE.Vector3();

  // Applies the dancer's current pose, then moves the hips so the lowest foot touches the floor.
  function applyPose(d, lift) {
    JOINTS.forEach(function (j) {
      var r = d.pose[j];
      d.J[j].rotation.x = r[0]; d.J[j].rotation.y = r[1]; d.J[j].rotation.z = r[2];
    });
    d.hips.position.y = d.base;
    d.root.updateMatrixWorld(true);
    var minY = Infinity;
    ['lToe', 'lHeel', 'rToe', 'rHeel'].forEach(function (k) {
      d.J[k].getWorldPosition(tmpV);
      minY = Math.min(minY, tmpV.y);
    });
    var scale = d.root.scale.y;
    d.hips.position.y = d.base + (d.root.position.y - minY) / scale + 0.012 + lift / scale;
  }

  // ================================================================ choreography
  //
  // 96 beats (32 bars of waltz, about 69 s), then it repeats. Each section returns,
  // for every dancer: move name, progress u, target position (angle & radius around you), facing.

  var CORPS = 6;
  var PRIMA_A = THREE.MathUtils.degToRad(-35), PRIMA_R = 2.1;
  var PREMIER_A = THREE.MathUtils.degToRad(35), PREMIER_R = 2.9;
  var CORPS_R = 3.6;
  function corpsAngle(i) { return i * 2 * Math.PI / CORPS + Math.PI / CORPS; }

  function loopMove(name, beat, offset) {
    var b = MOVES[name].beats;
    var x = beat - (offset || 0);
    if (x < 0) { return { move: 'stand', u: 0 }; }
    return { move: name, u: (x % b) / b };
  }

  var SECTIONS = [
    { name: 'Entrée', beats: 24, plan: function (role, i, b) {
      if (role === 'corps') {
        return P(loopMove('balance', b), { a: corpsAngle(i) + 0.8 * b / 24, r: CORPS_R, face: 'you' });
      }
      return P(loopMove('portDeBras', b, role === 'premier' ? 1 : 0), role === 'prima'
        ? { a: PRIMA_A, r: PRIMA_R, face: 'you' } : { a: PREMIER_A, r: PREMIER_R, face: 'you' });
    } },
    { name: 'Adagio', beats: 24, plan: function (role, i, b) {
      if (role === 'corps') {
        return P(loopMove('arabesque', b, i * 0.5), { a: corpsAngle(i) + 0.8, r: CORPS_R, face: 'you' });
      }
      if (role === 'prima') {
        var m = loopMove('arabesque', b / 2);
        return P(m, { a: PRIMA_A, r: PRIMA_R, face: 'you' });
      }
      return P(loopMove('pirouette', b), { a: PREMIER_A, r: PREMIER_R, face: 'you' });
    } },
    { name: 'Allegro', beats: 24, plan: function (role, i, b) {
      var p = b / 24;
      if (role === 'corps') {
        return P(loopMove('chaines', b), { a: corpsAngle(i) + 0.8 + (2 * Math.PI - 0.8) * p, r: CORPS_R, face: 'travel', dir: 1 });
      }
      if (role === 'prima') {
        return P(loopMove('jete', b), { a: PRIMA_A + 2 * Math.PI * p, r: PRIMA_R, face: 'travel', dir: 1 });
      }
      return P(loopMove('jete', b), { a: PREMIER_A - 2 * Math.PI * p, r: PREMIER_R, face: 'travel', dir: -1 });
    } },
    { name: 'Coda', beats: 12, plan: function (role, i, b) {
      var pos = role === 'corps' ? { a: corpsAngle(i), r: CORPS_R } :
        role === 'prima' ? { a: PRIMA_A, r: PRIMA_R } : { a: PREMIER_A, r: PREMIER_R };
      return P(loopMove('pirouette', b, role === 'corps' ? 0 : 0.5), pos, { face: 'you' });
    } },
    { name: 'Révérence', beats: 12, plan: function (role, i, b) {
      var pos = role === 'corps' ? { a: corpsAngle(i), r: CORPS_R } :
        role === 'prima' ? { a: PRIMA_A, r: PRIMA_R } : { a: PREMIER_A, r: PREMIER_R };
      var m = b < 6 ? { move: role === 'premier' ? 'bowM' : 'bowF', u: b / 6 } : { move: 'stand', u: 0 };
      return P(m, pos, { face: 'you' });
    } }
  ];
  var TOTAL_BEATS = SECTIONS.reduce(function (a, s) { return a + s.beats; }, 0);

  function sectionAt(beat) {
    var b = ((beat % TOTAL_BEATS) + TOTAL_BEATS) % TOTAL_BEATS;
    for (var i = 0; i < SECTIONS.length; i++) {
      if (b < SECTIONS[i].beats) { return { s: SECTIONS[i], index: i, b: b }; }
      b -= SECTIONS[i].beats;
    }
    return { s: SECTIONS[0], index: 0, b: 0 };
  }

  // ================================================================ music
  //
  // An original waltz in D major: bass on beat 1, chords on beats 2 and 3, a music-box melody,
  // and a synthetic hall reverb. 16 bars, played twice per loop of the dance.

  var CHORDS = { I: [62, 66, 69], IV: [67, 71, 74], V7: [61, 64, 67, 69], vi: [59, 62, 66], ii: [64, 67, 71] };
  var BASS = { I: 38, IV: 43, V7: 45, vi: 47, ii: 40 };
  var PROG = ['I', 'V7', 'I', 'V7', 'I', 'IV', 'V7', 'I', 'vi', 'ii', 'V7', 'I', 'IV', 'I', 'V7', 'I'];
  var SCALE = [0, 2, 4, 5, 7, 9, 11];
  var MELODY = [[4, 2, 4], [3, 1, 3], [2, 4, 7], [6, 4, 1], [2, 0, 2], [3, 5, 7], [6, 4, 3], [2, null, null],
    [5, 7, 9], [8, 5, 3], [4, 6, 8], [7, null, 4], [5, 3, 5], [4, 2, 0], [1, 4, 6], [7, null, null]];
  function degreeToMidi(d) { return 74 + 12 * Math.floor(d / 7) + SCALE[((d % 7) + 7) % 7]; }
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function Music() {
    this.ctx = null;
    this.on = false;
  }
  Music.prototype.ensure = function () {
    if (this.ctx) { return this.ctx; }
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { return null; }
    var ctx = this.ctx = new Ctx();
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    var dry = ctx.createGain(); dry.gain.value = 0.8;
    var wet = ctx.createGain(); wet.gain.value = 0.45;
    var verb = ctx.createConvolver();
    var len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var data = ir.getChannelData(c);
      for (var i = 0; i < len; i++) { data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    }
    verb.buffer = ir;
    this.master.connect(dry); dry.connect(ctx.destination);
    this.master.connect(verb); verb.connect(wet); wet.connect(ctx.destination);
    return ctx;
  };
  Music.prototype.note = function (midi, t, dur, vol, type, overtone) {
    var ctx = this.ctx;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    var o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq(midi);
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    if (overtone) {
      var g2 = ctx.createGain(); g2.gain.value = overtone; g2.connect(g);
      var o2 = ctx.createOscillator();
      o2.type = 'sine'; o2.frequency.value = freq(midi + 12);
      o2.connect(g2); o2.start(t); o2.stop(t + dur + 0.05);
    }
  };
  // Schedules one beat (counted from the start of the dance) at audio time t.
  Music.prototype.beat = function (beatIndex, t) {
    var bar = Math.floor(beatIndex / 3) % 16, inBar = ((beatIndex % 3) + 3) % 3;
    var chord = PROG[bar];
    if (inBar === 0) {
      this.note(BASS[chord], t, BEAT * 2.5, 0.22, 'triangle');
    } else {
      var self = this;
      CHORDS[chord].forEach(function (m) { self.note(m, t, BEAT * 0.7, 0.045, 'sine'); });
    }
    var mel = MELODY[bar][inBar];
    if (mel !== null) {
      var held = inBar === 2 || MELODY[bar][inBar + 1] !== null ? 1 : (MELODY[bar][2] === null ? 3 : 2);
      this.note(degreeToMidi(mel), t, BEAT * held * 1.1, 0.12, 'triangle', 0.25);
    }
  };

  // ================================================================ theatre

  function canvasTexture(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function seededRandom(seed) {
    return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  }

  function box(w, h, d, mat, x, y, z, parent) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function buildTheatre() {
    var T = new THREE.Group();
    var rand = seededRandom(5);
    var gold = new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.6, roughness: 0.35 });
    var velvet = new THREE.MeshStandardMaterial({ color: 0x7a0b18, roughness: 0.85 });
    var wallMat = new THREE.MeshStandardMaterial({ color: 0x3d0a11, roughness: 0.9, side: THREE.DoubleSide });
    var black = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1 });
    var FLOOR_Y = -1.3;   // house floor, below the stage

    // Stage floor: dark polished wood with boards.
    var boards = canvasTexture(512, 512, function (ctx, w, h) {
      ctx.fillStyle = '#3b2a1e'; ctx.fillRect(0, 0, w, h);
      for (var i = 0; i < 16; i++) {
        ctx.fillStyle = 'hsl(25,' + (30 + rand() * 12) + '%,' + (15 + rand() * 6) + '%)';
        ctx.fillRect(i * 32, 0, 31, h);
      }
    });
    boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
    boards.repeat.set(4, 1);
    var stage = new THREE.Mesh(new THREE.PlaneGeometry(18, 16),
      new THREE.MeshStandardMaterial({ map: boards, roughness: 0.45, metalness: 0.05 }));
    stage.rotation.x = -Math.PI / 2;
    stage.position.set(0, 0, 1.5);
    T.add(stage);
    box(18, 1.3, 0.2, black, 0, -0.65, -6.5, T);

    // House floor and orchestra pit.
    var house = new THREE.Mesh(new THREE.PlaneGeometry(60, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a0709, roughness: 1 }));
    house.rotation.x = -Math.PI / 2;
    house.position.set(0, FLOOR_Y, -26.6);
    T.add(house);

    // Footlights along the stage edge.
    var footMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    for (var f = -7; f <= 7; f += 0.7) { box(0.18, 0.05, 0.08, footMat, f, 0.03, -6.35, T); }

    // Seats and audience: curved, raked rows facing the stage.
    var centre = new THREE.Vector3(0, FLOOR_Y, -2);
    var seats = [], people = [];
    for (var row = 0; row < 14; row++) {
      var R = 8 + row * 1.0, y = FLOOR_Y + row * 0.32, span = 0.8;
      for (var a = -span; a <= span; a += 0.62 / R) {
        var x = centre.x + R * Math.sin(a), z = centre.z - R * Math.cos(a);
        seats.push([x, y, z, a]);
        if (rand() < 0.75) { people.push([x, y, z, a]); }
      }
    }
    var seatMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.52, 0.9, 0.55), velvet, seats.length);
    var bodyMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.55, 0.28),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), people.length);
    var headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.8 }), people.length);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    var pos = new THREE.Vector3();
    seats.forEach(function (s, k) {
      q.setFromEuler(e.set(0, -s[3], 0));
      seatMesh.setMatrixAt(k, m4.compose(pos.set(s[0], s[1] + 0.45, s[2]), q, one));
    });
    var clothes = [0x1b1f2a, 0x2b2b2b, 0x3a2430, 0x1d2b2a, 0x444040, 0x2a2140];
    var hairs = [0x1a1410, 0x3b2a1e, 0x5a4632, 0x8a7a66, 0xb0a090, 0x0f0f0f];
    var col = new THREE.Color();
    people.forEach(function (s, k) {
      q.setFromEuler(e.set(0, -s[3], 0));
      bodyMesh.setMatrixAt(k, m4.compose(pos.set(s[0], s[1] + 0.95, s[2] + 0.05 * Math.cos(s[3])), q, one));
      headMesh.setMatrixAt(k, m4.compose(pos.set(s[0], s[1] + 1.37, s[2] + 0.05 * Math.cos(s[3])), q, one));
      bodyMesh.setColorAt(k, col.setHex(clothes[k % clothes.length]));
      headMesh.setColorAt(k, col.setHex(hairs[Math.floor(rand() * hairs.length)]));
    });
    [seatMesh, bodyMesh, headMesh].forEach(function (m) { m.frustumCulled = false; T.add(m); });

    // Walls of the horseshoe-shaped house.
    var wall = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 22, 48, 1, true, Math.PI - 1.3, 2.6), wallMat);
    wall.position.set(0, FLOOR_Y + 11, -2);
    T.add(wall);

    // Balcony tiers with gold rails and little lamps.
    var lampPts = [];
    for (var tier = 0; tier < 4; tier++) {
      var ty = 3.2 + tier * 3.3, tr = 21.5 - tier * 0.2;
      var front = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr, 1.1, 48, 1, true, Math.PI - 1.15, 2.3), velvet);
      front.material = velvet.clone();
      front.material.side = THREE.DoubleSide;
      front.position.set(0, ty, -2);
      T.add(front);
      var pts = [];
      for (var k = 0; k <= 40; k++) {
        var aa = -1.15 + 2.3 * k / 40;
        pts.push(new THREE.Vector3(tr * Math.sin(aa), ty + 0.58, -2 - tr * Math.cos(aa)));
        if (k % 2 === 0) { lampPts.push([tr * Math.sin(aa) * 0.995, ty + 0.75, -2 - tr * Math.cos(aa) * 0.995]); }
      }
      T.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.09, 6), gold));
      // floor of the tier
      var deck = new THREE.Mesh(new THREE.RingGeometry(tr, 23, 48, 1, Math.PI / 2 - 1.15, 2.3), wallMat);
      deck.rotation.x = Math.PI / 2;
      deck.rotation.z = Math.PI;
      deck.position.set(0, ty - 0.55, -2);
      T.add(deck);
    }
    var lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd28a }), lampPts.length);
    lampPts.forEach(function (p, k) { lamps.setMatrixAt(k, m4.compose(pos.set(p[0], p[1], p[2]), q.identity(), one)); });
    lamps.frustumCulled = false;
    T.add(lamps);

    // Painted ceiling and chandelier.
    var ceilingTex = canvasTexture(512, 512, function (ctx, w, h) {
      var g = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, w / 2);
      g.addColorStop(0, '#6b5a3a'); g.addColorStop(0.35, '#2c2a40'); g.addColorStop(1, '#140c12');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b8913a'; ctx.lineWidth = 6;
      [80, 150, 230].forEach(function (r) { ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke(); });
      for (var s = 0; s < 12; s++) {
        var an = s * Math.PI / 6;
        ctx.beginPath(); ctx.moveTo(w / 2 + 80 * Math.cos(an), h / 2 + 80 * Math.sin(an));
        ctx.lineTo(w / 2 + 230 * Math.cos(an), h / 2 + 230 * Math.sin(an)); ctx.stroke();
      }
    });
    var ceiling = new THREE.Mesh(new THREE.CircleGeometry(23, 48),
      new THREE.MeshBasicMaterial({ map: ceilingTex, side: THREE.DoubleSide }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 20, -12);
    T.add(ceiling);
    var chandelier = new THREE.Group();
    chandelier.position.set(0, 15.5, -14);
    var crystal = new THREE.MeshBasicMaterial({ color: 0xfff1c9 });
    [[1.6, 0], [1.1, 0.6], [0.6, 1.1]].forEach(function (ring) {
      for (var c = 0; c < 18; c++) {
        var ca = c * Math.PI * 2 / 18;
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), crystal);
        bulb.position.set(ring[0] * Math.cos(ca), ring[1], ring[0] * Math.sin(ca));
        chandelier.add(bulb);
      }
    });
    var cl = new THREE.PointLight(0xffe2b0, 2.5, 30, 0);
    chandelier.add(cl);
    T.add(chandelier);

    // Proscenium arch, house curtain gathered to the sides, valance.
    var arch = new THREE.MeshStandardMaterial({ color: 0x2a080d, roughness: 0.9, side: THREE.DoubleSide });
    box(14, 22.3, 0.4, arch, -16, 9.85, -6.5, T);
    box(14, 22.3, 0.4, arch, 16, 9.85, -6.5, T);
    box(18, 10, 0.4, arch, 0, 16, -6.5, T);
    box(1.4, 11.3, 0.9, gold, -8.3, 4.35, -6.4, T);
    box(1.4, 11.3, 0.9, gold, 8.3, 4.35, -6.4, T);
    box(18, 1.6, 0.9, gold, 0, 10.6, -6.4, T);
    var curtain = new THREE.MeshStandardMaterial({ color: 0x8b0d1a, roughness: 0.75 });
    [-1, 1].forEach(function (side) {
      for (var p = 0; p < 7; p++) {
        var pleat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 9.8, 10), curtain);
        pleat.position.set(side * (7.4 - p * 0.33), 4.9, -6.0 + (p % 2) * 0.12);
        T.add(pleat);
      }
    });
    box(15.5, 1.4, 0.3, curtain, 0, 9.2, -6.0, T);
    box(15.5, 0.12, 0.32, gold, 0, 8.5, -6.0, T);

    // Wings and borders in black, so the stage reads as a lit box.
    [-3, 0, 3, 6].forEach(function (z) {
      box(2.2, 10, 0.1, black, -8.6, 5, z, T);
      box(2.2, 10, 0.1, black, 8.6, 5, z, T);
      box(18, 1.4, 0.1, black, 0, 8.6, z, T);
    });
    box(0.2, 12, 16, black, -9.8, 6, 1.5, T);
    box(0.2, 12, 16, black, 9.8, 6, 1.5, T);

    // Painted backdrop: a moonlit lake at dusk.
    var backdropTex = canvasTexture(1024, 576, function (ctx, w, h) {
      var sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
      sky.addColorStop(0, '#0c1230'); sky.addColorStop(0.6, '#3b2c63'); sky.addColorStop(1, '#c0728a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.62);
      for (var s = 0; s < 120; s++) {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + rand() * 0.6) + ')';
        ctx.fillRect(rand() * w, rand() * h * 0.45, 2, 2);
      }
      ctx.fillStyle = '#fff6dc';
      ctx.beginPath(); ctx.arc(w * 0.7, h * 0.2, 34, 0, Math.PI * 2); ctx.fill();
      var lake = ctx.createLinearGradient(0, h * 0.62, 0, h);
      lake.addColorStop(0, '#6e4a7a'); lake.addColorStop(1, '#0d1430');
      ctx.fillStyle = lake; ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = 'rgba(255,246,220,0.35)';
      for (var r = 0; r < 14; r++) { ctx.fillRect(w * 0.7 - 30 + rand() * 20, h * 0.65 + r * 14, 40 + rand() * 30, 3); }
      ctx.fillStyle = '#0a0d1c';
      [[0, 0.18], [0.82, 0.18]].forEach(function (side) {
        for (var t = 0; t < 9; t++) {
          var tx = (side[0] + rand() * side[1]) * w, th = h * (0.3 + rand() * 0.25);
          ctx.beginPath(); ctx.moveTo(tx - 40, h * 0.64); ctx.lineTo(tx, h * 0.64 - th); ctx.lineTo(tx + 40, h * 0.64);
          ctx.fill();
        }
      });
    });
    var backdrop = new THREE.Mesh(new THREE.PlaneGeometry(20, 11.25),
      new THREE.MeshBasicMaterial({ map: backdropTex, color: 0xb0b0c0 }));
    backdrop.rotation.y = Math.PI;
    backdrop.position.set(0, 5.6, 9.4);
    T.add(backdrop);

    return T;
  }

  // ================================================================ UI helpers

  function canvasPlane(w, h, pxW, draw) {
    var pxH = Math.round(pxW * h / w);
    var c = document.createElement('canvas');
    c.width = pxW; c.height = pxH;
    var ctx = c.getContext('2d');
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
    mesh.renderOrder = 10;
    return { mesh: mesh, redraw: function () {
      ctx.clearRect(0, 0, pxW, pxH);
      draw.apply(null, [ctx, pxW, pxH].concat(Array.prototype.slice.call(arguments)));
      tex.needsUpdate = true;
    } };
  }

  function pill(ctx, W, H, fill, stroke, lw) {
    ctx.beginPath(); ctx.roundRect(lw, lw, W - 2 * lw, H - 2 * lw, (H - 2 * lw) / 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke();
  }

  // ================================================================ component

  // Shared with the Ballet Class scene (js/ballet-class.js).
  window.BalletKit = {
    BEAT: BEAT, FONT: FONT, UI_FONT: UI_FONT, JOINTS: JOINTS, STAND: STAND, ARMS: ARMS, LEGS: LEGS,
    MOVES: MOVES, P: P, keys: keys, ease: ease, sampleMove: sampleMove, makeDancer: makeDancer,
    applyPose: applyPose, buildTheatre: buildTheatre, Music: Music, canvasPlane: canvasPlane, pill: pill
  };

  var CAST = [
    { role: 'prima', female: true, skin: 0xe8c4a8, costume: 0xf4f1ff, legs: 0xf1d4cc, hair: 0x2b1a12, tutu: 0xffffff, shoes: 0xf3c9c0 },
    { role: 'premier', female: false, skin: 0xb07a55, costume: 0x1b2a6b, legs: 0xf2f2f2, hair: 0x1a120c, shoes: 0xeeeeee, scale: 1.06 },
    { role: 'corps', female: true, skin: 0xf0d0b8, costume: 0xbcd4f0, legs: 0xf1d4cc, hair: 0x5a3a22, tutu: 0xd8e6fb, shoes: 0xf3c9c0 },
    { role: 'corps', female: true, skin: 0x8d5a3c, costume: 0xbcd4f0, legs: 0x9c6b4e, hair: 0x120c08, tutu: 0xd8e6fb, shoes: 0x9c6b4e },
    { role: 'corps', female: true, skin: 0xd9a885, costume: 0xbcd4f0, legs: 0xe5bfa5, hair: 0x2b1a12, tutu: 0xd8e6fb, shoes: 0xf3c9c0 },
    { role: 'corps', female: true, skin: 0xf3d6c2, costume: 0xbcd4f0, legs: 0xf1d4cc, hair: 0xa87a3e, tutu: 0xd8e6fb, shoes: 0xf3c9c0 },
    { role: 'corps', female: true, skin: 0xc68e68, costume: 0xbcd4f0, legs: 0xd2a07e, hair: 0x1a120c, tutu: 0xd8e6fb, shoes: 0xd2a07e },
    { role: 'corps', female: true, skin: 0xeac0a0, costume: 0xbcd4f0, legs: 0xf1d4cc, hair: 0x6b4a2a, tutu: 0xd8e6fb, shoes: 0xf3c9c0 }
  ];

  AFRAME.registerComponent('ballet-theatre', {
    init: function () {
      var self = this;
      this.beat = 0;
      this.playing = true;
      this.music = new Music();
      this.nextAudioBeat = 0;
      this.sectionShown = -1;

      var scene = this.el.object3D;
      scene.add(buildTheatre());

      // Stage lighting: warm key light, cool back light, two follow spots from the house.
      scene.add(new THREE.AmbientLight(0xffffff, 0.35));
      scene.add(new THREE.HemisphereLight(0xffe7c4, 0x1a1020, 0.6));
      var key = new THREE.SpotLight(0xfff0d8, 3.0, 0, 0.75, 0.6, 0);
      key.position.set(0, 11, -6); key.target.position.set(0, 0, 0.5);
      scene.add(key, key.target);
      var back = new THREE.SpotLight(0x8aa8ff, 1.6, 0, 0.8, 0.7, 0);
      back.position.set(0, 10, 9); back.target.position.set(0, 0, -1);
      scene.add(back, back.target);

      this.follow = [0, 1].map(function () {
        var spot = new THREE.SpotLight(0xfff4e0, 3.5, 0, 0.11, 0.5, 0);
        spot.position.set(0, 12, -19);
        scene.add(spot, spot.target);
        var beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.55, 1, 24, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.035,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        scene.add(beam);
        return { spot: spot, beam: beam };
      });

      this.dancers = CAST.map(function (c, i) {
        var d = makeDancer(c);
        d.role = c.role;
        d.corpsIndex = i - 2;
        d.pos = null;
        d.facing = 0;
        scene.add(d.root);
        return d;
      });

      this.buildDashboard();

      // Sound may only start after a tap: the "Put in headset" button fires vr-user-start.
      document.addEventListener('vr-user-start', function () { self.setMusic(true); });

      var loading = document.getElementById('loading');
      if (loading) { loading.remove(); }
    },

    setMusic: function (on) {
      var ctx = this.music.ensure();
      if (!ctx) { return; }
      if (ctx.state === 'suspended') { ctx.resume(); }
      this.music.on = on;
      // Line the audio clock up with the dance.
      this.audioT0 = ctx.currentTime - this.beat * BEAT;
      this.nextAudioBeat = Math.ceil(this.beat);
      this.drawDashboard();
    },

    buildDashboard: function () {
      var self = this;
      var dash = document.createElement('a-entity');
      dash.setAttribute('position', '0 0.95 -1.0');
      dash.setAttribute('rotation', '-42 0 0');
      this.el.appendChild(dash);

      this.title = canvasPlane(0.9, 0.16, 900, function (ctx, W, H, section, music) {
        pill(ctx, W, H, 'rgba(20,10,14,0.85)', 'rgba(184,145,58,0.8)', 4);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f3e3c0'; ctx.font = 'italic 700 62px ' + FONT;
        ctx.fillText(section, W / 2, H / 2 - 10);
        ctx.fillStyle = '#b7a58a'; ctx.font = '500 26px ' + UI_FONT;
        ctx.fillText(music ? 'look at a button for a second to press it' : 'music is off · look at MUSIC to turn it on', W / 2, H - 22);
      });
      var titleEl = document.createElement('a-entity');
      titleEl.setAttribute('position', '0 0.11 0');
      dash.appendChild(titleEl);
      titleEl.setObject3D('mesh', this.title.mesh);

      var defs = [
        { id: 'music', label: function () { return self.music.on ? '♪ ON' : '♪ OFF'; }, on: function () { return self.music.on; },
          action: function () { self.setMusic(!self.music.on); } },
        { id: 'pause', label: function () { return self.playing ? '❚❚' : '▶'; }, on: function () { return !self.playing; },
          action: function () {
            self.playing = !self.playing;
            // Music only plays while the dance runs; re-sync it on resume.
            if (self.playing && self.music.on) { self.setMusic(true); }
          } },
        { id: 'restart', label: function () { return '⏮'; }, on: function () { return false; },
          action: function () { self.beat = 0; if (self.music.on) { self.setMusic(true); } } }
      ];
      this.buttons = defs.map(function (def, i) {
        var plane = canvasPlane(0.22, 0.11, 330, function (ctx, W, H, label, hover, on) {
          pill(ctx, W, H, on ? '#b8913a' : (hover ? '#3a1c24' : 'rgba(20,10,14,0.85)'),
            hover || on ? '#e0b860' : 'rgba(255,255,255,0.25)', hover ? 9 : 4);
          ctx.fillStyle = on ? '#1a0e10' : '#f3e3c0';
          ctx.font = '700 52px ' + UI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, W / 2, H / 2 + 2);
        });
        var el = document.createElement('a-entity');
        el.classList.add('clickable');
        el.setAttribute('position', { x: (i - 1) * 0.26, y: -0.04, z: 0 });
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
      var sec = sectionAt(this.beat);
      this.title.redraw(sec.s.name, this.music.on);
      this.buttons.forEach(function (b) { b.plane.redraw(b.def.label(), b.hover, b.def.on()); });
    },

    tick: function (t, dt) {
      if (!dt) { return; }
      dt = Math.min(dt, 100) / 1000;
      var music = this.music;

      if (this.playing) {
        if (music.on && music.ctx && music.ctx.state === 'running') {
          this.beat = (music.ctx.currentTime - this.audioT0) / BEAT;
          while (this.nextAudioBeat * BEAT + this.audioT0 < music.ctx.currentTime + 0.25) {
            music.beat(this.nextAudioBeat, this.nextAudioBeat * BEAT + this.audioT0);
            this.nextAudioBeat++;
          }
        } else {
          this.beat += dt / BEAT;
        }
      }

      var sec = sectionAt(this.beat);
      if (sec.index !== this.sectionShown) { this.sectionShown = sec.index; this.drawDashboard(); }

      var k = 1 - Math.exp(-dt / 0.35);
      for (var i = 0; i < this.dancers.length; i++) {
        var d = this.dancers[i];
        var plan = sec.s.plan(d.role, d.corpsIndex, sec.b);
        var x = plan.r * Math.sin(plan.a), z = -plan.r * Math.cos(plan.a);
        if (!d.pos) { d.pos = new THREE.Vector3(x, 0, z); }
        d.pos.x += (x - d.pos.x) * k;
        d.pos.z += (z - d.pos.z) * k;
        var face = plan.face === 'you'
          ? Math.atan2(-d.pos.x, -d.pos.z)
          : Math.atan2(plan.r * Math.cos(plan.a) * plan.dir, plan.r * Math.sin(plan.a) * plan.dir);
        d.facing += wrapAngle(face - d.facing) * k;
        var res = sampleMove(MOVES[plan.move], plan.u, d.pose);
        d.root.position.set(d.pos.x, 0, d.pos.z);
        d.root.rotation.y = d.facing + res.spin;
        applyPose(d, res.lift);
      }

      // Follow spots track the two principals.
      for (var f = 0; f < 2; f++) {
        var target = this.dancers[f].root.position;
        var fs = this.follow[f];
        fs.spot.target.position.set(target.x, 0.9, target.z);
        fs.spot.target.updateMatrixWorld();
        var from = fs.spot.position, to = fs.spot.target.position;
        var len = from.distanceTo(to);
        fs.beam.scale.set(1, len, 1);
        fs.beam.position.copy(from).add(to).multiplyScalar(0.5);
        fs.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), tmpV.copy(to).sub(from).normalize());
      }
    }
  });
})();
