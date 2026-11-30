// main.js — CRIMSON TIDE: boot, render loop, sailing and weather.
// Sailing answers the helm at once; the swell bobs the ship but never
// takes control. Wind, crew, cargo, cannons, enemies, ports, storms and
// the ghost ship all meet here, every frame.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG, PAL = CT.PALETTE;

  function parseQuery() {
    var q = {};
    window.location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    return q;
  }

  CT.boot = function () {
    var query = parseQuery();
    var seed = parseInt(query.seed || '20261130', 10) || 20261130;
    var state = CT.newState(seed);
    state.query = query;

    var canvas = document.getElementById('game');
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25; // high-contrast filmic grade
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.5, 6000);
    camera.position.set(0, 90, 190);

    var sea = CT.createSea(scene, state);
    var hud = CT.buildHUD(state);

    // --- player ship + cannon arc on the water
    var playerGroup = CT.buildShip('player');
    scene.add(playerGroup);
    var cannonArc = CT.buildCannonArc();
    scene.add(cannonArc);

    CT.spawnEnemies(state, scene);
    CT.spawnTreasures(state, scene);
    CT.buildPorts(state, scene);

    // AAA effects (graphics remake): post pipeline, lightning, mist,
    // god rays, rain, caustics, cloth sails, ghost aura, crew ragdoll…
    var fx = CT.createFX(renderer, scene, camera, state, sea, playerGroup);
    if (query.quality) fx.setQuality(query.quality);

    // --- storm scheduler: a storm brews every ~75s, lasts ~25s
    var nextStormAt = 55;
    var ghostSpawned = false;

    var input = CT.createInput(state, {
      start: function () { startGame(); },
      restart: function () { window.location.reload(); },
      pause: function () { state.paused = !state.paused; },
      mute: function () { CT.audioToggleMute(); },
      dock: function () {
        if (state.phase === 'sail') CT.tryDock(state);
        else if (state.phase === 'docked') CT.undock(state);
      },
      quality: function () { fx.cycleQuality(); },
      fire: function () { fireTowardMouse(); },
      fireSide: function (side) { CT.fireBroadside(state, scene, side); },
    });

    function startGame() {
      if (state.phase !== 'menu') return;
      state.phase = 'sail';
      CT.audioStartAmbience();
      CT.showBanner('⛵ CRIMSON TIDE', 'Berlayar! Ikuti angin, cari harta, tenggelamkan musuh.', '#ffc93d');
    }

    // Fire the broadside facing the mouse cursor (left/right of the ship).
    function fireTowardMouse() {
      if (state.phase !== 'sail') return;
      var ndcX = (input.mouseX / window.innerWidth) * 2 - 1;
      var ndcY = -(input.mouseY / window.innerHeight) * 2 + 1;
      var v = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
      var dir = v.sub(camera.position).normalize();
      var t = -camera.position.y / dir.y;
      var px = camera.position.x + dir.x * t;
      var pz = camera.position.z + dir.z * t;
      // which side of the ship is the click on?
      var fx = Math.sin(state.ship.heading), fz = Math.cos(state.ship.heading);
      var rx = fz, rz = -fx; // right vector
      var side = (px - state.ship.x) * rx + (pz - state.ship.z) * rz >= 0 ? 1 : -1;
      CT.fireBroadside(state, scene, side);
    }

    function updateSailing(dt) {
      var ship = state.ship;
      var helm = CT.readHelm(input);
      ship.helm = helm.helm;
      // helm turns the ship at once; sail keys raise/lower sail
      ship.heading += helm.helm * CFG.turnRate * dt * (0.6 + ship.speed / CFG.maxSpeed * 0.7);
      ship.sail = CT.clamp(ship.sail + helm.sail * dt * 0.8, 0.25, 1);
      // wind gusts breathe
      state.windGust = Math.sin(state.time * 0.23) * 0.5 + Math.sin(state.time * 0.071) * 0.5;
      var eff = CT.windEfficiency(state);
      var target = CFG.maxSpeed * eff * ship.sail * CT.speedFactor(state);
      ship.speed = CT.lerp(ship.speed, target, CT.clamp(dt * 0.9, 0, 1));
      var nx = ship.x + Math.sin(ship.heading) * ship.speed * dt;
      var nz = ship.z + Math.cos(ship.heading) * ship.speed * dt;
      var lim = CFG.worldSize / 2 - 40;
      if (Math.abs(nx) > lim || Math.abs(nz) > lim) {
        // chart edge: turn the ship back gently, never trap it
        ship.heading += Math.PI * dt * 0.5;
        CT.setMessage(state, '⚠ Tepi peta! Putar haluan — laut di luar peta belum dipetakan.', 3);
      } else {
        state.stats.distance += ship.speed * dt;
        ship.x = nx; ship.z = nz;
      }
      // repair crew mends the hull while sailing
      if (ship.hull < ship.maxHull) {
        ship.hull = Math.min(ship.maxHull, ship.hull + CT.repairRate(state) * dt);
      }
      // island collision: soft push-out
      sea.islands.forEach(function (isl) {
        var dx = ship.x - isl.x, dz = ship.z - isl.z;
        var d = Math.sqrt(dx * dx + dz * dz);
        if (d < isl.r + 12 && d > 0.01) {
          ship.x = isl.x + dx / d * (isl.r + 12);
          ship.z = isl.z + dz / d * (isl.r + 12);
          ship.speed *= 0.5;
        }
      });
      // wind slowly veers so sailing stays interesting
      state.wind.dir += Math.sin(state.time * 0.01) * 0.02 * dt;
      state.wind.strength = CT.clamp(0.45 + Math.sin(state.time * 0.05) * 0.3 + state.windGust * 0.1, 0.25, 1);
    }

    function updateWeather(dt) {
      // storm lifecycle
      if (!state.storm.active && state.time > nextStormAt) {
        state.storm.active = true;
        state.storm.t = 0;
        state.storm.strength = 0;
        CT.showBanner('⛈ BADAI DATANG!', 'Ombak besar — pegang kemudi erat-erat!', '#ff5a3c');
        CT.setMessage(state, 'BADAI! Angin kencang mendorong kapal — hati-hati karang!', 5);
      }
      if (state.storm.active) {
        state.storm.t += dt;
        state.storm.strength = CT.clamp(Math.min(state.storm.t / 6, (28 - state.storm.t) / 6), 0, 1);
        if (state.storm.t > 28) {
          state.storm.active = false;
          state.storm.strength = 0;
          nextStormAt = state.time + 60 + state.rng() * 40;
          CT.setMessage(state, 'Badai reda. Laut kembali tenang... untuk sekarang.', 4);
        }
      }
      CT.audioSetStorm(state.storm.active ? state.storm.strength : 0);
      // day/night cycle
      state.dayTime = (state.dayTime + dt / CFG.dayLengthSec) % 1;
      // ghost ship appears once, during the first storm or at 100s
      if (!ghostSpawned && (state.time > 100 || (state.storm.active && state.storm.t > 4))) {
        ghostSpawned = true;
        CT.spawnGhostShip(state, scene);
      }
    }

    function updateCamera(dt) {
      var ship = state.ship;
      var stormK = state.storm.active ? state.storm.strength : 0;
      var dist = 125 + ship.speed * 0.9;
      var height = 72 + ship.speed * 0.45;
      var tx = ship.x - Math.sin(ship.heading) * dist;
      var tz = ship.z - Math.cos(ship.heading) * dist;
      var k = 1 - Math.pow(0.001, dt);
      camera.position.x = CT.lerp(camera.position.x, tx, k);
      camera.position.y = CT.lerp(camera.position.y, height, k);
      camera.position.z = CT.lerp(camera.position.z, tz, k);
      // storm shake: the swell must not take control — small, camera-only
      var shake = stormK * 1.6;
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      camera.lookAt(ship.x + Math.sin(ship.heading) * 40, 4, ship.z + Math.cos(ship.heading) * 40);
      // sun light follows the player so shadows stay crisp
      sea.sunLight.position.set(ship.x + 400, 500, ship.z - 300);
      sea.sunLight.target.position.set(ship.x, 0, ship.z);
      sea.sunLight.target.updateMatrixWorld();
    }

    // One simulation step: the real update code, exposed as stepSim so the
    // headless self-test can drive 3 seconds of sailing synchronously
    // (SwiftShader renders ~1 fps, so wall-clock waiting proves nothing).
    function step(dt) {
      if (state.paused || state.freeze || state.phase === 'menu') return;
      state.time += dt;
      if (state.messageT > 0) state.messageT -= dt;
      if (state.phase === 'sail') updateSailing(dt);
      updateWeather(dt);
      CT.updateEnemies(state, scene, dt);
      CT.updateTreasures(state, scene, dt);
      CT.updateCombat(state, scene, dt);
      CT.updateSea(sea, scene, state, dt);
    }

    var last = performance.now();
    var hudTimer = 0;
    var focusPoint = new THREE.Vector3();
    function loop(now) {
      requestAnimationFrame(loop);
      var dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (state.phase === 'menu') {
        // menu backdrop: slow orbit around the anchored ship
        state.time += dt * 0.2;
        CT.updateSea(sea, scene, state, dt * 0.2);
        camera.position.set(Math.sin(state.time * 0.08) * 160, 70, Math.cos(state.time * 0.08) * 160);
        camera.lookAt(0, 10, 60);
      } else {
        step(dt);
      }
      // ship visuals always update
      var ship = state.ship;
      playerGroup.position.set(ship.x, 0, ship.z);
      playerGroup.rotation.y = ship.heading;
      CT.bobShip(playerGroup, state.time, state.storm.active ? state.storm.strength : 0, ship.speed / CFG.maxSpeed);
      // sails billow with wind + speed
      var billow = 0.4 + CT.windEfficiency(state) * 0.9;
      playerGroup.userData.sails.forEach(function (s, i) {
        s.rotation.y = Math.sin(state.time * 1.1 + i) * 0.05 * billow;
      });
      if (playerGroup.userData.flag) {
        playerGroup.userData.flag.rotation.y = Math.sin(state.time * 3) * 0.25;
      }
      // cannon arc follows the ship, fades while the guns reload
      cannonArc.position.set(ship.x, 0, ship.z);
      cannonArc.rotation.y = ship.heading;
      cannonArc.visible = state.phase === 'sail';
      cannonArc.children.forEach(function (c) {
        if (c.material && c.userData.baseOpacity !== undefined) {
          c.material.opacity = ship.reload > 0 ? c.userData.baseOpacity * 0.35 : c.userData.baseOpacity;
        }
      });
      if (state.phase !== 'menu') updateCamera(dt);
      hudTimer += dt;
      if (hudTimer > 0.12) { hudTimer = 0; CT.updateHUD(hud, state, camera); }
      fx.update(dt);
      focusPoint.set(ship.x, 4, ship.z);
      fx.render(scene, camera, focusPoint);
      window.CT.frames = (window.CT.frames || 0) + 1;
    }

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      fx.resize();
    });

    // expose for play-tests + screenshot staging
    window.CT.game = {
      state: state, scene: scene, camera: camera, renderer: renderer,
      playerGroup: playerGroup, sea: sea, hud: hud, input: input, fx: fx,
      startGame: startGame, fireTowardMouse: fireTowardMouse, stepSim: step,
    };

    CT.stageShot(query.shot, window.CT.game);
    if (query.selftest) CT.runSelfTest(window.CT.game);
    requestAnimationFrame(loop);
  };

  document.addEventListener('DOMContentLoaded', CT.boot);
})();
