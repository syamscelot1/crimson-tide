// shots.js — CRIMSON TIDE: deterministic screenshot staging + self-test.
// ?shot=cover|battle|storm|chart sets the real game state (positions,
// health, weather, cargo) and then freezes the simulation, so the frame
// a screenshot captures is exactly what real play looks like — and
// reproducible. No ?shot= means: play the game normally.
// ?selftest=1 runs three scripted play scenarios and writes PASS/FAIL
// lines into #selftest for headless verification.
(function () {
  'use strict';
  window.CT = window.CT || {};

  function placeEnemyNear(state, idx, dist, bearing, hpPct) {
    var en = state.enemies[idx];
    if (!en) return null;
    var a = state.ship.heading + bearing;
    en.x = state.ship.x + Math.sin(a) * dist;
    en.z = state.ship.z + Math.cos(a) * dist;
    en.heading = Math.atan2(state.ship.x - en.x, state.ship.z - en.z);
    en.hp = Math.round(en.maxHp * hpPct);
    en.group.position.set(en.x, 0, en.z);
    en.group.rotation.y = en.heading;
    return en;
  }

  // Settle the sea/sky/weather for the frozen frame: updateSea only runs
  // inside the live loop, so a staged (frozen) shot would otherwise keep
  // a black sky, flat water and invisible storm. Run it until the cloud,
  // rain and sky opacities converge.
  function settleSea(game) {
    for (var i = 0; i < 40; i++) CT.updateSea(game.sea, game.scene, game.state, 0.5);
  }

  // Snap the chase camera to its target and fill the HUD synchronously:
  // a screenshot taken after a single frame must already be framed and
  // populated. (The first 02-battle.jpg was captured before the camera
  // converged and before the first HUD update, so it came out empty.)
  function snapForShot(game) {
    var st = game.state, ship = st.ship;
    var dist = 125 + ship.speed * 0.9, height = 72 + ship.speed * 0.45;
    game.camera.position.set(
      ship.x - Math.sin(ship.heading) * dist, height,
      ship.z - Math.cos(ship.heading) * dist);
    game.camera.lookAt(
      ship.x + Math.sin(ship.heading) * 40, 4,
      ship.z + Math.cos(ship.heading) * 40);
    CT.updateHUD(game.hud, st, game.camera);
  }

  CT.stageShot = function (name, game) {
    if (!name) return;
    var state = game.state;
    var ship = state.ship;
    state.phase = 'sail';
    state.freeze = true;
    document.getElementById('menu').style.display = 'none';

    // common: a rich, mid-game state — crew, cargo, gold, ammo, missions
    ship.crew = 22;
    ship.crewAssign = { sails: 9, cannons: 8, repair: 5 };
    ship.hull = 82;
    ship.ammo = 34;
    ship.gold = 486;
    ship.score = 1240;
    ship.speed = 18;
    state.cargo = { rum: 6, spice: 8, silk: 3, gold: 2, timber: 4 };
    state.sunk = 2;
    state.treasures = 1;
    state.missions[0].progress = 2;
    state.missions[1].progress = 486;
    state.missions[3].progress = 1;
    ship.sail = 1;

    if (name === 'cover') {
      // Criterion 1, all in one frame: ship under sail on a charted sea,
      // crew + cargo panels, enemy sail on the horizon, cannon arc on water.
      state.dayTime = 0.12; // golden late afternoon
      state.wind.dir = -Math.PI * 0.72;
      state.wind.strength = 0.78;
      ship.x = 0; ship.z = 60; ship.heading = -Math.PI * 2.35;
      placeEnemyNear(state, 0, 260, 0.5, 0.72);
      placeEnemyNear(state, 1, 520, -0.9, 1.0);
      placeEnemyNear(state, 2, 700, 1.4, 0.9);
      CT.setMessage(state, 'Angin bagus! Musuh di horizon — siapkan meriam!', 30);
      settleSea(game);
      if (game.fx) game.fx.stageForShot('cover');
      snapForShot(game);
      return;
    }
    if (name === 'battle') {
      // Broadside battle: enemy close, cannonballs mid-flight, smoke.
      state.dayTime = 0.3;
      state.wind.dir = -Math.PI * 0.5;
      state.wind.strength = 0.7;
      ship.x = 0; ship.z = 0; ship.heading = -Math.PI / 2;
      ship.hull = 64;
      ship.ammo = 22;
      // Foe slightly forward of the starboard beam so it reads centre-left
      // (not clipped at the frame edge) and the balls arc toward it.
      var foe = placeEnemyNear(state, 2, 100, Math.PI / 2 - 0.30, 0.45);
      placeEnemyNear(state, 0, 240, -0.75, 0.8);
      if (foe) {
        state.freeze = false;
        CT.fireBroadside(state, game.scene, 1);
        state.freeze = true;
        // let the balls fly a little so they read mid-air, but keep the
        // smoke fresh and the cannon arc bright for the frozen frame
        for (var b = 0; b < 10; b++) CT.updateCombat(state, game.scene, 0.05);
        state.freeze = true;
        ship.reload = 0; // arc at full opacity, HUD reads "Meriam SIAP"
      }
      CT.showBanner('💥 TEMBAK!', 'Broadside kanan — kena lambung musuh!', '#ff8a2a');
      CT.setMessage(state, 'Kena! Lambung musuh 45% — tembak lagi!', 30);
      // staged battle record to match the "Kena!" message (4 hits of 6)
      state.shotsFired = 6;
      state.shotsHit = 4;
      settleSea(game);
      if (game.fx) game.fx.stageForShot('battle');
      snapForShot(game);
      return;
    }
    if (name === 'storm') {
      // Storm + port: heavy rain, big swell, lightning, trade panel open.
      state.dayTime = 0.55; // dusk
      state.storm.active = true;
      state.storm.strength = 1.0;
      state.storm.t = 8;
      state.wind.strength = 1.0;
      state.wind.dir = -Math.PI * 0.2;
      ship.x = -780; ship.z = -640; ship.heading = Math.PI * 0.15;
      ship.speed = 9;
      state.phase = 'docked';
      state.dockedPort = CT.PORTS[0];
      state.tradeOpen = true;
      // push every enemy far out to the horizon: the trade panel owns this
      // frame, their labels must not collide with the wind box or message.
      state.enemies.forEach(function (en, i) {
        var ea = (i / state.enemies.length) * Math.PI * 2 + 0.7;
        en.x = ship.x + Math.sin(ea) * 950;
        en.z = ship.z + Math.cos(ea) * 950;
        en.group.position.set(en.x, 0, en.z);
      });
      CT.setMessage(state, 'Badai! Berlindung di Tortuga — dagang & perbaiki kapal.', 30);
      settleSea(game);
      if (game.fx) game.fx.stageForShot('storm');
      snapForShot(game);
      return;
    }
    if (name === 'chart') {
      // Night + ghost ship + fleet on the chart: exploration in all directions.
      state.dayTime = 0.78; // night
      state.wind.dir = Math.PI * 0.9;
      state.wind.strength = 0.55;
      ship.x = -140; ship.z = -80; ship.heading = -Math.PI * 0.9;
      placeEnemyNear(state, 0, 300, 0.4, 0.9);
      placeEnemyNear(state, 1, 420, -0.7, 0.7);
      placeEnemyNear(state, 2, 560, 1.2, 1.0);
      placeEnemyNear(state, 4, 680, 2.2, 0.85);
      CT.spawnGhostShip(state, game.scene);
      var ghost = state.enemies[state.enemies.length - 1];
      // Ghost ahead of the ship (relative to heading, not absolute bearing)
      // so it is actually IN the night frame, close and glowing in the fog.
      var ga = state.ship.heading + 0.35;
      ghost.x = state.ship.x + Math.sin(ga) * 300;
      ghost.z = state.ship.z + Math.cos(ga) * 300;
      ghost.heading = Math.atan2(state.ship.x - ghost.x, state.ship.z - ghost.z);
      ghost.group.position.set(ghost.x, 0, ghost.z);
      ghost.group.rotation.y = ghost.heading;
      CT.setMessage(state, '👻 Kapal hantu di kabut malam — dan 4 layar musuh di peta!', 30);
      settleSea(game);
      if (game.fx) game.fx.stageForShot('chart');
      snapForShot(game);
      return;
    }
  };

  // --- scripted play-test, headless --------------------------------------
  // Runs synchronously through the real update code (game.stepSim): 3 sim
  // seconds of sailing, cannon fire + hit, dock + trade, and the systems
  // checks. No wall-clock waiting, so it is exact even at ~1 fps.
  CT.runSelfTest = function (game) {
    var state = game.state;
    var out = [];
    function line(name, ok, detail) {
      out.push((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
    }
    function writeOut() {
      var el = document.getElementById('selftest');
      if (el) el.textContent = out.join('\n');
      document.title = out.every(function (l) { return l.indexOf('PASS') === 0; }) ? 'SELFTEST ALL PASS' : 'SELFTEST FAIL';
    }
    try {
      // 1. sail: start the game and step 3 sim-seconds through the real loop
      game.startGame();
      state.ship.sail = 1;
      var x0 = state.ship.x, z0 = state.ship.z;
      for (var s = 0; s < 180; s++) game.stepSim(1 / 60);
      var moved = Math.hypot(state.ship.x - x0, state.ship.z - z0);
      line('sail-moves', moved > 20 && state.ship.speed > 3,
        'moved=' + moved.toFixed(0) + ' speed=' + state.ship.speed.toFixed(1));
      // 2. cannon: fire and confirm a ball exists + ammo drops
      var ammo0 = state.ship.ammo;
      var fired = CT.fireBroadside(state, game.scene, 1);
      line('cannon-fires', fired && state.ship.ammo === ammo0 - 1 && state.cannonballs.length > 0,
        'balls=' + state.cannonballs.length);
      // 3. cannon hits: park a ball on an enemy and step combat
      var en = state.enemies[0];
      en.x = state.ship.x + 40; en.z = state.ship.z; en.hp = 50;
      var ball = { mesh: new THREE.Mesh(new THREE.SphereGeometry(1, 6, 4)), vx: 0, vz: 0, vy: 0, life: 0, fromPlayer: true, damage: 14 };
      ball.mesh.position.set(en.x, 4, en.z);
      game.scene.add(ball.mesh);
      state.cannonballs.push(ball);
      var hp0 = en.hp;
      CT.updateCombat(state, game.scene, 0.016);
      line('cannon-hits', en.hp < hp0, 'hp ' + hp0 + '->' + en.hp);
      // 4. dock + trade: teleport to a port, dock, buy, sell, repair
      state.ship.x = CT.PORTS[0].x; state.ship.z = CT.PORTS[0].z + 40;
      var docked = CT.tryDock(state);
      line('dock', docked && state.phase === 'docked', 'port=' + (state.dockedPort && state.dockedPort.name));
      var gold0 = state.ship.gold;
      var bought = CT.buyGood(state, 'rum', 1);
      line('trade-buy', bought && state.ship.gold < gold0, 'gold ' + gold0 + '->' + state.ship.gold);
      var sold = CT.sellGood(state, 'rum', 1);
      line('trade-sell', sold, 'gold now ' + state.ship.gold);
      var repaired = CT.repairHull(state);
      line('repair', repaired || state.ship.hull >= 100, 'hull=' + Math.round(state.ship.hull));
      // 5. wind + cargo systems actually move the numbers
      var eff = CT.windEfficiency(state);
      line('wind-system', eff > 0.1 && eff <= 1.3, 'eff=' + eff.toFixed(2));
      var sf = CT.speedFactor(state);
      line('cargo-speed-tradeoff', sf > 0.3 && sf <= 1.3, 'factor=' + sf.toFixed(2));
      line('missions-tracked', CT.activeMission(state) !== null, 'active=' + (CT.activeMission(state) || {}).text);
      // 6. ship upgrades: buy one level at the docked port, check it applies
      var upg0 = state.ship.upgrades.armor;
      state.ship.gold = 500;
      var boughtUpg = CT.buyUpgrade(state, 'armor');
      line('upgrade-buy', boughtUpg && state.ship.upgrades.armor === upg0 + 1 && state.ship.maxHull === 120,
        'armor Lv' + state.ship.upgrades.armor + ' maxHull=' + state.ship.maxHull);
      // 7. graphics quality toggle exists and cycles without errors
      var q0 = game.fx ? game.fx.quality : 'none';
      if (game.fx) { game.fx.setQuality('veryhigh'); game.fx.setQuality(q0); }
      line('fx-quality-toggle', !!game.fx && !!game.fx.post, 'quality=' + q0);
    } catch (err) {
      out.push('FAIL exception — ' + err.message);
    }
    writeOut();
  };
})();
