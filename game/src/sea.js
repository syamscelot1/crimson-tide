// sea.js — CRIMSON TIDE: the charted sea, sky, light and weather.
// A big displaced ocean plane, a gradient sky dome, sun + moon, fog,
// storm clouds, islands and a faint nautical chart grid drawn on the water
// so the sea itself reads as charted.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG, PAL = CT.PALETTE;

  CT.createSea = function (scene, state) {
    var sea = {};
    var size = CFG.worldSize * 1.6;

    // --- ocean: plane with vertex waves, flat-shaded for a stylised look
    var geo = new THREE.PlaneGeometry(size, size, CFG.seaSegments, CFG.seaSegments);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshPhongMaterial({
      color: PAL.seaDeep, specular: 0x88ccdd, shininess: 90,
      flatShading: true,
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
    sea.mesh = mesh;
    sea.basePos = geo.attributes.position.array.slice();
    sea.geo = geo;

    // --- chart grid on the water: faint gold lines + compass rose rings
    var gridMat = new THREE.LineBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0.16 });
    var gridPts = [];
    for (var gx = -1200; gx <= 1200; gx += 200) {
      gridPts.push(new THREE.Vector3(gx, 0.4, -1200), new THREE.Vector3(gx, 0.4, 1200));
      gridPts.push(new THREE.Vector3(-1200, 0.4, gx), new THREE.Vector3(1200, 0.4, gx));
    }
    var gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts);
    sea.grid = new THREE.LineSegments(gridGeo, gridMat);
    scene.add(sea.grid);

    // compass rose: concentric rings + 8 spokes at the chart centre
    var rosePts = [];
    [140, 260, 400].forEach(function (r) {
      for (var a = 0; a < 48; a++) {
        var t0 = (a / 48) * Math.PI * 2, t1 = ((a + 1) / 48) * Math.PI * 2;
        rosePts.push(new THREE.Vector3(Math.cos(t0) * r, 0.5, Math.sin(t0) * r));
        rosePts.push(new THREE.Vector3(Math.cos(t1) * r, 0.5, Math.sin(t1) * r));
      }
    });
    for (var s = 0; s < 8; s++) {
      var sa = (s / 8) * Math.PI * 2;
      rosePts.push(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(Math.cos(sa) * 400, 0.5, Math.sin(sa) * 400));
    }
    var roseGeo = new THREE.BufferGeometry().setFromPoints(rosePts);
    sea.rose = new THREE.LineSegments(roseGeo, new THREE.LineBasicMaterial({ color: 0xffc93d, transparent: true, opacity: 0.35 }));
    scene.add(sea.rose);

    // --- sky dome (big sphere, vertex-coloured gradient, updated per time)
    var skyGeo = new THREE.SphereGeometry(2600, 24, 12);
    var skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false });
    var sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
    sea.sky = sky;
    sea.skyGeo = skyGeo;

    // --- sun + moon billboards (simple glowing discs)
    sea.sun = CT.makeGlowDisc(0xffd27d, 90);
    sea.sun.position.set(900, 700, -1400);
    scene.add(sea.sun);
    sea.moon = CT.makeGlowDisc(0xdfe9ff, 55);
    sea.moon.position.set(-1000, 800, 1200);
    scene.add(sea.moon);

    // --- lights
    sea.sunLight = new THREE.DirectionalLight(0xffe0b0, 2.2);
    sea.sunLight.position.set(400, 500, -300);
    sea.sunLight.castShadow = true;
    sea.sunLight.shadow.mapSize.set(2048, 2048);
    sea.sunLight.shadow.camera.left = -260; sea.sunLight.shadow.camera.right = 260;
    sea.sunLight.shadow.camera.top = 260; sea.sunLight.shadow.camera.bottom = -260;
    sea.sunLight.shadow.camera.far = 2000;
    scene.add(sea.sunLight);
    sea.ambient = new THREE.AmbientLight(0x8fb8cc, 0.85);
    scene.add(sea.ambient);
    sea.hemi = new THREE.HemisphereLight(0x9fd0e8, 0x0b3d4f, 0.7);
    scene.add(sea.hemi);

    // --- storm clouds: dark billboards that gather when a storm brews
    sea.clouds = [];
    for (var c = 0; c < 14; c++) {
      var cl = new THREE.Mesh(
        new THREE.SphereGeometry(60 + state.rng() * 90, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0x2a3348, transparent: true, opacity: 0.0, fog: false })
      );
      cl.scale.y = 0.35;
      cl.position.set((state.rng() - 0.5) * 2600, 260 + state.rng() * 120, (state.rng() - 0.5) * 2600);
      scene.add(cl);
      sea.clouds.push(cl);
    }

    // --- islands: low-poly cones + palm silhouettes, ringed by foam
    sea.islands = [];
    var islandSpots = [
      { x: -620, z: -560, r: 130 }, { x: 640, z: -520, r: 110 },
      { x: -660, z: 600, r: 120 }, { x: 620, z: 560, r: 140 },
      { x: 0, z: -980, r: 90 }, { x: -1020, z: 60, r: 80 },
      { x: 1020, z: -40, r: 85 }, { x: 120, z: 980, r: 95 },
    ];
    islandSpots.forEach(function (spot, i) {
      var g = new THREE.Group();
      var sand = new THREE.Mesh(
        new THREE.ConeGeometry(spot.r, 26, 9),
        new THREE.MeshPhongMaterial({ color: 0xc9a86a, flatShading: true })
      );
      sand.position.y = 4;
      sand.castShadow = true; sand.receiveShadow = true;
      g.add(sand);
      var jungle = new THREE.Mesh(
        new THREE.ConeGeometry(spot.r * 0.55, 34, 7),
        new THREE.MeshPhongMaterial({ color: 0x1e6b34, flatShading: true })
      );
      jungle.position.y = 22;
      jungle.castShadow = true;
      g.add(jungle);
      // palm silhouettes
      for (var p = 0; p < 3; p++) {
        var palm = new THREE.Group();
        var trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(1.2, 2, 22, 5),
          new THREE.MeshPhongMaterial({ color: 0x6b4a2a, flatShading: true })
        );
        trunk.position.y = 11;
        palm.add(trunk);
        for (var f = 0; f < 5; f++) {
          var leaf = new THREE.Mesh(
            new THREE.ConeGeometry(3, 14, 4),
            new THREE.MeshPhongMaterial({ color: 0x2e8b47, flatShading: true })
          );
          var fa = (f / 5) * Math.PI * 2;
          leaf.position.set(Math.cos(fa) * 6, 23, Math.sin(fa) * 6);
          leaf.rotation.z = Math.cos(fa) * 0.9;
          leaf.rotation.x = -Math.sin(fa) * 0.9;
          palm.add(leaf);
        }
        palm.position.set((state.rng() - 0.5) * spot.r, 8, (state.rng() - 0.5) * spot.r);
        g.add(palm);
      }
      // foam ring
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(spot.r * 0.95, spot.r * 1.18, 24),
        new THREE.MeshBasicMaterial({ color: PAL.seaFoam, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.6;
      g.add(ring);
      g.position.set(spot.x, 0, spot.z);
      scene.add(g);
      sea.islands.push({ group: g, x: spot.x, z: spot.z, r: spot.r });
    });

    // --- rain (storm only): line segments falling around the player
    var rainCount = 900;
    var rainPos = new Float32Array(rainCount * 3);
    for (var ri = 0; ri < rainCount; ri++) {
      rainPos[ri * 3] = (state.rng() - 0.5) * 500;
      rainPos[ri * 3 + 1] = state.rng() * 160;
      rainPos[ri * 3 + 2] = (state.rng() - 0.5) * 500;
    }
    var rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    sea.rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
      color: 0xaaccee, size: 1.6, transparent: true, opacity: 0.0, sizeAttenuation: true,
    }));
    scene.add(sea.rain);

    scene.fog = new THREE.Fog(0x9fc8dd, 500, 2400);
    return sea;
  };

  // Small helper: a glowing disc sprite (sun / moon).
  CT.makeGlowDisc = function (color, size) {
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, '#' + color.toString(16).padStart(6, '0'));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(canvas);
    var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
    spr.scale.set(size, size, 1);
    return spr;
  };

  // Per-frame sea + sky update: Gerstner-style waves (two travelling
  // sines + a storm chop + horizontal surge displacement — a wave-shape
  // fake, not a fluid sim), day/night colours, storm + lightning.
  CT.updateSea = function (sea, scene, state, dt) {
    var t = state.time;
    var stormK = state.storm.active ? state.storm.strength : 0;
    var waveAmp = 1.3 + stormK * 5.5 + Math.sin(t * 0.3) * 0.25;
    var flash = state.fxLightning || 0;

    // vertex waves: Gerstner-ish — vertical swell + horizontal surge so
    // crests lean and troughs sharpen in a storm.
    var pos = sea.geo.attributes.position;
    var base = sea.basePos;
    for (var i = 0; i < pos.count; i++) {
      var x = base[i * 3], z = base[i * 3 + 2];
      var y = Math.sin(x * 0.012 + t * 0.9) * waveAmp
        + Math.cos(z * 0.014 - t * 0.7) * waveAmp * 0.8
        + Math.sin((x + z) * 0.02 + t * 1.7) * waveAmp * 0.35 * (0.4 + stormK)
        + Math.sin((x * 0.7 - z * 0.7) * 0.03 - t * 1.3) * waveAmp * 0.3 * stormK;
      pos.setY(i, y);
      // horizontal Gerstner surge (small, keeps the mesh from tearing)
      var sx = Math.cos(x * 0.012 + t * 0.9) * waveAmp * 0.35 * (0.3 + stormK);
      var sz = Math.sin(z * 0.014 - t * 0.7) * waveAmp * 0.35 * (0.3 + stormK);
      pos.setX(i, x + sx);
      pos.setZ(i, z + sz);
    }
    pos.needsUpdate = true;
    sea.geo.computeVertexNormals();

    // day/night: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 night
    var d = state.dayTime % 1;
    var sunH = Math.sin(d * Math.PI * 2); // -1 night .. +1 noon
    var top = new THREE.Color(), bot = new THREE.Color();
    if (sunH > 0.25) { top.set(PAL.skyDay); bot.set(0xcfeef5); }
    else if (sunH > -0.05) { top.set(PAL.skyDawn); bot.set(PAL.skyDusk); }
    else { top.set(PAL.skyNight); bot.set(0x1c2f5e); }
    var skyPos = sea.skyGeo.attributes.position;
    var skyCol = sea.skyGeo.attributes.color;
    if (!skyCol) {
      skyCol = new THREE.BufferAttribute(new Float32Array(skyPos.count * 3), 3);
      sea.skyGeo.setAttribute('color', skyCol);
    }
    for (var v = 0; v < skyPos.count; v++) {
      var ny = skyPos.getY(v) / 2600;
      var c = ny > 0 ? top : bot;
      var mix = CT.clamp(Math.abs(ny), 0, 1);
      skyCol.setXYZ(v,
        CT.lerp(bot.r, c.r, mix), CT.lerp(bot.g, c.g, mix), CT.lerp(bot.b, c.b, mix));
    }
    skyCol.needsUpdate = true;

    var dayK = CT.clamp(sunH * 2 + 0.4, 0.12, 1);
    sea.sunLight.intensity = 2.4 * dayK;
    sea.sunLight.color.setHSL(0.08, 0.7, CT.lerp(0.45, 0.75, dayK));
    sea.ambient.intensity = 0.5 + dayK * 0.6;
    sea.hemi.intensity = 0.4 + dayK * 0.6;
    // sunset drama: the sun swells low on the horizon; lightning whites
    // the storm sky for a split second.
    var duskK = CT.clamp(1 - Math.abs(sunH), 0, 1);
    var sunScale = 90 * (1 + duskK * 0.9);
    sea.sun.scale.set(sunScale, sunScale, 1);
    sea.sun.material.opacity = CT.clamp(sunH + 0.25, 0, 1);
    sea.moon.material.opacity = CT.clamp(-sunH + 0.1, 0, 0.95);
    sea.mesh.material.color.setHex(stormK > 0.4 ? 0x0a2e40 : PAL.seaDeep);
    // wet gloss after rain: the sea turns mirror-shiny in a storm
    sea.mesh.material.shininess = stormK > 0.4 ? 220 : 90;
    sea.mesh.material.specular.setHex(stormK > 0.4 ? 0xcfeeff : 0x88ccdd);
    var fogHex = sunH > 0 ? (stormK > 0.4 ? 0x39434f : 0x9fc8dd) : 0x0e1a33;
    scene.fog.color.setHex(fogHex);
    if (flash > 0) {
      // lightning flash: sky + fog flare white-blue for the strike
      scene.fog.color.lerp(new THREE.Color(0xcfe4ff), flash * 0.7);
    }
    scene.fog.near = stormK > 0.4 ? 140 : 500;
    scene.fog.far = stormK > 0.4 ? 950 : 2400;

    // storm clouds gather + rain falls around the player ship
    sea.clouds.forEach(function (cl, i) {
      cl.material.opacity = CT.lerp(cl.material.opacity, stormK * 0.85, dt * 0.8);
      cl.position.x += dt * (6 + i);
      if (cl.position.x > 1400) cl.position.x = -1400;
    });
    sea.rain.material.opacity = stormK * 0.9;
    if (stormK > 0.05) {
      var rp = sea.rain.geometry.attributes.position;
      var ship = state.ship;
      for (var ri = 0; ri < rp.count; ri++) {
        var ry = rp.getY(ri) - dt * 160;
        if (ry < 0) ry = 160;
        rp.setY(ri, ry);
        rp.setX(ri, ship.x + ((rp.getX(ri) - ship.x + 250) % 500) - 250);
        rp.setZ(ri, ship.z + ((rp.getZ(ri) - ship.z + 250) % 500) - 250);
      }
      rp.needsUpdate = true;
    }
  };
})();
