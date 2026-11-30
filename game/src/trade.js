// trade.js — CRIMSON TIDE: ports, trading, repair and docking.
// Cargo trades against speed (heavy ship, slow ship); gold buys crew,
// ammo and hull repair. Docking opens the trade panel the HUD shows.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG;

  CT.buildPorts = function (state, scene) {
    state.portMeshes = [];
    CT.PORTS.forEach(function (port) {
      var g = new THREE.Group();
      // jetty: stone pier out into the sea
      var pier = new THREE.Mesh(new THREE.BoxGeometry(16, 2, 60),
        new THREE.MeshPhongMaterial({ color: 0x8a7a66, flatShading: true }));
      pier.position.set(0, 1, 20);
      pier.castShadow = true; pier.receiveShadow = true;
      g.add(pier);
      // harbour buildings: 4 houses with terracotta roofs
      for (var h = 0; h < 4; h++) {
        var hx = -24 + h * 16, hz = -14 - (h % 2) * 14;
        var house = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 10),
          new THREE.MeshPhongMaterial({ color: 0xe8dcc0, flatShading: true }));
        house.position.set(hx, 4, hz);
        house.castShadow = true;
        g.add(house);
        var roof = new THREE.Mesh(new THREE.ConeGeometry(9, 5, 4),
          new THREE.MeshPhongMaterial({ color: CT.PALETTE.portRoof, flatShading: true }));
        roof.position.set(hx, 10.5, hz);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        g.add(roof);
      }
      // lighthouse on a rock
      var rock = new THREE.Mesh(new THREE.ConeGeometry(10, 14, 7),
        new THREE.MeshPhongMaterial({ color: 0x5a5a66, flatShading: true }));
      rock.position.set(34, 5, -18);
      g.add(rock);
      var tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 18, 8),
        new THREE.MeshPhongMaterial({ color: 0xf2e3c6, flatShading: true }));
      tower.position.set(34, 20, -18);
      tower.castShadow = true;
      g.add(tower);
      var lamp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe9a8 }));
      lamp.position.set(34, 30, -18);
      g.add(lamp);
      var light = new THREE.PointLight(0xffe9a8, 2.0, 140);
      light.position.set(34, 30, -18);
      g.add(light);
      // port name banner (canvas sprite, readable from the sea)
      var label = CT.makeTextSprite(port.name, '#fff2cf', 44);
      label.position.set(0, 46, 0);
      label.scale.set(70, 17, 1);
      g.add(label);
      g.position.set(port.x, 0, port.z);
      scene.add(g);
      state.portMeshes.push({ port: port, group: g });
    });
  };

  // Canvas text sprite for port names / floating labels.
  CT.makeTextSprite = function (text, color, size) {
    var canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    var ctx = canvas.getContext('2d');
    ctx.font = 'bold ' + (size || 40) + 'px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 10;
    ctx.fillStyle = color || '#ffffff';
    ctx.fillText(text, 256, 64);
    var tex = new THREE.CanvasTexture(canvas);
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    return spr;
  };

  // Price of a good at a port: base * port multiplier * small daily wobble.
  CT.priceAt = function (state, port, goodId) {
    var good = CT.GOODS.find(function (g) { return g.id === goodId; });
    var mult = port[goodId] || 1;
    var wobble = 0.9 + ((state.seed + goodId.length * 7) % 10) / 50;
    return Math.max(1, Math.round(good.base * mult * wobble));
  };

  CT.nearestPort = function (state) {
    var best = null, bestD = Infinity;
    CT.PORTS.forEach(function (port) {
      var dx = state.ship.x - port.x, dz = state.ship.z - port.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < bestD) { bestD = d; best = port; }
    });
    return { port: best, dist: bestD };
  };

  // Ship upgrades, bought at any port (2 levels each). Armor raises max
  // hull; silk sails raise speed; heavy cannons shorten reload. Pure
  // additions — no existing system is changed or removed.
  CT.UPGRADES = [
    { id: 'armor', name: '🛡 Lambung Baja', desc: '+20 lambung maks', cost: [150, 250] },
    { id: 'sails', name: '⛵ Layar Sutra', desc: '+8% kecepatan', cost: [180, 300] },
    { id: 'cannons', name: '💣 Meriam Berat', desc: '-12% isi ulang', cost: [160, 280] },
  ];

  CT.buyUpgrade = function (state, id) {
    if (state.phase !== 'docked' || !state.dockedPort) return false;
    var upg = CT.UPGRADES.find(function (u) { return u.id === id; });
    if (!upg) return false;
    var lvl = (state.ship.upgrades[id] || 0);
    if (lvl >= 2) return false;
    var cost = upg.cost[lvl];
    if (state.ship.gold < cost) return false;
    state.ship.gold -= cost;
    state.ship.upgrades[id] = lvl + 1;
    if (id === 'armor') {
      state.ship.maxHull += 20;
      state.ship.hull = Math.min(state.ship.maxHull, state.ship.hull + 20);
    }
    CT.setMessage(state, 'UPGRADE: ' + upg.name + ' Lv' + (lvl + 1) + ' terpasang!', 4);
    return true;
  };

  CT.tryDock = function (state) {
    var near = CT.nearestPort(state);
    if (near.dist < 70 && state.phase === 'sail') {
      state.phase = 'docked';
      state.dockedPort = near.port;
      state.tradeOpen = true;
      state.ship.speed = 0;
      CT.setMessage(state, 'BERLABUH di ' + near.port.name + ' — dagang, perbaiki kapal, rekrut kru!', 5);
      return true;
    }
    return false;
  };

  CT.undock = function (state) {
    state.phase = 'sail';
    state.dockedPort = null;
    state.tradeOpen = false;
  };

  CT.buyGood = function (state, goodId, qty) {
    if (state.phase !== 'docked' || !state.dockedPort) return false;
    var price = CT.priceAt(state, state.dockedPort, goodId);
    var cost = price * qty;
    if (state.ship.gold < cost) return false;
    state.ship.gold -= cost;
    state.cargo[goodId] = (state.cargo[goodId] || 0) + qty;
    return true;
  };

  CT.sellGood = function (state, goodId, qty) {
    if (state.phase !== 'docked' || !state.dockedPort) return false;
    var have = state.cargo[goodId] || 0;
    if (have < qty) return false;
    var price = CT.priceAt(state, state.dockedPort, goodId);
    state.cargo[goodId] = have - qty;
    CT.addGold(state, price * qty);
    if (goodId === 'spice' && state.dockedPort.id === 'stormhaven') {
      state.delivered += qty;
      CT.checkMissions(state);
    }
    return true;
  };

  CT.buyCrew = function (state, n) {
    if (state.phase !== 'docked') return false;
    var cost = n * 15;
    if (state.ship.gold < cost || state.ship.crew + n > CFG.maxCrew) return false;
    state.ship.gold -= cost;
    state.ship.crew += n;
    state.ship.crewAssign.sails += n;
    return true;
  };

  CT.buyAmmo = function (state, n) {
    if (state.phase !== 'docked') return false;
    var cost = n * 2;
    if (state.ship.gold < cost) return false;
    state.ship.gold -= cost;
    state.ship.ammo += n;
    return true;
  };

  CT.repairHull = function (state) {
    if (state.phase !== 'docked') return false;
    var missing = state.ship.maxHull - state.ship.hull;
    if (missing <= 0) return false;
    var cost = Math.ceil(missing * 1.5);
    if (state.ship.gold < cost) return false;
    state.ship.gold -= cost;
    state.ship.hull = state.ship.maxHull;
    return true;
  };

  // Reassign one crew member between stations (sails / cannons / repair).
  CT.moveCrew = function (state, from, to) {
    var a = state.ship.crewAssign;
    if ((a[from] || 0) <= 0) return false;
    a[from] -= 1;
    a[to] = (a[to] || 0) + 1;
    return true;
  };
})();
