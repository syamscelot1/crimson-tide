// verify.mjs — CRIMSON TIDE headless verification (Node 22, stdlib only).
// Minimal CDP driver over Node's built-in WebSocket: launches the Hatch
// Chromium build (which needs its measured WebGL domain policy flags),
// opens the game from file:// (loopback HTTP is blocked by Local Network
// Access in this Chromium build — the game is file://-safe, all refs
// relative), runs the scripted self-test, takes the 4 screenshots, and
// reports console errors + any non-local network request.
// The static server itself is checked separately with curl (serve.ts).
//   node tools/verify.mjs
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const CHROME = '/opt/meta-chromium/chrome';
const POLICY_FILE = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const POLICY_SHA256 = '8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6';
const CDP_PORT = 9333;
const BASE = 'file://' + join(here, 'game');
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome(url) {
  const args = [
    '--headless=new', `--remote-debugging-port=${CDP_PORT}`, '--no-sandbox',
    '--disable-dev-shm-usage',
    `--hatch-webgl-allowed-domains-file=${POLICY_FILE}`,
    `--hatch-webgl-allowed-domains-sha256=${POLICY_SHA256}`,
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--allow-file-access-from-files',
    '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--window-size=1280,720', '--hide-scrollbars', url,
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      if (r.ok) return proc;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('chrome did not start CDP');
}

async function connectPage(url) {
  const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
  const pages = list.filter((t) => t.type === 'page');
  const target = pages.find((t) => t.url === url)
    || pages.find((t) => !t.url.startsWith('chrome://') && t.url !== 'about:blank')
    || pages[0];
  if (!target) throw new Error('no page target');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws error')); });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    else if (d.method) events.push(d);
  };
  const send = (method, params = {}) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  const hereUrl = await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true });
  if (hereUrl.result?.result?.value !== url) await send('Page.navigate', { url });
  return {
    send, events,
    async eval(expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      return r.result?.result?.value;
    },
    async shotJpeg() {
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      return Buffer.from(r.result.data, 'base64');
    },
    close() { try { ws.close(); } catch { /* ignore */ } },
  };
}

function pageProblems(page) {
  const problems = [];
  const netReqs = [];
  for (const e of page.events) {
    if (e.method === 'Runtime.exceptionThrown') {
      problems.push('exception: ' + (e.params.exceptionDetails?.exception?.description || e.params.exceptionDetails?.text || 'unknown').slice(0, 300));
    } else if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
      problems.push('console.error: ' + e.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    } else if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') {
      problems.push('log.error: ' + e.params.entry.text + ' ' + (e.params.entry.url || ''));
    } else if (e.method === 'Network.requestWillBeSent') {
      netReqs.push(e.params.request.url);
    }
  }
  const external = netReqs.filter((u) => !u.startsWith('file://') && !u.startsWith('data:') && u !== 'about:blank');
  return { problems, netReqs, external };
}

async function waitFor(page, expr, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    let v = false;
    try { v = await page.eval(expr); } catch { /* keep waiting */ }
    if (v) return true;
    await sleep(500);
  }
  throw new Error('timeout waiting for ' + label);
}

const results = { selftest: null, shots: [], problems: [] };

// ---- 1. self-test run ----
const selftestUrl = `${BASE}/index.html?selftest=1&seed=1`;
{
  const proc = await launchChrome(selftestUrl);
  const page = await connectPage(selftestUrl);
  try {
    await waitFor(page, '!!(window.CT && window.CT.game)', 30000, 'game boot');
    await waitFor(page, '(window.CT.frames||0) > 20', 180000, '20 frames');
    await sleep(2000); // self-test runs synchronously at boot; just let HUD settle
    const title = await page.eval('document.title');
    const text = await page.eval("(document.getElementById('selftest')||{}).textContent || ''");
    const { problems, netReqs, external } = pageProblems(page);
    results.selftest = { title, text, problems, netRequests: netReqs.length, external };
    console.log('--- SELFTEST ---');
    console.log('title:', title);
    console.log(text);
    console.log('console problems:', problems.length ? problems : 'none');
    console.log('network requests:', netReqs.length, 'external:', external.length ? external : 'none');
  } finally {
    page.close();
    proc.kill();
    await sleep(500);
  }
}

// ---- 2. screenshots ----
mkdirSync(join(here, 'screenshots'), { recursive: true });
{
  const firstUrl = `${BASE}/index.html${shots[0].query}`;
  const proc = await launchChrome(firstUrl);
  try {
    for (const shot of shots) {
      const url = `${BASE}/index.html${shot.query}`;
      const page = await connectPage(url);
      try {
        await waitFor(page, '!!(window.CT && window.CT.game)', 30000, 'game boot');
        await waitFor(page, '(window.CT.frames||0) > 25', 180000, '25 frames');
        await sleep(1500);
        const buf = await page.shotJpeg();
        const out = join(here, 'screenshots', shot.name);
        writeFileSync(out, buf);
        const st = statSync(out);
        const { problems } = pageProblems(page);
        const snap = await page.eval('({phase: window.CT.game.state.phase, hull: Math.round(window.CT.game.state.ship.hull), gold: window.CT.game.state.ship.gold, enemies: window.CT.game.state.enemies.length, frames: window.CT.frames})').catch(() => null);
        console.log('SHOT', shot.name, st.size + ' B', st.size <= 262144 ? 'OK-size' : 'OVER-256KiB', 'problems:', problems.length ? problems : 'none', 'state:', JSON.stringify(snap));
        results.shots.push({ name: shot.name, bytes: st.size, problems, snap });
      } finally {
        page.close();
        await sleep(400);
      }
    }
  } finally {
    proc.kill();
    await sleep(500);
  }
}

console.log('--- DONE ---');
console.log(JSON.stringify(results, null, 2));
