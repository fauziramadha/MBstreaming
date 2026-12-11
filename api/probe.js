// [129r] /api/probe — diagnostik referer CDN (bukan proxy terbuka!):
// hanya boleh URL *.hakunaymatata.com, HANYA mengembalikan status code,
// tidak pernah mengembalikan isi. Dipakai embed utk menentukan apakah
// direct-URL fallback perlu referrerpolicy=no-referrer.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const u = String(req.query.url || "");
  let target;
  try { target = new URL(u); } catch { return res.status(400).json({ error: "url invalid" }); }
  if (target.protocol !== "https:" || !/\.hakunaymatata\.com$/.test(target.hostname)) {
    return res.status(400).json({ error: "host not allowed" });
  }
  // [129r-3] UA browser WAJIB — UA node ditolak (426/429). Variant cookie
  // utk jalur DASH Edge-Cache-Cookie (sbcdnw2 menerima cookie-only).
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const ck = String(req.query.ck || "");
  const variants = [
    { name: "ua-only", headers: { "user-agent": UA } },
    { name: "ua+official", headers: { "user-agent": UA, referer: "https://officialmoviebox.com/" } },
    { name: "ua+zeestream", headers: { "user-agent": UA, referer: "https://www.zeestream.biz.id/" } },
    // [129ff] variant baru: halaman DETAIL resmi (path /movies/...) — kemungkinan
    // CDN mengecek referer harus halaman nonton, bukan root; plus UA iPhone Safari.
    { name: "uaiphone+detail", headers: { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1.1 Mobile/15E148 Safari/604.1", referer: "https://officialmoviebox.com/movies/the-man-with-the-bag-AywZ3yvTTU5?id=4966777862557782312&type=/movie/detail&detailSe=&detailEp=&lang=en" } },
    ...(ck ? [{ name: "ua+cookie", headers: { "user-agent": UA, cookie: ck } }] : []),
  ];
  const out = [];
  for (const v of variants) {
    try {
      const r = await fetch(target.toString() + (target.search ? "&" : "?") + "_p=" + Date.now(), {
        headers: { range: "bytes=0-1023", ...v.headers },
        signal: AbortSignal.timeout(20000),
      });
      const ct = r.headers.get("content-type") || "";
      out.push({ name: v.name, status: r.status, type: ct.slice(0, 40) });
      // drain kecil supaya koneksi tertutup rapi
      try { await r.arrayBuffer(); } catch {}
    } catch (e) {
      out.push({ name: v.name, status: 0, type: String((e && e.message) || e).slice(0, 60) });
    }
  }
  return res.status(200).json({ ok: true, host: target.hostname, egress: process.env.VERCEL_REGION || "?", results: out });
}
