// fx.js — CRIMSON TIDE: AAA effects integration (graphics remake).
// Wires the reusable effects in game/effects/ (copies of the Neon Vice
// modules — HDR bloom post pipeline, rain, god rays, wet streaks, cloth,
// caustics, splash, ragdoll) into this pirate game, plus pirate-specific
// effects built here: lightning, volumetric mist, lens flare, moonlight,
// env-map reflections, sail translucency (SSS fake), cloth sail waves,
// contact shadows (SSAO fake), ghost aura, crew ragdoll, debris fracture,
// wake foam, bow spray, sun glint and a velocity-driven blur.
//
// HONESTY: nothing here is true path-traced RT, true Lumen GI, a true
// fluid sim or a true cloth sim. See BUILD-NOTES.md for the REAL vs FAKED
// list. Every effect is a Three.js primitive + runtime canvas texture,
// zero network, file:// safe. Visuals only: no gameplay numbers change.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var CFG = CT.CONFIG;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Soft radial-gradient canvas texture (glow discs, mist puffs, blobs).
  function radialTex(inner, outer, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size || 128;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(c.width / 2, c.height / 2, 2, c.width / 2, c.height / 2, c.width / 2);
    grad.addColorStop(0, inner);
    grad.addColorStop(1, outer);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    return new THREE.CanvasTexture(c);
  }

  function glowSprite(tex, color, scale, opacity) {
    var m = new THREE.SpriteMaterial({
      map: tex, color: color, transparent: true, opacity: opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    var s = new THREE.Sprite(m);
    s.scale.set(scale, scale, 1);
    return s;
  }

  CT.createFX = function (renderer, scene, camera, state, sea, playerGroup) {
    var fx = { quality: 'high', time: 0, lightning: 0, stormFlash: 0, lastHitT: -99, prevHull: state.ship.hull };
    var E = window.NeonViceEffects || {};
    var ship = state.ship;

    // ---- 1. Post pipeline: HDR bloom + fake DoF + ACES + vignette/grain/CA
    var post = null;
    try {
      if (window.NeonVicePost) {
        post = window.NeonVicePost.createPost(renderer, { enabled: true, exposure: 1.12 });
        post.setQuality('high');
      }
    } catch (e) { post = null; }
    fx.post = post;

    // ---- 2. Environment map (RT stand-in): gradient cube, painted once.
    // Ships + sea sample it as image-based reflections instead of traced rays.
    var envTex = null;
    try {
      var faces = [];
      var faceCols = ['#ffd9a0', '#ffd9a0', '#7ec8e3', '#0b3d4f', '#e85d3d', '#ff9e57'];
      for (var fi = 0; fi < 6; fi++) {
        var fc = document.createElement('canvas');
        fc.width = fc.height = 64;
        var fg = fc.getContext('2d');
        var grd = fg.createLinearGradient(0, 0, 0, 64);
        grd.addColorStop(0, faceCols[fi]);
        grd.addColorStop(1, fi === 2 ? '#cfeef5' : '#12344a');
        fg.fillStyle = grd;
        fg.fillRect(0, 0, 64, 64);
        faces.push(fc);
      }
      envTex = new THREE.CubeTexture(faces);
      envTex.needsUpdate = true;
    } catch (e) { envTex = null; }
    function applyEnv(root) {
      if (!envTex || !root) return;
      root.traverse(function (o) {
        if (o.isMesh && o.material && o.material.isMeshPhongMaterial && !o.material._ctEnv) {
          o.material._ctEnv = true;
          o.material.envMap = envTex;
          o.material.envMapIntensity = 0.45;
          o.material.needsUpdate = true;
        }
      });
      root.userData._envDone = true;
    }
    applyEnv(scene);

    // ---- 3. Lights: moon (night) + warm sea-bounce fill (GI stand-in)
    var moonLight = new THREE.DirectionalLight(0x8fb4ff, 0.0);
    moonLight.position.set(-300, 420, 300);
    scene.add(moonLight);
    scene.add(moonLight.target);
    fx.moonLight = moonLight;
    var bounce = new THREE.DirectionalLight(0x2a7a8c, 0.35);
    bounce.position.set(-150, 30, 250);
    scene.add(bounce);
    // Lightning flash light (storm drama).
    var flashLight = new THREE.DirectionalLight(0xdfe9ff, 0);
    flashLight.position.set(200, 600, -200);
    scene.add(flashLight);
    // Muzzle flash light (cannon fire).
    var muzzleLight = new THREE.PointLight(0xff8833, 0, 120);
    scene.add(muzzleLight);

    // ---- 4. Lens flare sprites: sun, moon, lighthouse lamps
    var flareTex = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    var sunFlare = glowSprite(flareTex, 0xffd27d, 420, 0.0);
    scene.add(sunFlare);
    var moonFlare = glowSprite(flareTex, 0xbfd4ff, 300, 0.0);
    scene.add(moonFlare);
    var lampFlares = [];
    CT.PORTS.forEach(function (p) {
      var f = glowSprite(flareTex, 0xffe9a8, 90, 0.35);
      f.position.set(p.x + 34, 30, p.z - 18);
      scene.add(f);
      lampFlares.push(f);
    });

    // ---- 5. God rays: lighthouse shafts + a sun shaft following the player
    var rays = null;
    try {
      if (E.createGodRays) {
        rays = E.createGodRays(scene, CT.PORTS.map(function (p) {
          return { x: p.x + 34, y: 34, z: p.z - 18 };
        }));
        rays.setIntensity(1.4);
      }
    } catch (e) { rays = null; }
    var sunShaft = null;
    try {
      var shaftGeo = new THREE.ConeGeometry(26, 220, 12, 1, true);
      var shaftMat = new THREE.MeshBasicMaterial({
        color: 0xffd9a0, transparent: true, opacity: 0.05,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false,
      });
      sunShaft = new THREE.Mesh(shaftGeo, shaftMat);
      sunShaft.renderOrder = 5;
      scene.add(sunShaft);
    } catch (e) { sunShaft = null; }

    // ---- 6. Volumetric fog / mist: drifting soft billboards
    var mistTex = radialTex('rgba(200,220,235,0.55)', 'rgba(200,220,235,0)');
    var mists = [];
    for (var mi = 0; mi < 10; mi++) {
      var m = new THREE.Sprite(new THREE.SpriteMaterial({
        map: mistTex, transparent: true, opacity: 0.0, depthWrite: false,
      }));
      var ms = 180 + Math.random() * 260;
      m.scale.set(ms, ms * 0.45, 1);
      m.position.set((Math.random() - 0.5) * 2200, 14 + Math.random() * 26, (Math.random() - 0.5) * 2200);
      m.userData.drift = 2 + Math.random() * 5;
      m.userData.base = 0.10 + Math.random() * 0.12;
      scene.add(m);
      mists.push(m);
    }

    // ---- 7. Rain (storm) + bow spray + wet streaks at ports
    var rain = null;
    try { if (E.createRain) rain = E.createRain(scene, 1200); } catch (e) { rain = null; }
    var spray = null;
    try { if (E.createSplash) spray = E.createSplash(scene); } catch (e) { spray = null; }
    var wet = null;
    try {
      if (E.createWetStreaks) {
        wet = E.createWetStreaks(scene);
        CT.PORTS.forEach(function (p) {
          wet.addStreak(p.x + 34, p.z - 18, 10, 60, 0xffd24d);
        });
      }
    } catch (e) { wet = null; }

    // ---- 8. Caustics overlay on the water (animated light pattern).
    // A 1100-unit patch that follows the ship instead of a full-sea plane,
    // so the additive overdraw stays cheap on software renderers.
    var causticsTex = null, causticsMesh = null;
    try {
      if (E.createCausticsTexture) {
        causticsTex = E.createCausticsTexture();
        causticsTex.repeat.set(3, 3);
        causticsMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1100, 1100),
          new THREE.MeshBasicMaterial({
            map: causticsTex, transparent: true, opacity: 0.10,
            blending: THREE.AdditiveBlending, depthWrite: false,
          })
        );
        causticsMesh.rotation.x = -Math.PI / 2;
        causticsMesh.position.y = 0.9;
        causticsMesh.renderOrder = 1;
        scene.add(causticsMesh);
      }
    } catch (e) { causticsTex = null; }

    // ---- 9. Contact shadows (SSAO stand-in) + sun glint + wake foam
    var blobTex = radialTex('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)');
    function makeBlob(w, l) {
      var b = new THREE.Mesh(
        new THREE.PlaneGeometry(w, l),
        new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.32, depthWrite: false })
      );
      b.rotation.x = -Math.PI / 2;
      b.position.y = 0.7;
      b.renderOrder = 1;
      scene.add(b);
      return b;
    }
    var playerBlob = makeBlob(16, 34);
    var enemyBlobs = {};
    var glint = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 34),
      new THREE.MeshBasicMaterial({
        map: blobTex, color: 0xffd27d, transparent: true, opacity: 0.0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    glint.rotation.x = -Math.PI / 2;
    glint.position.y = 0.65;
    glint.renderOrder = 1;
    scene.add(glint);
    // Wake foam: gradient tail behind the player ship.
    var wakeTex = (function () {
      var c = document.createElement('canvas');
      c.width = 64; c.height = 256;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 256);
      grd.addColorStop(0, 'rgba(255,255,255,0.85)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 64, 256);
      return new THREE.CanvasTexture(c);
    })();
    var wake = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 40),
      new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, opacity: 0.0, depthWrite: false })
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.y = 0.75;
    wake.renderOrder = 1;
    scene.add(wake);

    // ---- 10. Ghost aura: green glow + mist that follows the ghost ship
    var ghostAura = glowSprite(flareTex, 0x39ff88, 190, 0.0);
    scene.add(ghostAura);
    var ghostMist = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex, color: 0x66ffcc, transparent: true, opacity: 0.0, depthWrite: false,
    }));
    ghostMist.scale.set(220, 90, 1);
    scene.add(ghostMist);

    // ---- 11. Crew figures on deck (ragdoll fall when hit / in a storm)
    var crewFigs = [];
    [[-2, 4], [2, -2], [0, -7]].forEach(function (pos) {
      var fig = new THREE.Group();
      var body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.65, 2.2, 6),
        new THREE.MeshPhongMaterial({ color: 0x2a4a6b, flatShading: true })
      );
      body.position.y = 1.1;
      fig.add(body);
      var head = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 6),
        new THREE.MeshPhongMaterial({ color: 0xe8b98a, flatShading: true })
      );
      head.position.y = 2.6;
      fig.add(head);
      var hat = new THREE.Mesh(
        new THREE.ConeGeometry(0.7, 0.7, 8),
        new THREE.MeshPhongMaterial({ color: 0x1c1c22, flatShading: true })
      );
      hat.position.y = 3.1;
      fig.add(hat);
      var armL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 5),
        new THREE.MeshPhongMaterial({ color: 0x2a4a6b }));
      armL.position.set(-0.75, 1.6, 0);
      fig.add(armL);
      var armR = armL.clone();
      armR.position.x = 0.75;
      fig.add(armR);
      var legL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.4, 5),
        new THREE.MeshPhongMaterial({ color: 0x3a2418 }));
      legL.position.set(-0.3, 0.2, 0);
      fig.add(legL);
      var legR = legL.clone();
      legR.position.x = 0.3;
      fig.add(legR);
      fig.userData.armL = armL; fig.userData.armR = armR;
      fig.userData.legL = legL; fig.userData.legR = legR;
      fig.userData.fallT = 0;
      fig.position.set(pos[0], 3.5, pos[1]);
      playerGroup.add(fig);
      crewFigs.push(fig);
    });

    // ---- 12. Debris pool (destruction / fracture, fake): wood shards
    var debris = [];
    for (var di = 0; di < 40; di++) {
      var dm = new THREE.Mesh(
        new THREE.PlaneGeometry(1 + Math.random() * 1.6, 0.7 + Math.random()),
        new THREE.MeshBasicMaterial({ color: Math.random() < 0.5 ? 0x6b4a2a : 0x3a2418, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      dm.visible = false;
      scene.add(dm);
      debris.push({ mesh: dm, life: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0 });
    }
    function spawnDebris(x, z, n) {
      var made = 0;
      for (var k = 0; k < debris.length && made < n; k++) {
        var d = debris[k];
        if (d.life > 0) continue;
        made++;
        d.life = 2.4;
        d.mesh.visible = true;
        d.mesh.material.opacity = 0.95;
        d.mesh.position.set(x + (Math.random() - 0.5) * 8, 3 + Math.random() * 4, z + (Math.random() - 0.5) * 8);
        var a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 10;
        d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 4 + Math.random() * 9;
        d.rx = (Math.random() - 0.5) * 9; d.rz = (Math.random() - 0.5) * 9;
      }
    }
    fx.spawnDebris = spawnDebris;

    // ---- 13. Visual-only hooks: explosions throw debris, sinkings shatter,
    // cannon fire flashes. Gameplay numbers are untouched.
    if (CT.spawnExplosion) {
      var origExplosion = CT.spawnExplosion;
      CT.spawnExplosion = function (sc, st, x, z) {
        origExplosion(sc, st, x, z);
        spawnDebris(x, z, 10);
        muzzleLight.position.set(x, 6, z);
        muzzleLight.color.setHex(0xff8833);
        muzzleLight.intensity = 4;
      };
    }
    if (CT.sinkEnemy) {
      var origSink = CT.sinkEnemy;
      CT.sinkEnemy = function (st, sc, en) {
        var wasSunk = en.sunk;
        origSink(st, sc, en);
        if (!wasSunk) {
          spawnDebris(en.x, en.z, 22);
          CT.spawnSplash(sc, st, en.x, en.z, true);
        }
      };
    }
    if (CT.fireBroadside) {
      var origFire = CT.fireBroadside;
      CT.fireBroadside = function (st, sc, side) {
        var ok = origFire(st, sc, side);
        if (ok) {
          muzzleLight.position.set(
            st.ship.x + Math.cos(st.ship.heading) * side * 5, 5,
            st.ship.z - Math.sin(st.ship.heading) * side * 5);
          muzzleLight.color.setHex(0xffcc66);
          muzzleLight.intensity = 6;
        }
        return ok;
      };
    }

    // ---- 14. Cloth sails + sail translucency (SSS fake), lazy-collected
    // so the ghost ship (spawned later) is picked up automatically.
    var clothSails = [];
    function collectSails() {
      scene.traverse(function (o) {
        if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return;
        if (!o.material || !o.material.isMeshPhongMaterial) return;
        if (o.userData._fxCloth) return;
        o.userData._fxCloth = true;
        var pos = o.geometry.attributes.position;
        var base = new Float32Array(pos.array);
        var w = 12, h = 9;
        o.geometry.computeBoundingBox();
        if (o.geometry.boundingBox) {
          w = Math.max(1, o.geometry.boundingBox.max.x - o.geometry.boundingBox.min.x);
          h = Math.max(1, o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y);
        }
        clothSails.push({
          mesh: o, base: base, w: w, h: h,
          phase: Math.random() * Math.PI * 2,
          sailColor: o.material.color ? o.material.color.getHex() : 0xffffff,
        });
        if (o.material.emissive) {
          o.material.emissive.setHex(o.material.color ? o.material.color.getHex() : 0xffffff);
          o.material.emissiveIntensity = 0.08;
        }
      });
    }
    collectSails();

    // ---- quality ---------------------------------------------------------
    var baseDof = { veryhigh: 0.6, high: 0.5, medium: 0.35 };
    function setQuality(q) {
      var order = ['veryhigh', 'high', 'medium', 'off'];
      if (order.indexOf(q) < 0) q = 'high';
      fx.quality = q;
      if (post) {
        post.enabled = q !== 'off';
        if (q !== 'off') post.setQuality(q);
      }
      if (rain) rain.setCount(q === 'veryhigh' ? 1600 : q === 'high' ? 1200 : q === 'medium' ? 700 : 0);
      var btn = document.getElementById('qualitybtn');
      if (btn) {
        btn.textContent = '✨ Grafis: ' + (q === 'veryhigh' ? 'SANGAT TINGGI' : q === 'high' ? 'TINGGI' : q === 'medium' ? 'SEDANG' : 'MATI') + ' (G)';
      }
      return q;
    }
    fx.setQuality = setQuality;
    fx.cycleQuality = function () {
      var order = ['veryhigh', 'high', 'medium', 'off'];
      var i = order.indexOf(fx.quality);
      return setQuality(order[(i + 1) % order.length]);
    };

    // ---- per-shot staging (called from shots.js) -------------------------
    fx.stageForShot = function (name) {
      setQuality('veryhigh');
      if (name === 'storm') fx.stormFlash = 0.75; // kilat membeku di frame badai
      if (name === 'chart') fx.ghostBoost = 1.6;
      if (name === 'cover') fx.sunsetBoost = 1.25;
      for (var i = 0; i < 8; i++) fx.update(0.4);
    };

    // ---- per-frame update -------------------------------------------------
    var strikeTimer = 3;
    var sprayTimer = 0;
    fx.update = function (dt) {
      dt = clamp(dt || 0.016, 0, 0.1);
      fx.time += dt;
      var t = fx.time;
      var stormK = state.storm.active ? state.storm.strength : 0;
      var d = state.dayTime % 1;
      var sunH = Math.sin(d * Math.PI * 2); // -1 night .. +1 noon
      var dayK = clamp(sunH * 2 + 0.4, 0.12, 1);
      var nightK = clamp(-sunH, 0, 1);
      var duskK = clamp(1 - Math.abs(sunH), 0, 1); // 1 at dawn/dusk

      // lightning: random strikes live, frozen flash for the storm shot
      if (state.freeze && fx.stormFlash) {
        fx.lightning = fx.stormFlash;
      } else if (state.storm.active && !state.freeze) {
        strikeTimer -= dt;
        if (strikeTimer <= 0) {
          fx.lightning = 1;
          strikeTimer = 2.5 + Math.random() * 5;
        }
      }
      fx.lightning = Math.max(0, fx.lightning - dt * 2.2);
      if (state.freeze && fx.stormFlash) fx.lightning = fx.stormFlash;
      flashLight.intensity = fx.lightning * 3.2;
      state.fxLightning = fx.lightning; // sea.js flashes sky + fog with this
      muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 14);

      // moon + bounce follow the player
      moonLight.position.set(ship.x - 300, 420, ship.z + 300);
      moonLight.target.position.set(ship.x, 0, ship.z);
      moonLight.target.updateMatrixWorld();
      moonLight.intensity = nightK * 0.85;
      bounce.position.set(ship.x - 150, 30, ship.z + 250);
      bounce.intensity = 0.22 + stormK * 0.25;
      sea.sunLight.intensity = 2.4 * dayK * (1 + duskK * 0.25); // contrasty sun

      // lens flare follows sun / moon
      sunFlare.position.copy(sea.sun.position);
      sunFlare.material.opacity = clamp(sunH + 0.25, 0, 1) * (0.35 + duskK * 0.45);
      var sf = 420 * (1 + duskK * 0.7) * (fx.sunsetBoost || 1);
      sunFlare.scale.set(sf, sf, 1);
      moonFlare.position.copy(sea.moon.position);
      moonFlare.material.opacity = clamp(-sunH + 0.1, 0, 0.95) * 0.4;
      lampFlares.forEach(function (f, i) {
        f.material.opacity = 0.2 + nightK * 0.3 + 0.08 * Math.sin(t * 2 + i * 2);
      });

      // god rays + sun shaft follow the player
      if (rays) rays.update(dt);
      if (sunShaft) {
        sunShaft.position.set(ship.x + 60, 130, ship.z - 80);
        sunShaft.material.opacity = 0.02 + duskK * 0.07 + stormK * 0.02;
        sunShaft.rotation.z = Math.sin(t * 0.3) * 0.08;
      }

      // mist: thicker at night + in storms, drifting slowly
      var mistK = 0.35 + nightK * 0.5 + stormK * 0.9;
      mists.forEach(function (m) {
        m.material.opacity = clamp(m.userData.base * mistK, 0, 0.5);
        m.position.x += m.userData.drift * dt;
        if (m.position.x > 1300) m.position.x = -1300;
      });

      // rain follows the ship; wet decks + sea after rain
      if (rain) {
        rain.mesh.position.set(ship.x, 0, ship.z);
        rain.update(dt, stormK);
      }
      if (wet) wet.setWet(0.35 + stormK * 0.65);
      if (causticsTex) causticsTex.update(t);
      if (causticsMesh) {
        causticsMesh.material.opacity = 0.04 + dayK * 0.04;
        causticsMesh.position.x = ship.x;
        causticsMesh.position.z = ship.z;
      }

      // bow spray when fast or in a storm
      sprayTimer -= dt;
      if (spray) {
        spray.update(dt);
        var speedK = ship.speed / CFG.maxSpeed;
        if (sprayTimer <= 0 && (speedK > 0.45 || stormK > 0.4)) {
          sprayTimer = 0.45;
          var fx2 = Math.sin(ship.heading), fz2 = Math.cos(ship.heading);
          spray.burst(ship.x + fx2 * 15, ship.z + fz2 * 15);
        }
      }

      // contact shadows follow the ships (SSAO fake); sun glint at sunset
      playerBlob.position.set(ship.x, 0.7, ship.z);
      playerBlob.rotation.z = ship.heading;
      playerBlob.material.opacity = 0.30;
      state.enemies.forEach(function (en) {
        if (en.sunk) {
          if (enemyBlobs[en.id]) enemyBlobs[en.id].visible = false;
          return;
        }
        var b = enemyBlobs[en.id];
        if (!b) {
          b = makeBlob(en.kind === 'galleon' ? 20 : 14, en.kind === 'galleon' ? 44 : 32);
          enemyBlobs[en.id] = b;
        }
        b.visible = true;
        b.position.set(en.x, 0.7, en.z);
        b.rotation.z = en.heading;
        b.material.opacity = en.ghost ? 0.18 : 0.30;
        if (en.ghost && !en.group.userData._envDone) applyEnv(en.group);
      });
      var glintK = duskK * dayK;
      glint.material.opacity = glintK * 0.30 * (fx.sunsetBoost || 1);
      glint.position.set(ship.x + Math.sin(0.6) * 170, 0.65, ship.z + Math.cos(0.6) * 170);
      glint.rotation.z = 0.6;
      var wakeK = clamp(ship.speed / CFG.maxSpeed, 0, 1);
      wake.material.opacity = wakeK * 0.25;
      wake.position.set(
        ship.x - Math.sin(ship.heading) * 30, 0.75,
        ship.z - Math.cos(ship.heading) * 30);
      wake.rotation.z = ship.heading;

      // ghost aura: green glow + mist, pulsing, boosted in the night shot
      var ghost = null;
      state.enemies.forEach(function (en) { if (en.ghost && !en.sunk) ghost = en; });
      if (ghost) {
        var pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
        var boost = fx.ghostBoost || 1;
        ghostAura.position.set(ghost.x, 14, ghost.z);
        ghostAura.material.opacity = (0.30 + 0.18 * pulse) * boost;
        var gs = 190 * (1 + 0.15 * pulse);
        ghostAura.scale.set(gs, gs, 1);
        ghostMist.position.set(ghost.x, 16, ghost.z);
        ghostMist.material.opacity = 0.22 * boost;
      } else {
        ghostAura.material.opacity = 0;
        ghostMist.material.opacity = 0;
      }

      // cloth sails: vertex waves driven by wind + storm (fake cloth)
      collectSails();
      var windAmp = 0.25 + state.wind.strength * 0.45 + stormK * 1.1;
      for (var si = 0; si < clothSails.length; si++) {
        var s = clothSails[si];
        var pos = s.mesh.geometry.attributes.position;
        var arr = pos.array;
        for (var vi = 0; vi < pos.count; vi++) {
          var bx = s.base[vi * 3], by = s.base[vi * 3 + 1];
          var edge = Math.abs(bx) / (s.w / 2); // free edge billows most
          arr[vi * 3 + 2] = s.base[vi * 3 + 2]
            + Math.sin(bx * 0.55 + t * 3.1 + s.phase) * windAmp * (0.3 + edge)
            + Math.sin(by * 0.4 + t * 2.2 + s.phase * 2) * windAmp * 0.25;
        }
        pos.needsUpdate = true;
        // sail translucency: sails glow warm at dawn/dusk (SSS fake)
        if (s.mesh.material.emissive) {
          s.mesh.material.emissiveIntensity = 0.06 + duskK * 0.30;
        }
      }

      // crew ragdoll: someone goes down when the hull takes a hit or the
      // storm throws the deck around; they pick themselves back up after.
      if (ship.hull < fx.prevHull - 0.5) fx.lastHitT = state.time;
      fx.prevHull = ship.hull;
      var fallTarget = (stormK > 0.65 || (state.time - fx.lastHitT) < 1.5) ? 1 : 0;
      crewFigs.forEach(function (fig, ci) {
        if (ci === 2 && fallTarget === 0) return; // third sailor only falls in storms
        if (ci === 2 && stormK <= 0.65) return;
        fig.userData.fallT = lerp(fig.userData.fallT, fallTarget, clamp(dt * 3, 0, 1));
        if (E.ragdollFall) E.ragdollFall(fig, fig.userData.fallT);
      });

      // debris: gravity + spin + fade
      for (var dk = 0; dk < debris.length; dk++) {
        var dbr = debris[dk];
        if (dbr.life <= 0) continue;
        dbr.life -= dt;
        dbr.vy -= 14 * dt;
        dbr.mesh.position.x += dbr.vx * dt;
        dbr.mesh.position.y += dbr.vy * dt;
        dbr.mesh.position.z += dbr.vz * dt;
        if (dbr.mesh.position.y < 0.2) { dbr.mesh.position.y = 0.2; dbr.vy = 0; dbr.vx *= 0.9; dbr.vz *= 0.9; }
        dbr.mesh.rotation.x += dbr.rx * dt;
        dbr.mesh.rotation.z += dbr.rz * dt;
        dbr.mesh.material.opacity = Math.max(0, 0.95 * (dbr.life / 2.4));
        if (dbr.life <= 0) dbr.mesh.visible = false;
      }

      // velocity-based blur (motion blur, fake): DoF deepens with speed +
      // storm; bloom spikes with lightning.
      if (post && post.enabled) {
        var speedK2 = clamp(ship.speed / CFG.maxSpeed, 0, 1);
        var targetDof = Math.min(0.85, (baseDof[fx.quality] || 0.5) + speedK2 * 0.25 + stormK * 0.15);
        post.setDofStrength(lerp(post.getDofStrength(), targetDof, 0.1));
        var baseBloom = fx.quality === 'veryhigh' ? 0.9 : fx.quality === 'high' ? 0.7 : 0.5;
        post.setBloomStrength(baseBloom + fx.lightning * 0.7 + (fx.sunsetBoost ? 0.15 : 0));
      }
    };

    fx.render = function (sc, cam, focusPoint) {
      if (post && post.enabled) post.render(sc, cam, focusPoint);
      else renderer.render(sc, cam);
    };
    fx.resize = function () { if (post) post.resize(); };
    fx.setQuality('high');

    return fx;
  };
})();
