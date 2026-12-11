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
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Accept-Ranges", "bytes");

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
