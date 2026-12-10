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
  const variants = [
    { name: "no-referer", headers: {} },
    { name: "officialmoviebox", headers: { referer: "https://officialmoviebox.com/" } },
    { name: "zeestream", headers: { referer: "https://www.zeestream.biz.id/" } },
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
