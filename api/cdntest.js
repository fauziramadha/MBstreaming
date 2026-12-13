// [129ff-2] Uji egress region: apakah bcdnxw5 menerima bytes-proxy dari region ini?
// Hanya diagnostik (64KB), bukan proxy terbuka: host allowlist hakunaymatata.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  const u = String(req.query.u || "");
  let target;
  try { target = new URL(u); } catch { return res.status(400).json({ error: "url invalid", got: u.slice(0, 60) }); }
  if (target.protocol !== "https:" || !/\.hakunaymatata\.com$/.test(target.hostname)) {
    return res.status(400).json({ error: "host not allowed", host: target.hostname, proto: target.protocol });
  }
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  try {
    const r = await fetch(target.toString(), {
      headers: {
        "user-agent": UA,
        referer: "https://officialmoviebox.com/",
        ...(req.headers.range ? { range: req.headers.range } : { range: "bytes=0-65535" }),
      },
      signal: AbortSignal.timeout(25000),
    });
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", r.headers.get("content-type") || "application/octet-stream");
    return res.status(r.status).send(buf);
  } catch (e) {
    return res.status(502).json({ error: String((e && e.message) || e).slice(0, 80) });
  }
}
