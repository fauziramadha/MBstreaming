# MBstreaming

Relay serverless (Vercel) untuk jalur web ZeeStream Server 4 — pengganti egress IP yang diblokir sumber h5-api MovieBox.

## Isi

- `api/h5search.js` — pencarian judul (`/api/h5search?kw=<judul>`) → `items[]` (subjectId, detailPath, releaseDate…). CORS terbuka (`*`).
- `api/h5play.js` — streams putar film (`/api/h5play?subjectId=<id>&detailPath=<path>`) → `{ok, streams[4], hls, dash, hasResource}` resolusi 360/480/1080/2160. CORS terbuka (`*`), format respons identik dengan Worker playv2.
- `.github/workflows/keep-alive.yml` — ping tiap 14 menit (repo publik = menit Actions gratis tak terbatas) supaya instance Vercel tidak cold-start.
- `vercel.json` — header CORS + no-store di semua `/api/*`.

## Deploy (Vercel, gratis)

1. Vercel → **Add New → Project → Import** repo ini (folder root, framework: *Other*).
2. Tanpa variabel lingkungan — semua anonim.
3. Setelah deploy, tambahkan domain alias atau pakai URL bawaan `https://<nama>.vercel.app`.

## Dipakai oleh

Embed Server 4 `www.zeestream.biz.id/api/moviebox/embed` sebagai fallback:
1. Worker `zeestream.biz.id` (utama),
2. relay `mb-relay.vercel.app` (kedua),
3. relay repo ini (ketiga).
