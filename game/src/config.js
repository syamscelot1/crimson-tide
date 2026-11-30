// config.js — CRIMSON TIDE: constants, palette, names, balance.
// Original pirate game. All names, art and music are original creations.
(function () {
  'use strict';
  window.CT = window.CT || {};

  CT.CONFIG = {
    title: 'CRIMSON TIDE',
    subtitle: 'Bajak Laut Laut Merah — Kapten Mara Voss',
    worldSize: 2400,          // playable sea is a square, charted
    seaSegments: 96,          // ocean mesh resolution
    dayLengthSec: 240,        // full day/night cycle
    startGold: 120,
    startCrew: 14,
    maxCrew: 30,
    startHull: 100,
    startAmmo: 40,
    cannonRange: 190,
    cannonReloadSec: 2.2,
    cannonDamage: 14,
    maxSpeed: 26,             // knots-ish units
    turnRate: 0.55,           // rad/s at full helm
    stormChance: 0.22,
    enemyCount: 5,
    portCount: 4,
    treasureCount: 6,
  };

  // Strong original palette: deep teal sea, crimson sails, gold trim.
  CT.PALETTE = {
    seaDeep: 0x14657e,
    seaShallow: 0x1a7a8c,
    seaFoam: 0x9fe8e0,
    skyDawn: 0xff9e57,
    skyDay: 0x7ec8e3,
    skyDusk: 0xe85d3d,
    skyNight: 0x0d1b3e,
    sailCrimson: 0xb3202e,
    sailCream: 0xf2e3c6,
    sailGhost: 0x9fd8c9,
    hullDark: 0x3a2418,
    hullGold: 0xd9a441,
    woodLight: 0x8a5a33,
    cannonArc: 0xffc93d,
    enemySail: 0x7a6fb0,
    portRoof: 0xc65d21,
  };

  CT.GOODS = [
    { id: 'rum', name: 'Rum', base: 8, weight: 1 },
    { id: 'spice', name: 'Rempah', base: 22, weight: 1 },
    { id: 'silk', name: 'Sutra', base: 35, weight: 2 },
    { id: 'gold', name: 'Emas Batangan', base: 60, weight: 3 },
    { id: 'timber', name: 'Kayu Jati', base: 5, weight: 2 },
  ];

  CT.PORTS = [
    { id: 'tortuga', name: 'Pelabuhan Tortuga', x: -780, z: -720, rum: 0.8, spice: 1.4, silk: 1.6, gold: 1.2, timber: 0.7 },
    { id: 'coral', name: 'Teluk Karang', x: 820, z: -680, rum: 1.3, spice: 0.9, silk: 1.1, gold: 1.5, timber: 1.2 },
    { id: 'stormhaven', name: 'Stormhaven', x: -820, z: 760, rum: 1.1, spice: 1.2, silk: 0.8, gold: 0.9, timber: 1.4 },
    { id: 'ember', name: 'Ember Quay', x: 780, z: 720, rum: 1.5, spice: 1.1, silk: 1.3, gold: 0.8, timber: 0.9 },
  ];

  CT.ENEMY_NAMES = [
    'Sloop “Sea Serpent”',
    'Brig “Black Adder”',
    'Galleon “Iron Kraken”',
    'Sloop “Raven’s Beak”',
    'Frigat “Storm Reaper”',
  ];

  CT.MISSIONS = [
    { id: 'm1', text: 'Tenggelamkan 3 kapal musuh', target: 3, kind: 'sink' },
    { id: 'm2', text: 'Kumpulkan 500 emas', target: 500, kind: 'gold' },
    { id: 'm3', text: 'Antar 6 Rempah ke Stormhaven', target: 6, kind: 'deliver' },
    { id: 'm4', text: 'Temukan 2 peti harta karun', target: 2, kind: 'treasure' },
  ];

  // Deterministic RNG (mulberry32) so ?shot= and ?seed= stage identically.
  CT.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  CT.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  CT.lerp = function (a, b, t) { return a + (b - a) * t; };
  CT.angleDiff = function (a, b) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };
})();
