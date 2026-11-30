// enemies.js — CRIMSON TIDE: enemy ships and their AI.
// Three behaviours: chase (close in and fire), flee (run when crippled),
// patrol (circle the charted sea). Plus the ghost-ship storm event.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG;

  CT.spawnEnemies = function (state, scene) {
    var kinds = ['sloop', 'brig', 'galleon', 'sloop', 'brig'];
    for (var i = 0; i < CFG.enemyCount; i++) {
      var a = (i / CFG.enemyCount) * Math.PI * 2 + 0.4;
      var dist = 420 + state.rng() * 380;
      var kind = kinds[i % kinds.length];
      var group = CT.buildShip(kind);
      var x = Math.sin(a) * dist, z = Math.cos(a) * dist;
      group.position.set(x, 0, z);
      scene.add(group);
      state.enemies.push({
        id: i, kind: kind, name: CT.ENEMY_NAMES[i % CT.ENEMY_NAMES.length],
        group: group, x: x, z: z,
        heading: state.rng() * Math.PI * 2,
        hp: kind === 'galleon' ? 160 : kind === 'brig' ? 100 : 60,
        maxHp: kind === 'galleon' ? 160 : kind === 'brig' ? 100 : 60,
        speed: kind === 'sloop' ? 15 : kind === 'galleon' ? 9 : 12,
        behaviour: 'patrol', fireCd: 2 + state.rng() * 3,
        sunk: false, sinkT: 0, ghost: false,
      });
    }
  };

  CT.spawnGhostShip = function (state, scene) {
    var a = state.rng() * Math.PI * 2;
    var x = state.ship.x + Math.sin(a) * 320;
    var z = state.ship.z + Math.cos(a) * 320;
    var group = CT.buildShip('ghost');
    group.position.set(x, 0, z);
    scene.add(group);
    var ghost = {
      id: 99, kind: 'ghost', name: 'Kapal Hantu “Widow’s Wail”',
      group: group, x: x, z: z,
      heading: Math.atan2(state.ship.x - x, state.ship.z - z),
      hp: 200, maxHp: 200, speed: 17,
      behaviour: 'chase', fireCd: 3, sunk: false, sinkT: 0, ghost: true,
    };
    state.enemies.push(ghost);
    state.ghostEvent.active = true;
    state.ghostEvent.t = 0;
    CT.setMessage(state, 'KAPAL HANTU MUNCUL DARI KABUT! Tenggelamkan untuk harta besar!', 6);
    return ghost;
  };

  CT.updateEnemies = function (state, scene, dt) {
    var ship = state.ship;
    var stormK = state.storm.active ? state.storm.strength : 0;
    for (var i = 0; i < state.enemies.length; i++) {
      var en = state.enemies[i];
      if (en.sunk) {
        en.sinkT += dt;
        en.group.position.y -= dt * 2.2;
        en.group.rotation.z += dt * 0.25;
        if (en.sinkT > 4) {
          scene.remove(en.group);
          state.enemies.splice(i, 1);
          i--;
        }
        continue;
      }
      var dx = ship.x - en.x, dz = ship.z - en.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var toPlayer = Math.atan2(dx, dz);

      // behaviour: chase when near, flee when crippled, else patrol
      if (en.hp < en.maxHp * 0.3 && !en.ghost) en.behaviour = 'flee';
      else if (dist < 420) en.behaviour = 'chase';
      else if (en.behaviour !== 'patrol' && dist > 600) en.behaviour = 'patrol';

      var wantHeading = en.heading;
      if (en.behaviour === 'chase') wantHeading = toPlayer;
      else if (en.behaviour === 'flee') wantHeading = toPlayer + Math.PI;
      else wantHeading = en.heading + Math.sin(state.time * 0.1 + en.id) * 0.25 * dt * 10;
      var dh = CT.angleDiff(en.heading, wantHeading);
      en.heading += CT.clamp(dh, -0.5 * dt, 0.5 * dt);

      var sp = en.speed * (0.7 + stormK * 0.3);
      en.x += Math.sin(en.heading) * sp * dt;
      en.z += Math.cos(en.heading) * sp * dt;
      // keep inside the charted sea
      var lim = CFG.worldSize / 2 - 60;
      en.x = CT.clamp(en.x, -lim, lim);
      en.z = CT.clamp(en.z, -lim, lim);

      en.group.position.x = en.x;
      en.group.position.z = en.z;
      en.group.rotation.y = en.heading;
      CT.bobShip(en.group, state.time + en.id * 2, stormK, 0.4);

      // enemy fires when in range and roughly broadside to the player
      en.fireCd -= dt;
      var broadside = Math.abs(Math.sin(CT.angleDiff(en.heading, toPlayer)));
      if (en.fireCd <= 0 && dist < CFG.cannonRange * 0.85 && broadside > 0.45) {
        en.fireCd = 3.5 + state.rng() * 2.5;
        CT.fireEnemyCannon(state, scene, en);
      }
    }

    // ghost event timer: the ghost ship fades away after 90s if not sunk
    if (state.ghostEvent.active) {
      state.ghostEvent.t += dt;
      if (state.ghostEvent.t > 90) {
        state.ghostEvent.active = false;
        for (var g = 0; g < state.enemies.length; g++) {
          if (state.enemies[g].ghost && !state.enemies[g].sunk) {
            state.enemies[g].sunk = true;
            state.enemies[g].sinkT = 3.9;
          }
        }
        CT.setMessage(state, 'Kapal hantu lenyap ke dalam kabut...', 4);
      }
    }
  };

  // Treasure chests floating in the sea: sail over one to collect.
  CT.spawnTreasures = function (state, scene) {
    for (var i = 0; i < CFG.treasureCount; i++) {
      var a = state.rng() * Math.PI * 2;
      var d = 260 + state.rng() * 700;
      var x = Math.sin(a) * d, z = Math.cos(a) * d;
      var chest = new THREE.Group();
      var box = new THREE.Mesh(new THREE.BoxGeometry(4, 2.4, 2.6),
        new THREE.MeshPhongMaterial({ color: 0x6b3d16, flatShading: true }));
      box.position.y = 1.2; box.castShadow = true;
      chest.add(box);
      var lid = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1, 2.8),
        new THREE.MeshPhongMaterial({ color: 0xd9a441, flatShading: true }));
      lid.position.y = 2.8;
      chest.add(lid);
      var glow = new THREE.PointLight(0xffd24d, 1.6, 50);
      glow.position.y = 4;
      chest.add(glow);
      // bobbing marker ring so chests are findable on the chart
      var ring = new THREE.Mesh(new THREE.RingGeometry(6, 7.5, 20),
        new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.8;
      chest.add(ring);
      chest.position.set(x, 0, z);
      scene.add(chest);
      state.treasureChests.push({ group: chest, x: x, z: z, taken: false });
    }
  };

  CT.updateTreasures = function (state, scene, dt) {
    var ship = state.ship;
    state.treasureChests.forEach(function (t) {
      if (t.taken) return;
      t.group.position.y = Math.sin(state.time * 1.4 + t.x) * 0.6 + 0.6;
      t.group.rotation.y += dt * 0.4;
      var dx = ship.x - t.x, dz = ship.z - t.z;
      if (dx * dx + dz * dz < 16 * 16) {
        t.taken = true;
        scene.remove(t.group);
        var loot = 60 + Math.floor(state.rng() * 90);
        CT.addGold(state, loot);
        state.treasures += 1;
        state.ship.score += 100;
        CT.setMessage(state, 'PETI HARTA KARUN! +' + loot + ' emas  (+100 skor)', 4);
        CT.checkMissions(state);
        CT.audioCoin();
      }
    });
  };
})();
