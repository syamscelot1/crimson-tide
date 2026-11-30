# CRIMSON TIDE — BUILD NOTES (Graphics Remake, 30 Nov 2026)

Remake grafis penuh atas permintaan Syams setelah melihat 4 screenshot pertama
("remake, jangan submit dulu"), ditambah arahan "dramatis sama fitur yg sangat
lengkap". Gameplay TIDAK diubah — hanya grafis, mood dramatis, dan satu sistem
baru (upgrade kapal). Semua sistem lama utuh dan lolos self-test.

## Yang berubah dalam remake ini

### Efek (modul baru `game/src/fx.js` + `game/effects/`)
- `game/effects/` — 8 modul hasil copy verbatim dari
  `~/workspace/games/neon-vice/effects/` (post, rain, godrays, wet, cloth,
  caustics, splash, ragdoll; md5 sama dengan aslinya, kecuali `post.js`
  yang ditambah 4 accessor `setDofStrength/setBloomStrength/getDofStrength/
  getBloomStrength` untuk motion blur berbasis kecepatan + boost bloom saat
  kilat). `neon.js` dan `shards.js` tidak dipakai (papan neon & pecahan kaca
  tidak cocok untuk kapal layar; debris kayu dibuat sendiri di `fx.js`).
- `game/src/fx.js` — integrasi semua efek: pipeline post, env-map, cahaya
  bulan + bounce fill, kilat, kabut volumetrik, lens flare, god rays,
  hujan badai, cipratan haluan, basah, caustics, bayangan kontak, sun glint,
  wake foam, aura kapal hantu, 3 figur kru di dek (ragdoll), debris kayu,
  muzzle flash, layar kain (gelombang vertex) + translucency layar.
- `game/src/sea.js` — ombak gaya Gerstner (surge horizontal + chop badai
  keempat), badai lebih gelap & ombak lebih besar, kilat memutihkan langit/
  kabut, matahari membesar saat senja, kilau basah laut naik saat badai,
  hujan lebih deras.
- `game/src/ships.js` — opacity kipas arc meriam 0.42 → 0.16 (sebelumnya arc
  jadi dua segitiga raksasa warna krem di shot malam); variasi warna layar
  musuh per jenis (galleon lebih gelap, sloop lebih terang).
- `game/src/main.js` — render lewat `fx.render()` (post pipeline), `fx.update()`
  tiap frame, `?quality=` (veryhigh/high/medium/off), exposure ACES 1.25.
- `game/src/hud.js` + `game/src/input.js` — tombol grafis + tombol `G` untuk
  ganti kualitas; label musuh di-clamp + dihindari dari minimap (nit #1);
  jam + fase siang/malam di kompas angin; baris statistik (tenggelam/harta/
  akurasi) di panel misi; baris level upgrade di panel kargo.
- `game/src/shots.js` — staging: kapal hantu kini di depan kapal (relatif
  heading, jarak 300) supaya masuk frame malam; badai kekuatan 1.0 + kilat
  membeku di frame; tiap shot memanggil `fx.stageForShot()` (kualitas
  SANGAT TINGGI); self-test +2 cek (upgrade, quality toggle).
- `game/index.html` — muat 8 modul effects + `src/fx.js`; panel dagang
  digeser ke kanan (left 50% → 58%, nit #2) + `max-height` + scroll.

### Drama (arahan tambahan Syams)
- Badai: kilat acak + flash light, langit/kabut lebih gelap, ombak 5.5x,
  hujan 2 lapis (bawaan + modul rain), kru jatuh di dek saat badai.
- Kapal hantu: aura hijau berdenyut + kabut hijau mengikuti kapal, lebih
  dekat (300, di depan kapal), cahaya bulan dingin.
- Cover: matahari senja membesar + sun glint di air + bloom sunset.
- Kontras filmik: exposure ACES 1.25, grading hangat, vignette/grain/CA.

### Fitur sangat lengkap (sistem baru, tanpa hapus apa pun)
- **Upgrade kapal** (baru, dibeli di pelabuhan, 2 level tiap jenis):
  `🛡 Lambung Baja` (+20 lambung maks), `⛵ Layar Sutra` (+8% kecepatan),
  `💣 Meriam Berat` (-12% isi ulang). Masuk `state.ship.upgrades`,
  `CT.UPGRADES` + `CT.buyUpgrade()` di `trade.js`, diterapkan di
  `speedFactor`/`reloadTime`, tampil di panel dagang + panel kargo.
- Yang sudah ada dan tetap tampil lengkap: angin + kompas (kini + jam/fase),
  kru (3 stasiun), kargo/dagang (5 barang), meriam + arc di air, AI musuh
  (kejar/lari/patroli, 3 jenis + hantu), lambung/perbaikan, emas, 4 misi,
  minimap chart, badai, kapal hantu, siklus siang-malam (sudah ada, kini
  ditampilkan di HUD), peti harta, statistik tempur.

## REAL vs FAKED — daftar jujur

| Efek | Status | Cara kerja di game ini |
|---|---|---|
| HDR bloom | REAL | Pipeline post: bright-pass threshold 1.0 (HalfFloat) + blur Gaussian |
| ACES tone mapping + color grading | REAL | ACES di composite post + warm tint + saturasi 1.08 |
| Vignette | REAL | Pass composite |
| Film grain | REAL | Hash noise bergerak di composite |
| FXAA / MSAA | REAL | MSAA via `antialias: true` di renderer |
| Chromatic aberration | REAL | Shader pass (offset R/B di tepi layar) |
| Lens flare | REAL (sprite) | Sprite additive di matahari/bulan/mercusuar |
| Volumetric fog / mist | REAL (sprite) | Kabut linear + 10 billboard kabut melayang |
| God rays | FAKE (menyakinkan) | Kerucut additive di mercusuar + shaft matahari |
| Rain + wetness | REAL (partikel) | Points streak + laut mengkilap saat badai |
| Particle systems (asap/api/percik/debris) | REAL (partikel) | Smoke/fire/splash bawaan + debris kayu + bow spray |
| Caustics | FAKE | Tekstur canvas animasi di atas air |
| Cloth (layar/bendera) | FAKE | Gelombang vertex di layar + verlet di modul cloth |
| Shadow-mapped sun + moon | REAL | PCFSoft sun + directional bulan |
| Ray Tracing (RT) | FAKE | Env-map kubus (image-based reflection) + pantulan planar |
| Global Illumination / Lumen | FAKE | Hemisphere + bounce fill + emissive |
| SSR | FAKE | Env-map + kilau matahari di air + streak basah |
| SSAO / HBAO / GTAO | FAKE | Blob shadow (contact darkening) di bawah kapal |
| SSS | FAKE | Emissive hangat di layar saat senja (translucency) |
| Motion blur | FAKE | DoF post yang diperdalam oleh kecepatan kapal |
| Depth of Field | FAKE | Satu level blur di-blend menurut depth |
| Destruction / fracture | FAKE | Debris kayu + kapal miring/tenggelam |
| Fluid simulation | FAKE | Ombak Gerstner + splash + wake foam |
| Ragdoll | FAKE (visual) | Figur kru rebah (pose) saat kena tembak / badai |
| IK | n/a | Tidak ada karakter humanoid yang perlu grounding kaki — tidak dipaksakan |

## Kualitas
- Default main: `high`. Screenshot staging: `veryhigh` (otomatis).
- Toggle: tombol `✨ Grafis` di bar bawah atau tombol `G`:
  SANGAT TINGGI → TINGGI → SEDANG → MATI → SANGAT TINGGI.
- `?quality=veryhigh|high|medium|off` juga bisa dipakai dari URL.
- Catatan: di SwiftShader (headless, software rendering) satu frame
  ~2 detik — itu batas software renderer, bukan gamenya; di GPU asli
  (termasuk Mali) pipeline ini jauh lebih cepat. Timeout tunggu frame di
  `tools/verify.mjs` dinaikkan 60 → 180 dtk karena itu.

## Dua nit yang diperbaiki
1. `04-chart-night` — label "Brig Black Adder" terpotong minimap:
   `updateEnemyLabels` kini clamp label ke dalam viewport DAN menggeser
   label ke bawah minimap (y=268) bila posisinya jatuh di area chart.
2. `03-storm-port` — judul "Pelabuhan Tortuga" (sprite nama pelabuhan di
   dunia 3D) tertutup panel dagang: panel digeser ke kanan (left 58%)
   sehingga judul terbaca penuh di kiri; panel juga bisa di-scroll bila
   layar pendek.

## Verifikasi (final, 30 Nov 2026 ~11:42 WITA)
- Self-test (`node tools/verify.mjs`): **SELFTEST ALL PASS — 12/12**
  sail-moves, cannon-fires, cannon-hits, dock, trade-buy, trade-sell,
  repair, wind-system, cargo-speed-tradeoff, missions-tracked,
  upgrade-buy (armor Lv1, maxHull=120), fx-quality-toggle.
- Console errors: **0** (semua fase). Network requests: **0** (0 external)
  — game tetap fully offline dari file://.
- Determinism (`main.ts` 2x ke `out/` vs `/tmp/detB`): **byte-identical**
  (`diff -r` bersih), dossier sha256
  `01c5c77ff5bbe7e0ce3c451fbc6d06eb90064491dfc9f60d630a60a3bb75569e`.
  Game 1.040.139 B (cap 50 MB).
- Screenshot (1280x720, semua ≤256 KiB, tanpa masalah):
  01-cover 206.725 B, 02-battle 209.670 B, 03-storm-port 224.547 B,
  04-chart-night 215.184 B. Semua dicek visual: tajam, dramatis,
  sistem tampil lengkap, 2 nit terverifikasi fixed (label Black Adder
  utuh di bawah minimap; judul Pelabuhan Tortuga terbaca penuh).
- Catatan iterasi: putaran pertama DoF post.js terlalu kuat (skala jarak
  dibuat untuk kamera 8 m, game ini 130 m) — diperbaiki dengan skala
  relatif fokus + DoF 0.6; jam/fase sempat salah (02:52 dibilang Pagi) —
  diperbaiki (jam = dayTime*24+6, fase Malam <05:00); label sempat
  bertumpuk — diperbaiki (hindari panel + stacking); arc 0.42 sempat jadi
  segitiga raksasa — kini 0.08 (garis + ring saja).

## Screenshot (1280x720, ≤256 KiB)
- `screenshots/01-cover.jpg` — senja dramatis, arc meriam, kru + kargo, musuh di horizon
- `screenshots/02-battle.jpg` — broadside, bola meriam, asap, musuh 45%
- `screenshots/03-storm-port.jpg` — badai + kilat + dagang di Tortuga, judul terbaca
- `screenshots/04-chart-night.jpg` — malam, kapal hantu di kabut, 4 musuh di chart, label rapi

## TIDAK disubmit
Entry ini belum disubmit. Syams melihat dulu 4 screenshot baru, lalu bilang Gas.
