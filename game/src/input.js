// input.js — CRIMSON TIDE: keyboard + mouse controls.
// WASD/arrows: helm + sails. Space or click: fire broadside (the side
// facing the mouse). E: dock. P: pause. M: mute. 1/2/3: crew stations.
(function () {
  'use strict';
  window.CT = window.CT || {};

  CT.createInput = function (state, callbacks) {
    var keys = {};
    var input = { keys: keys, mouseX: 0, mouseY: 0, clicked: false };

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      keys[e.code] = true;
      if (e.code === 'Space') { e.preventDefault(); callbacks.fire(); }
      if (e.code === 'KeyE') callbacks.dock();
      if (e.code === 'KeyP') callbacks.pause();
      if (e.code === 'KeyM') callbacks.mute();
      if (e.code === 'KeyG' && callbacks.quality) callbacks.quality();
      if (e.code === 'KeyQ') callbacks.fireSide(-1);
      if (e.code === 'KeyR') callbacks.fireSide(1);
      if (e.code === 'Enter' && state.phase === 'menu') callbacks.start();
      if (e.code === 'Enter' && (state.phase === 'over' || state.phase === 'win')) callbacks.restart();
    });
    window.addEventListener('keyup', function (e) { keys[e.code] = false; });
    window.addEventListener('blur', function () { for (var k in keys) keys[k] = false; });

    var canvas = document.getElementById('game');
    canvas.addEventListener('mousedown', function (e) {
      input.mouseX = e.clientX; input.mouseY = e.clientY;
      if (state.phase === 'sail') callbacks.fire();
      CT.audioStartAmbience();
    });
    canvas.addEventListener('mousemove', function (e) {
      input.mouseX = e.clientX; input.mouseY = e.clientY;
    });

    // HUD buttons: crew assignment + trade panel (event delegation).
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.dataset) return;
      if (t.dataset.crew) {
        var parts = t.dataset.crew.split(':');
        var station = parts[0], dir = parts[1];
        var order = ['sails', 'cannons', 'repair'];
        if (dir === '+') {
          var from = order.find(function (s) { return s !== station && state.ship.crewAssign[s] > 1; });
          if (from) CT.moveCrew(state, from, station);
        } else {
          var to = order.find(function (s) { return s !== station; });
          if (to) CT.moveCrew(state, station, to);
        }
      }
      if (t.dataset.buy) CT.buyGood(state, t.dataset.buy, 1);
      if (t.dataset.sell) CT.sellGood(state, t.dataset.sell, 1);
      if (t.dataset.upgrade) CT.buyUpgrade(state, t.dataset.upgrade);
      if (t.id === 'qualitybtn' && callbacks.quality) callbacks.quality();
      if (t.dataset.act === 'repair') CT.repairHull(state);
      if (t.dataset.act === 'crew') CT.buyCrew(state, 2);
      if (t.dataset.act === 'ammo') CT.buyAmmo(state, 10);
      if (t.dataset.act === 'leave') CT.undock(state);
      if (t.id === 'startbtn') callbacks.start();
      if (t.id === 'againbtn') callbacks.restart();
    });

    return input;
  };

  // Read the helm + sail inputs each frame.
  CT.readHelm = function (input) {
    var helm = 0;
    if (input.keys['KeyA'] || input.keys['ArrowLeft']) helm -= 1;
    if (input.keys['KeyD'] || input.keys['ArrowRight']) helm += 1;
    var sail = 0;
    if (input.keys['KeyW'] || input.keys['ArrowUp']) sail += 1;
    if (input.keys['KeyS'] || input.keys['ArrowDown']) sail -= 1;
    return { helm: helm, sail: sail };
  };
})();
