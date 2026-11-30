// audio.js — CRIMSON TIDE: procedural sound, no audio files.
// Cannon booms, splashes, coins and wind are all synthesised with
// WebAudio, so the game ships zero audio assets and stays offline.
(function () {
  'use strict';
  window.CT = window.CT || {};
  var ctx = null;
  var master = null;
  var muted = false;
  var windNodes = null;

  function audioCtx() {
    if (!ctx) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function burst(freq, dur, type, vol, slideTo) {
    var ac = audioCtx();
    if (!ac) return;
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(ac.currentTime + dur + 0.05);
  }

  function noiseHit(dur, vol, filterFreq) {
    var ac = audioCtx();
    if (!ac) return;
    var src = ac.createBufferSource();
    src.buffer = noiseBuffer(dur);
    var f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq || 800;
    var g = ac.createGain();
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
  }

  CT.audioCannon = function () {
    noiseHit(0.5, 0.9, 500);
    burst(90, 0.4, 'sine', 0.7, 35);
  };
  CT.audioExplosion = function () {
    noiseHit(0.7, 0.6, 350);
    burst(60, 0.5, 'triangle', 0.5, 30);
  };
  CT.audioSink = function () {
    burst(220, 0.9, 'sawtooth', 0.25, 40);
    noiseHit(1.2, 0.4, 300);
  };
  CT.audioCoin = function () {
    burst(880, 0.12, 'sine', 0.35);
    setTimeout(function () { burst(1320, 0.18, 'sine', 0.3); }, 90);
  };
  CT.audioSplash = function () { noiseHit(0.4, 0.25, 1200); };

  // Looping wind + sea ambience, started on first user gesture.
  CT.audioStartAmbience = function () {
    var ac = audioCtx();
    if (!ac || windNodes) return;
    var src = ac.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    var f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    var g = ac.createGain();
    g.gain.value = 0.05;
    src.connect(f); f.connect(g); g.connect(master);
    src.start();
    windNodes = { gain: g, filter: f };
  };

  CT.audioSetStorm = function (stormK) {
    if (!windNodes) return;
    windNodes.gain.gain.value = 0.05 + stormK * 0.16;
    windNodes.filter.frequency.value = 420 + stormK * 500;
  };

  CT.audioToggleMute = function () {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  };
})();
