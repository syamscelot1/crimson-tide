// combat.js — CRIMSON TIDE: cannon fire with weight.
// Broadside volleys, arcing cannonballs, splashes, smoke, fire and
// hull damage. Firing uses the cannon arc: balls fly inside the cone
// the water shows, so the arc is a real aiming tool, not decoration.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG;

  CT.fireBroadside = function (state, scene, side) {
    var ship = state.ship;
    if (ship.reload > 0 || ship.ammo <= 0 || state.phase !== 'sail') return false;
    ship.reload = CT.reloadTime(state);
    ship.ammo -= 1;
    state.shotsFired += 1;
    var gunners = Math.max(1, ship.crewAssign.cannons);
    var balls = Math.min(5, 2 + Math.floor(gunners / 2));
    for (var i = 0; i < balls; i++) {
      var spread = (i - (balls - 1) / 2) * 0.09;
      var baseA = ship.heading + side * (Math.PI / 2) + spread;
      var speed = 95 + state.rng() * 15;
      var ball = new THREE.Mesh(
        new THREE.SphereGeometry(1.7, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x2a2a2a })
      );
      ball.position.set(
        ship.x + Math.sin(ship.heading) * (side * 4) + Math.cos(ship.heading) * ((i - 2) * 3),
        4,
        ship.z + Math.cos(ship.heading) * (side * 4) - Math.sin(ship.heading) * ((i - 2) * 3)
      );
      scene.add(ball);
      state.cannonballs.push({
        mesh: ball, vx: Math.sin(baseA) * speed, vz: Math.cos(baseA) * speed,
        vy: 6 + state.rng() * 3, life: 0, fromPlayer: true, damage: CFG.cannonDamage,
      });
    }
    CT.spawnSmoke(scene, state, ship.x, ship.z, side);
    CT.audioCannon();
    return true;
  };

  CT.fireEnemyCannon = function (state, scene, enemy) {
    var toPlayer = Math.atan2(state.ship.x - enemy.x, state.ship.z - enemy.z);
    var ball = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x220000 })
    );
    ball.position.set(enemy.x, 4, enemy.z);
    scene.add(ball);
    var speed = 80 + state.rng() * 10;
    state.cannonballs.push({
      mesh: ball, vx: Math.sin(toPlayer) * speed, vz: Math.cos(toPlayer) * speed,
      vy: 5, life: 0, fromPlayer: false, damage: 10,
    });
    CT.spawnSmoke(scene, state, enemy.x, enemy.z, 1);
  };

  // --- particles ---------------------------------------------------------
  CT.spawnSmoke = function (scene, state, x, z, side) {
    for (var i = 0; i < 10; i++) {
      var p = new THREE.Mesh(
        new THREE.SphereGeometry(1.5 + state.rng() * 2, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.55 })
      );
      p.position.set(x + (state.rng() - 0.5) * 8, 4 + state.rng() * 3, z + (state.rng() - 0.5) * 8);
      scene.add(p);
      state.splashes.push({ mesh: p, vx: (state.rng() - 0.5) * 6, vy: 2 + state.rng() * 3, vz: (state.rng() - 0.5) * 6, life: 0, max: 1.6, grow: 2.2, fade: true });
    }
  };

  CT.spawnSplash = function (scene, state, x, z, big) {
    var n = big ? 12 : 6;
    for (var i = 0; i < n; i++) {
      var p = new THREE.Mesh(
        new THREE.SphereGeometry(0.9 + state.rng() * 1.2, 6, 5),
        new THREE.MeshBasicMaterial({ color: 0xbfeef5, transparent: true, opacity: 0.85 })
      );
      p.position.set(x, 1, z);
      scene.add(p);
      state.splashes.push({ mesh: p, vx: (state.rng() - 0.5) * 14, vy: 8 + state.rng() * 10, vz: (state.rng() - 0.5) * 14, life: 0, max: 1.1, grow: 0.6, fade: true });
    }
  };

  CT.spawnExplosion = function (scene, state, x, z) {
    for (var i = 0; i < 16; i++) {
      var p = new THREE.Mesh(
        new THREE.SphereGeometry(1.2 + state.rng() * 2.4, 6, 5),
        new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0xff7722 : (i % 3 === 1 ? 0xffcc33 : 0x888888), transparent: true, opacity: 0.9 })
      );
      p.position.set(x, 3 + state.rng() * 4, z);
      scene.add(p);
      state.splashes.push({ mesh: p, vx: (state.rng() - 0.5) * 22, vy: 4 + state.rng() * 12, vz: (state.rng() - 0.5) * 22, life: 0, max: 1.4, grow: 1.4, fade: true });
    }
    CT.audioExplosion();
  };

  // --- per-frame ball + particle update ----------------------------------
  CT.updateCombat = function (state, scene, dt) {
    var ship = state.ship;
    if (ship.reload > 0) ship.reload -= dt;

    for (var i = state.cannonballs.length - 1; i >= 0; i--) {
      var b = state.cannonballs[i];
      b.life += dt;
      b.vy -= 22 * dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;
      b.mesh.position.y += b.vy * dt;
      var hit = false;
      if (b.fromPlayer) {
        for (var e = 0; e < state.enemies.length; e++) {
          var en = state.enemies[e];
          if (en.sunk) continue;
          var dx = b.mesh.position.x - en.x, dz = b.mesh.position.z - en.z;
          if (dx * dx + dz * dz < 14 * 14 && b.mesh.position.y < 12) {
            en.hp -= b.damage;
            state.shotsHit += 1;
            CT.spawnExplosion(scene, state, en.x, en.z);
            if (en.hp <= 0) CT.sinkEnemy(state, scene, en);
            hit = true;
            break;
          }
        }
      } else {
        var pdx = b.mesh.position.x - ship.x, pdz = b.mesh.position.z - ship.z;
        if (pdx * pdx + pdz * pdz < 13 * 13 && b.mesh.position.y < 12) {
          ship.hull = Math.max(0, ship.hull - b.damage);
          CT.spawnExplosion(scene, state, ship.x, ship.z);
          CT.setMessage(state, 'KAPAL KENA TEMBAK! Lambung -' + b.damage, 2.5);
          if (ship.hull <= 0) { state.phase = 'over'; }
          hit = true;
        }
      }
      if (hit || b.mesh.position.y <= 0.5 || b.life > 4) {
        if (!hit && b.mesh.position.y <= 0.5) CT.spawnSplash(scene, state, b.mesh.position.x, b.mesh.position.z, false);
        scene.remove(b.mesh);
        state.cannonballs.splice(i, 1);
      }
    }

    for (var s = state.splashes.length - 1; s >= 0; s--) {
      var p = state.splashes[s];
      p.life += dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 18 * dt;
      var k = 1 + p.life * p.grow;
      p.mesh.scale.setScalar(k);
      if (p.fade) p.mesh.material.opacity = Math.max(0, 0.9 * (1 - p.life / p.max));
      if (p.life >= p.max || p.mesh.position.y < 0) {
        scene.remove(p.mesh);
        state.splashes.splice(s, 1);
      }
    }
  };

  CT.sinkEnemy = function (state, scene, enemy) {
    enemy.sunk = true;
    enemy.sinkT = 0;
    state.sunk += 1;
    state.kills += 1;
    var loot = 40 + Math.floor(state.rng() * 60);
    CT.addGold(state, loot);
    state.ship.score += 150;
    CT.setMessage(state, 'MUSUH TENGGELAM! +' + loot + ' emas  (+150 skor)', 4);
    CT.checkMissions(state);
    CT.audioSink();
  };
})();
