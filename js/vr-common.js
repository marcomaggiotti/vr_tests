/* global AFRAME, THREE */
/*
 * Shared by every scene: a canvas fallback for older Chrome, side-by-side
 * Cardboard stereo, and the page buttons (Cardboard mode / WebXR VR).
 * Each scene listens for the "vr-user-start" event, fired when the person taps
 * a start button: the moment browsers allow sound to start.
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

    if (!scene || !btnCardboard) { return; }

    btnCardboard.addEventListener('click', function () {
      document.dispatchEvent(new Event('vr-user-start'));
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
    btnXR.addEventListener('click', function () {
      document.dispatchEvent(new Event('vr-user-start'));
      scene.enterVR();
    });
  });
})();
