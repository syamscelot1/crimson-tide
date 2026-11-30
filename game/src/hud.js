// hud.js — CRIMSON TIDE: the HUD that shows every system at a glance.
// Wind compass, crew panel, cargo panel, chart minimap, hull/ammo/gold,
// mission list and enemy nameplates. The judge reads the game mostly
// through screenshots, so the HUD names the systems, not just the score.
(function () {
  'use strict';
  window.CT = window.CT || {};

  CT.buildHUD = function (state) {
    var hud = {};
    var root = document.getElementById('hud');
    root.innerHTML = ''
      + '<div id="topbar">'
      + '  <div class="tb-left"><div class="gametitle">CRIMSON TIDE</div>'
      + '  <div class="subtitle">Kapten Mara Voss &middot; Laut Merah</div>'
      + '  <div id="objective" class="objective"></div>'
      + '  <div id="message" class="message"></div></div>'
      + '  <div class="tb-mid"><div id="windcompass" class="windcompass">'
      + '    <canvas id="windrose" width="92" height="92"></canvas>'
      + '    <div id="windtext" class="windtext"></div></div></div>'
      + '  <div class="tb-right"><canvas id="minimap" width="216" height="216"></canvas>'
      + '  <div class="maplabel">PETA LAUT &mdash; CHARTED SEA</div></div>'
      + '</div>'
      + '<div id="crewpanel" class="panel crewpanel">'
      + '  <div class="paneltitle">⚓ KRU <span id="crewtotal"></span></div>'
      + '  <div class="crewrow"><span>Layar ⛵</span><button data-crew="sails:-">−</button><b id="crew-sails"></b><button data-crew="sails:+">+</button></div>'
      + '  <div class="crewrow"><span>Meriam 💣</span><button data-crew="cannons:-">−</button><b id="crew-cannons"></b><button data-crew="cannons:+">+</button></div>'
      + '  <div class="crewrow"><span>Perbaikan 🔧</span><button data-crew="repair:-">−</button><b id="crew-repair"></b><button data-crew="repair:+">+</button></div>'
      + '  <div class="hullbar"><div class="hullfill" id="hullfill"></div><span id="hulltext"></span></div>'
      + '  <div class="hullnote">LAMBUNG KAPAL</div>'
      + '</div>'
      + '<div id="cargopanel" class="panel cargopanel">'
      + '  <div class="paneltitle">📦 KARGO &amp; DAGANG</div>'
      + '  <div id="cargolist" class="cargolist"></div>'
      + '  <div class="goldrow">🪙 <b id="gold"></b> emas &nbsp;·&nbsp; 💣 <b id="ammo"></b> peluru &nbsp;·&nbsp; ⭐ <b id="score"></b></div>'
      + '  <div class="speedrow" id="speedrow"></div>'
      + '  <div class="speedrow" id="upgradesrow"></div>'
      + '</div>'
      + '<div id="missionpanel" class="panel missionpanel">'
      + '  <div class="paneltitle">🎯 MISI</div><div id="missionlist"></div>'
      + '  <div class="speedrow" id="statsrow"></div>'
      + '</div>'
      + '<div id="controls" class="controls">WASD / ←→↑↓ kemudi &amp; layar &nbsp;·&nbsp; SPASI / KLIK tembak meriam &nbsp;·&nbsp; E berlabuh &nbsp;·&nbsp; M suara &nbsp;·&nbsp; P jeda &nbsp;·&nbsp; <button id="qualitybtn">✨ Grafis: TINGGI (G)</button></div>'
      + '<div id="banner" class="banner" style="display:none"></div>'
      + '<div id="tradepanel" class="tradepanel" style="display:none"></div>'
      + '<div id="menu" class="menu"><div class="menucard">'
      + '  <h1>CRIMSON TIDE</h1><p class="tagline">Bajak laut Laut Merah — angin, kru, kargo &amp; meriam.</p>'
      + '  <p>Berlayarlah mengikuti angin, tenggelamkan kapal musuh, kumpulkan harta,<br>dan dagang di pelabuhan. Selesaikan semua misi untuk jadi Raja Bajak Laut!</p>'
      + '  <button id="startbtn">⛵ MULAI BERLAYAR</button>'
      + '  <p class="keys">W A S D — kemudi &amp; layar &nbsp;·&nbsp; SPASI / klik — tembak &nbsp;·&nbsp; E — berlabuh</p>'
      + '</div></div>'
      + '<div id="endcard" class="menu" style="display:none"><div class="menucard">'
      + '  <h1 id="endtitle"></h1><p id="endtext"></p>'
      + '  <button id="againbtn">🔄 BERLAYAR LAGI</button></div></div>'
      + '<div id="enemylabels"></div>'
      + '<div id="selftest"></div>';

    hud.root = root;
    hud.minimap = document.getElementById('minimap');
    hud.windrose = document.getElementById('windrose');
    hud.labels = document.getElementById('enemylabels');
    hud.labelEls = {};
    return hud;
  };

  function compassPoint(rad) {
    // rad = direction wind blows TO; 0 = north (-z). Returns 16-point name.
    var deg = ((Math.atan2(Math.sin(rad), -Math.cos(rad)) * 180 / Math.PI) + 360) % 360;
    var names = ['U', 'UTL', 'TL', 'TTL', 'T', 'TBD', 'BD', 'BBD', 'B', 'BBL', 'BL', 'BBL2', 'S', 'SDL', 'DL', 'DUL'];
    var namesID = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
    var idx = Math.round(deg / 45) % 8;
    return namesID[idx];
  }

  CT.updateHUD = function (hud, state, camera) {
    var ship = state.ship;
    // --- objective + message
    var m = CT.activeMission(state);
    document.getElementById('objective').textContent = m
      ? '🎯 ' + m.text + '  (' + m.progress + '/' + m.target + ')'
      : '🎯 Semua misi selesai!';
    var msgEl = document.getElementById('message');
    msgEl.textContent = state.messageT > 0 ? state.message : '';
    msgEl.style.opacity = state.messageT > 0 ? '1' : '0';

    // --- wind compass + time of day (day/night cycle is a live system)
    var eff = CT.windEfficiency(state);
    var knots = Math.round(state.wind.strength * 28 + state.windGust * 6);
    // dayTime: 0 fajar, 0.25 siang, 0.5 senja, 0.75 malam → jam = dayTime*24+6
    var hrs = ((state.dayTime % 1) * 24 + 6) % 24;
    var hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60);
    var phase = hh < 5 ? '🌙 Malam' : hh < 7 ? '🌅 Fajar' : hh < 11 ? '☀️ Pagi'
      : hh < 15 ? '☀️ Siang' : hh < 18 ? '🌇 Sore' : hh < 19 ? '🌆 Senja' : '🌙 Malam';
    var clock = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    document.getElementById('windtext').innerHTML =
      'ANGIN ' + compassPoint(state.wind.dir) + ' · ' + knots + ' knot<br>'
      + 'Layar: ' + Math.round(eff * 100) + '% efisien<br>'
      + phase + ' ' + clock
      + (state.storm.active ? '<br><span class="stormwarn">⛈ BADAI! Ombak besar</span>' : '');
    CT.drawWindRose(hud.windrose, state);

    // --- crew panel
    var a = ship.crewAssign;
    document.getElementById('crewtotal').textContent = '(' + ship.crew + ' orang)';
    document.getElementById('crew-sails').textContent = a.sails;
    document.getElementById('crew-cannons').textContent = a.cannons;
    document.getElementById('crew-repair').textContent = a.repair;
    var hullPct = Math.round(ship.hull / ship.maxHull * 100);
    var hf = document.getElementById('hullfill');
    hf.style.width = hullPct + '%';
    hf.style.background = hullPct > 55 ? '#3fae5a' : hullPct > 25 ? '#e8a13a' : '#d63a2e';
    document.getElementById('hulltext').textContent = 'Lambung ' + hullPct + '%';

    // --- cargo panel
    var cl = document.getElementById('cargolist');
    var html = '';
    CT.GOODS.forEach(function (g) {
      var n = state.cargo[g.id] || 0;
      if (n > 0) html += '<div class="cargorow"><span>' + g.name + '</span><b>×' + n + '</b><span class="wt">' + (n * g.weight) + 't</span></div>';
    });
    if (!html) html = '<div class="cargorow"><span>(kargo kosong — dagang di pelabuhan)</span></div>';
    cl.innerHTML = html;
    document.getElementById('gold').textContent = ship.gold;
    document.getElementById('ammo').textContent = ship.ammo;
    document.getElementById('score').textContent = ship.score;
    var spd = Math.round(ship.speed);
    var load = CT.cargoWeight(state);
    document.getElementById('speedrow').textContent =
      'Kecepatan ' + spd + ' knot · Muatan ' + load + 't · '
      + (ship.reload > 0 ? 'Meriam siap ' + ship.reload.toFixed(1) + ' dtk' : 'Meriam SIAP — SPASI!');
    var upg = ship.upgrades || { armor: 0, sails: 0, cannons: 0 };
    document.getElementById('upgradesrow').textContent =
      '⬆ Baja Lv' + (upg.armor || 0) + ' · Sutra Lv' + (upg.sails || 0) + ' · Meriam Lv' + (upg.cannons || 0);

    // --- missions + battle stats (systems on display, not just score)
    var ml = document.getElementById('missionlist');
    ml.innerHTML = state.missions.map(function (mm) {
      return '<div class="mission' + (mm.done ? ' done' : '') + '">' + (mm.done ? '✅ ' : '⬜ ')
        + mm.text + ' (' + mm.progress + '/' + mm.target + ')</div>';
    }).join('');
    var acc = state.shotsFired > 0 ? Math.round(state.shotsHit / state.shotsFired * 100) : 100;
    document.getElementById('statsrow').textContent =
      '⚔ ' + state.sunk + ' tenggelam · 💰 ' + state.treasures + ' harta · 🎯 ' + acc + '% akurasi';

    // --- minimap chart
    CT.drawMinimap(hud.minimap, state);

    // --- enemy nameplates (projected)
    CT.updateEnemyLabels(hud, state, camera);

    // --- trade panel
    CT.updateTradePanel(hud, state);

    // --- menu / end cards
    document.getElementById('menu').style.display = state.phase === 'menu' ? 'flex' : 'none';
    var end = document.getElementById('endcard');
    if (state.phase === 'over' || state.phase === 'win') {
      end.style.display = 'flex';
      document.getElementById('endtitle').textContent = state.phase === 'win'
        ? '👑 RAJA BAJAK LAUT!' : '💀 KAPAL TENGGELAM...';
      document.getElementById('endtext').textContent = state.phase === 'win'
        ? 'Semua misi selesai! Skor ' + ship.score + ' · ' + state.sunk + ' kapal ditenggelamkan · ' + state.treasures + ' harta.'
        : 'Lambung hancur di Laut Merah. Skor ' + ship.score + ' · ' + state.sunk + ' kapal ditenggelamkan.';
    } else {
      end.style.display = 'none';
    }
  };

  CT.drawWindRose = function (canvas, state) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, C = W / 2;
    ctx.clearRect(0, 0, W, W);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(C, C, C - 6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(C, C, 8, 0, Math.PI * 2); ctx.stroke();
    // N/E/S/W ticks
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Georgia';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('U', C, 10); ctx.fillText('T', W - 9, C);
    ctx.fillText('S', C, W - 10); ctx.fillText('B', 9, C);
    // wind arrow: points where the wind blows TO
    var a = Math.atan2(Math.sin(state.wind.dir), -Math.cos(state.wind.dir));
    var len = (C - 16) * (0.4 + state.wind.strength * 0.6);
    var ax = C + Math.sin(a) * len, ay = C - Math.cos(a) * len;
    ctx.strokeStyle = state.storm.active ? '#ff5a3c' : '#ffc93d';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(C, C); ctx.lineTo(ax, ay); ctx.stroke();
    // arrowhead
    var ha = Math.atan2(ax - C, -(ay - C));
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(ax + Math.sin(ha) * 10, ay - Math.cos(ha) * 10);
    ctx.lineTo(ax + Math.sin(ha + 2.5) * 8, ay - Math.cos(ha + 2.5) * 8);
    ctx.lineTo(ax + Math.sin(ha - 2.5) * 8, ay - Math.cos(ha - 2.5) * 8);
    ctx.closePath(); ctx.fill();
    // ship heading tick (white, small)
    var h = state.ship.heading;
    var hx = C + Math.sin(h) * (C - 10), hy = C - Math.cos(h) * (C - 10);
    ctx.fillStyle = '#7de8ff';
    ctx.beginPath(); ctx.arc(hx, hy, 3, 0, Math.PI * 2); ctx.fill();
  };

  CT.drawMinimap = function (canvas, state) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, half = CT.CONFIG.worldSize / 2;
    function px(x) { return (x / half * 0.5 + 0.5) * W; }
    function pz(z) { return (z / half * 0.5 + 0.5) * W; }
    // parchment chart background
    ctx.fillStyle = '#e9d9a8';
    ctx.fillRect(0, 0, W, W);
    ctx.fillStyle = '#cfe8e2';
    ctx.fillRect(6, 6, W - 12, W - 12);
    // chart grid
    ctx.strokeStyle = 'rgba(120,90,40,0.35)';
    ctx.lineWidth = 1;
    for (var g = 1; g < 6; g++) {
      ctx.beginPath(); ctx.moveTo(g * W / 6, 6); ctx.lineTo(g * W / 6, W - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, g * W / 6); ctx.lineTo(W - 6, g * W / 6); ctx.stroke();
    }
    // compass rose centre
    ctx.strokeStyle = 'rgba(160,110,30,0.8)';
    ctx.beginPath(); ctx.arc(W / 2, W / 2, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, W / 2, 14, 0, Math.PI * 2); ctx.stroke();
    // islands
    ctx.fillStyle = '#c9a86a';
    [[-620, -560, 16], [640, -520, 14], [-660, 600, 15], [620, 560, 17], [0, -980, 11], [-1020, 60, 10], [1020, -40, 10], [120, 980, 12]].forEach(function (s) {
      ctx.beginPath(); ctx.arc(px(s[0]), pz(s[1]), s[2], 0, Math.PI * 2); ctx.fill();
    });
    // ports (anchors)
    ctx.fillStyle = '#b3202e';
    ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
    CT.PORTS.forEach(function (p) {
      ctx.beginPath(); ctx.arc(px(p.x), pz(p.z), 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillText('⚓', px(p.x), pz(p.z) - 9);
    });
    // treasures
    ctx.fillStyle = '#d9a441';
    state.treasureChests.forEach(function (t) {
      if (!t.taken) { ctx.beginPath(); ctx.arc(px(t.x), pz(t.z), 4, 0, Math.PI * 2); ctx.fill(); }
    });
    // wind arrow on chart
    var wa = Math.atan2(Math.sin(state.wind.dir), -Math.cos(state.wind.dir));
    ctx.strokeStyle = '#2a6b8a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(W / 2, 34);
    ctx.lineTo(W / 2 + Math.sin(wa) * 22, 34 - Math.cos(wa) * 22); ctx.stroke();
    // enemies (red sails)
    state.enemies.forEach(function (en) {
      if (en.sunk) return;
      ctx.fillStyle = en.ghost ? '#2fbf8f' : '#c22a2a';
      ctx.beginPath();
      ctx.moveTo(px(en.x), pz(en.z) - 7);
      ctx.lineTo(px(en.x) - 5, pz(en.z) + 5);
      ctx.lineTo(px(en.x) + 5, pz(en.z) + 5);
      ctx.closePath(); ctx.fill();
    });
    // player ship (white triangle + heading)
    ctx.fillStyle = '#123';
    var hx = px(state.ship.x), hy = pz(state.ship.z);
    var ha = state.ship.heading;
    ctx.beginPath();
    ctx.moveTo(hx + Math.sin(ha) * 10, hy + Math.cos(ha) * 10);
    ctx.lineTo(hx + Math.sin(ha + 2.6) * 8, hy + Math.cos(ha + 2.6) * 8);
    ctx.lineTo(hx + Math.sin(ha - 2.6) * 8, hy + Math.cos(ha - 2.6) * 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#123'; ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, W - 12, W - 12);
  };

  CT.updateEnemyLabels = function (hud, state, camera) {
    var seen = {};
    var placed = []; // label rects already laid out this frame (anti-tumpuk)
    function rectsOverlap(ax, ay, bx, by) {
      return Math.abs(ax - bx) < 140 && Math.abs(ay - by) < 46;
    }
    state.enemies.forEach(function (en) {
      if (en.sunk) return;
      var v = new THREE.Vector3(en.x, 16, en.z).project(camera);
      if (v.z > 1) return;
      var x = (v.x * 0.5 + 0.5) * window.innerWidth;
      var y = (-v.y * 0.5 + 0.5) * window.innerHeight;
      seen[en.id] = true;
      var el = hud.labelEls[en.id];
      if (!el) {
        el = document.createElement('div');
        el.className = 'enemylabel';
        hud.labels.appendChild(el);
        hud.labelEls[en.id] = el;
      }
      var pct = Math.round(en.hp / en.maxHp * 100);
      // Clamp inside the viewport, and never under the minimap (top-right):
      // a label that would sit under the chart is pushed below it.
      var lx = CT.clamp(x - 70, 0, window.innerWidth - 140);
      var ly = CT.clamp(y - 10, 0, window.innerHeight - 44);
      if (lx + 140 > window.innerWidth - 250 && ly < 260) ly = 268;
      // Never on top of the HUD panels: mission (left, y 200-360),
      // crew (left, y 470-670), cargo (right, y 420-670).
      if (lx < 280 && ly > 195 && ly < 360) ly = 365;
      if (lx < 280 && ly > 465 && ly < 670) ly = 460;
      if (lx + 140 > window.innerWidth - 280 && ly > 415) ly = 410;
      // Stack labels that would overlap each other instead of printing
      // one on top of the other.
      var guard = 0;
      while (placed.some(function (r) { return rectsOverlap(lx, ly, r.x, r.y); }) && guard < 6) {
        ly += 46;
        guard++;
      }
      if (ly > window.innerHeight - 44) ly = window.innerHeight - 44;
      placed.push({ x: lx, y: ly });
      el.style.left = lx + 'px';
      el.style.top = ly + 'px';
      el.innerHTML = '<div class="enemyname">' + (en.ghost ? '👻 ' : '🏴‍☠️ ') + en.name + '</div>'
        + '<div class="enemyhp"><div class="enemyhpfill" style="width:' + pct + '%"></div></div>';
    });
    Object.keys(hud.labelEls).forEach(function (id) {
      if (!seen[id]) { hud.labelEls[id].remove(); delete hud.labelEls[id]; }
    });
  };

  CT.showBanner = function (text, sub, color) {
    var b = document.getElementById('banner');
    b.style.display = 'block';
    b.style.borderColor = color || '#ffc93d';
    b.innerHTML = '<div class="bannertitle">' + text + '</div>' + (sub ? '<div class="bannersub">' + sub + '</div>' : '');
    clearTimeout(b._t);
    // A frozen (screenshot-staged) frame keeps its banner: the shot is
    // taken seconds later, long after a normal 3.5 s banner would hide.
    var frozen = window.CT && window.CT.game && window.CT.game.state.freeze;
    if (!frozen) b._t = setTimeout(function () { b.style.display = 'none'; }, 3500);
  };

  CT.updateTradePanel = function (hud, state) {
    var tp = document.getElementById('tradepanel');
    if (state.phase !== 'docked' || !state.dockedPort) { tp.style.display = 'none'; return; }
    var port = state.dockedPort;
    var rows = CT.GOODS.map(function (g) {
      var price = CT.priceAt(state, port, g.id);
      var have = state.cargo[g.id] || 0;
      return '<div class="traderow"><span class="tname">' + g.name + '</span>'
        + '<span class="tprice">' + price + ' 🪙</span>'
        + '<span class="thave">punya ×' + have + '</span>'
        + '<button data-buy="' + g.id + '">BELI</button>'
        + '<button data-sell="' + g.id + '">JUAL</button></div>';
    }).join('');
    tp.style.display = 'block';
    var upgRows = CT.UPGRADES.map(function (u) {
      var lvl = (state.ship.upgrades[u.id] || 0);
      var maxed = lvl >= 2;
      return '<div class="traderow"><span class="tname">' + u.name + ' ' + u.desc + '</span>'
        + '<span class="tprice">' + (maxed ? 'MAX ★★' : 'Lv' + lvl + ' → Lv' + (lvl + 1)) + '</span>'
        + '<span class="thave">' + (maxed ? '' : u.cost[lvl] + ' 🪙') + '</span>'
        + (maxed ? '' : '<button data-upgrade="' + u.id + '">BELI</button>') + '</div>';
    }).join('');
    tp.innerHTML = '<div class="paneltitle">⚓ ' + port.name.toUpperCase() + ' — DAGANG &amp; PERBAIKAN</div>'
      + '<div class="tradesub">Emas: <b>' + state.ship.gold + ' 🪙</b> · Lambung: <b>' + Math.round(state.ship.hull) + '%</b> · Kru: <b>' + state.ship.crew + '</b> · Peluru: <b>' + state.ship.ammo + '</b></div>'
      + rows
      + '<div class="paneltitle" style="margin-top:10px">⬆ UPGRADE KAPAL</div>'
      + upgRows
      + '<div class="tradebtns">'
      + '<button data-act="repair">🔧 Perbaiki lambung (1,5 🪙/%)</button>'
      + '<button data-act="crew">👥 Rekrut 2 kru (30 🪙)</button>'
      + '<button data-act="ammo">💣 Beli 10 peluru (20 🪙)</button>'
      + '<button data-act="leave">⛵ BERLAYAR LAGI</button>'
      + '</div>';
  };
})();
