// state.js — CRIMSON TIDE: the single game state.
// Wind, crew, cargo, hull, ammo, gold, score, missions, weather, time of day.
// Every system the HUD shows reads from here, so the screenshots always
// show the same numbers the simulation actually uses.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG;

  CT.newState = function (seed) {
    var rng = CT.mulberry32(seed || 20261130);
    return {
      seed: seed || 20261130,
      rng: rng,
      time: 0,                 // seconds since start
      dayTime: 0.32,           // 0..1 across the day (0.32 = late morning)
      phase: 'menu',           // menu | sail | docked | over | win
      paused: false,
      freeze: false,           // screenshot staging freezes the sim
      // --- wind: direction (rad, where the wind blows TO) + strength 0..1
      wind: { dir: -Math.PI * 0.75, strength: 0.62 },
      windGust: 0,
      storm: { active: false, t: 0, strength: 0 },
      // --- the player ship
      ship: {
        x: 0, z: 120, heading: -Math.PI / 2, speed: 0,
        sail: 1,               // 0 furled .. 1 full sail
        helm: 0,               // -1 port .. +1 starboard
        hull: CFG.startHull, maxHull: 100,
        crew: CFG.startCrew,
        crewAssign: { sails: 6, cannons: 5, repair: 3 },
        ammo: CFG.startAmmo,
        reload: 0,             // seconds until cannons ready
        gold: CFG.startGold,
        score: 0,
        upgrades: { armor: 0, sails: 0, cannons: 0 }, // ship upgrades, Lv 0..2
      },
      cargo: { rum: 4, spice: 2, silk: 0, gold: 0, timber: 6 },
      // --- objectives / missions
      missions: CT.MISSIONS.map(function (m) {
        return { id: m.id, text: m.text, target: m.target, kind: m.kind, progress: 0, done: false };
      }),
      sunk: 0,
      treasures: 0,
      delivered: 0,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      // --- world actors (filled by main.js)
      enemies: [],
      treasureChests: [],
      cannonballs: [],
      splashes: [],
      dockedPort: null,
      tradeOpen: false,
      message: '',
      messageT: 0,
      ghostEvent: { active: false, t: 0 },
      stats: { distance: 0, battles: 0 },
    };
  };

  // Wind efficiency: sailing with the wind is fast, into it is slow.
  // Returns 0.15 .. 1.15 — the number the HUD wind compass shows.
  CT.windEfficiency = function (state) {
    var ship = state.ship;
    var rel = Math.abs(CT.angleDiff(ship.heading, state.wind.dir));
    var base = Math.cos(rel) * 0.5 + 0.5;      // 1 with wind, 0 against it
    var eff = 0.15 + base * 0.85;
    eff *= 0.55 + state.wind.strength * 0.75;  // stronger wind, faster ship
    if (state.storm.active) eff *= 1.25;       // storm gusts push hard
    return CT.clamp(eff, 0.1, 1.3);
  };

  // Cargo weight slows the ship; crew on sails speeds it; damage slows it.
  // Silk sails (upgrade) add speed on top.
  CT.speedFactor = function (state) {
    var weight = 0;
    CT.GOODS.forEach(function (g) {
      weight += (state.cargo[g.id] || 0) * g.weight;
    });
    var loadPenalty = CT.clamp(1 - weight * 0.012, 0.55, 1);
    var sailCrew = state.ship.crewAssign.sails / Math.max(1, state.ship.crew);
    var crewBonus = 0.75 + sailCrew * 0.5;
    var hullFactor = 0.6 + (state.ship.hull / state.ship.maxHull) * 0.4;
    var upg = state.ship.upgrades || { sails: 0 };
    return loadPenalty * crewBonus * hullFactor * (1 + 0.08 * (upg.sails || 0));
  };

  CT.cargoWeight = function (state) {
    var w = 0;
    CT.GOODS.forEach(function (g) { w += (state.cargo[g.id] || 0) * g.weight; });
    return w;
  };

  CT.cargoCount = function (state) {
    var n = 0;
    CT.GOODS.forEach(function (g) { n += state.cargo[g.id] || 0; });
    return n;
  };

  // Cannon reload time shortens with more crew on the guns — and with
  // heavy-cannon upgrades (each level -12%).
  CT.reloadTime = function (state) {
    var gunners = state.ship.crewAssign.cannons;
    var upg = state.ship.upgrades || { cannons: 0 };
    return Math.max(0.9, CFG.cannonReloadSec * (6 / Math.max(2, gunners)) * (1 - 0.12 * (upg.cannons || 0)));
  };

  // Repair crew slowly mends the hull while sailing.
  CT.repairRate = function (state) {
    return state.ship.crewAssign.repair * 0.35; // hull per second
  };

  CT.setMessage = function (state, text, seconds) {
    state.message = text;
    state.messageT = seconds || 4;
  };

  CT.activeMission = function (state) {
    for (var i = 0; i < state.missions.length; i++) {
      if (!state.missions[i].done) return state.missions[i];
    }
    return null;
  };

  CT.addGold = function (state, n) {
    state.ship.gold += n;
    state.ship.score += Math.max(0, n);
    CT.checkMissions(state);
  };

  CT.checkMissions = function (state) {
    state.missions.forEach(function (m) {
      if (m.done) return;
      var p = m.kind === 'sink' ? state.sunk
        : m.kind === 'gold' ? state.ship.gold
        : m.kind === 'deliver' ? state.delivered
        : state.treasures;
      m.progress = Math.min(m.target, p);
      if (p >= m.target) {
        m.done = true;
        state.ship.score += 250;
        CT.setMessage(state, 'MISI SELESAI: ' + m.text + '  (+250 skor)', 5);
      }
    });
    if (state.missions.every(function (m) { return m.done; }) && state.phase !== 'win') {
      state.phase = 'win';
      CT.setMessage(state, 'LEGENDARIS! Semua misi selesai — kau Raja Bajak Laut!', 8);
    }
  };
})();
