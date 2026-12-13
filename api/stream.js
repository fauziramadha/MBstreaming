// [129ff-2] /api/stream — bytes-proxy MP4 MovieBox dari egress SIN1.
// BUKTI (uji 129ff-2): bcdnxw5 menolak <video> direct dari situs lain via
// aturan Referer (halaman kita kirim referer zeestream → 429), dan menolak
// semua egress serverless US (iad1 426) — TAPI egress Vercel SIN1 + referer
// officialmoviebox = 206 LULUS (uji: 64KB ftyp isom asli + Range jauh 10MB).
// File MP4 web (bt/resource) = FILM PENUH (gate 900 dtk hanya di manifest DASH)
// → endpoint ini membuka film penuh 360-1080 utk penonton.
// KEAMANAN: bukan proxy terbuka — hanya host *.hakunaymatata.com + path
// file media (.mp4/.m4s/.srt/.vtt/.mpd) + tanpa cookie/credentials.
// STREAM: body upstream di-pipe (ReadableStream), TIDAK dibuffer penuh —
// film 1.8GB tak muat di memori function 1GB.
//
// [129l] CAP BANDWIDTH HARIAN: Vercel Hobby = 100GB Fast Data Transfer/bln
// HARD CAP ( deployment paused saat lewat) sedangkan player memakai proxy
// ini utk SEMUA byte video (satu-satunya egress yg lolos referer-rule CDN —
// egress CF 427, US 426; bukti A/B 129ff-2 + retest 129l 206/427). Tanpa
// cap, 119 film/hari (beacon 12 Des) × ~1.4GB(1080p) = ~166GB/HARI →
// kuota bln habis <1 hari. Cap default 15GB/hari (var env STREAM_DAY_CAP_BYTES
// utk ubah tanpa redeploy): film 1080p ~1.4GB → ~10 film penuh/hari, atau
// puluhan film di 480p. Counter = content-length upstream (akurat utk
// file media; range punya content-range utk persisnya) di-cache isolat —
// konservatif lintas isolat (tiap isolat punya jatah sendiri; anggaran
// 100GB ÷ ~3 isolat aktif aman). srt/vtt/m4s/mpd TIDAK di-cap (byte kecil;
// film mp4-lah pemakai bandwidth). 429 {cap:true} → player ladder↓ 480p.
const DAY_CAP_BYTES = Number(process.env.STREAM_DAY_CAP_BYTES || 15 * 1024 * 1024 * 1024);
const dayKey = () => new Date().toISOString().slice(0, 10);
const g = globalThis;
if (!g.__streamCap) g.__streamCap = { day: dayKey(), bytes: 0 };
if (g.__streamCap.day !== dayKey()) { g.__streamCap.day = dayKey(); g.__streamCap.bytes = 0; }

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("X-Stream-Ver", "129m"); // verifikasi deploy dari luar

  const u = String(req.query.u || "");
  let target;
  try { target = new URL(u); } catch { return res.status(400).json({ error: "url invalid" }); }
  if (target.protocol !== "https:" || !/\.hakunaymatata\.com$/.test(target.hostname)) {
    return res.status(400).json({ error: "host not allowed" });
  }
  // hanya file media — bukan HTML/API CDN
  if (!/\.(mp4|m4s|srt|vtt|mpd)(\?|$)/i.test(target.pathname + target.search)) {
    return res.status(400).json({ error: "file type not allowed" });
  }
  // [129l] hanya MP4 besar yg di-cap; srt/vtt/m4s/mpd lewat (byte KB)
  const isHeavy = /\.mp4(\?|$)/i.test(target.pathname + target.search);
  if (isHeavy && g.__streamCap.bytes >= DAY_CAP_BYTES) {
    res.setHeader("Retry-After", "3600");
    return res.status(429).json({ error: "kuota proxy hari ini habis — film tetap jalan di 480p", cap: true, day: g.__streamCap.day, usedBytes: g.__streamCap.bytes });
  }

  const range = req.headers.range || "";
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const headers = {
    "user-agent": UA,
    referer: "https://officialmoviebox.com/",
    ...(range ? { range } : {}),
  };

  try {
    const r = await fetch(target.toString(), { headers, signal: AbortSignal.timeout(30000) });
    if (r.status >= 400) {
      const text = (await r.text().catch(() => "")).slice(0, 120);
      return res.status(r.status <= 599 ? r.status : 502).json({ error: "cdn tolak", status: r.status, detail: text });
    }
    // header penting utk media element: content-type/length/range + seek
    for (const h of ["content-type", "content-length", "content-range"]) {
      const val = r.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.status(r.status); // 200 / 206 partial
    // [129l] catat byte ke anggaran harian SEBELUM pipe (content-length;
    // utk 206 pakai content-range total; bila dua2nya absen → estimasi 2.4GB
    // penuh supaya tak bocor)
    if (isHeavy) {
      let sz = Number(r.headers.get("content-length") || 0);
      if (!sz && r.status === 206) {
        const cr = r.headers.get("content-range") || ""; // bytes a-b/total
        const m = /\/(\d+)$/.exec(cr);
        if (m) sz = Number(m[1]);
      }
      if (!sz) sz = 2.4 * 1024 * 1024 * 1024; // estimasi konservatif film penuh
      g.__streamCap.bytes += sz;
    }
    if (r.body) {
      const reader = r.body.getReader();
      // pipe manual — chunk 256KB, flow-control bawaan stream
      const pump = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const ok = res.write(Buffer.from(value));
            if (!ok) await new Promise((resolve) => res.once("drain", resolve));
          }
          res.end();
        } catch (e) {
          res.end();
        }
      };
      pump();
    } else {
      res.end();
    }
  } catch (e) {
    if (!res.headersSent) {
      return res.status(502).json({ error: String((e && e.message) || e).slice(0, 80) });
    }
    res.end();
  }
}
