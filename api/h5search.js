export default async function handler(req, res) {
  // [129n] CORS terbuka: embed browser (zeestream.biz.id) memanggil relay LANGSUNG
  // sebagai sumber kedua websearch (jalur web tidak mati saat Worker tersendat).
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  // [Task 129k / 129m] subject/search via egress Vercel — Worker CF kena 429 di semua h5-api.
  // Token x-user anon diambil dari header respons detail (bekerja dari egress Vercel).
  const crypto = require("crypto");
  const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1.1 Mobile/15E148 Safari/604.1";
  const kw = String(req.query.kw || "").slice(0, 120);
  const H5 = "https://h5-api.aoneroom.com/wefeed-h5api-bff";
  const hdr = (extra) => ({
    "Accept": "application/json",
    "User-Agent": UA,
    "Origin": "https://officialmoviebox.com",
    "Referer": "https://officialmoviebox.com/",
    "X-Request-Lang": "en",
    "X-Client-Info": JSON.stringify({ timezone: "Asia/Jakarta" }),
    "X-Source": "",
    ...extra,
  });
  try {
    // token x-user anon (dari header respons detail — bekerja dari egress Vercel):
    let token = "";
    const dr = await fetch(H5 + "/detail?detailPath=the-man-with-the-bag-AywZ3yvTTU5", {
      headers: hdr({ "X-Client-Token": (() => { const e = Math.floor(Date.now() / 1e3); const rev = String(e).split("").reverse().join(""); const md5 = crypto.createHash("md5").update(rev).digest("hex"); return `${e},${md5}`; })() }),
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (dr) {
      const xu = dr.headers.get("x-user");
      if (xu) { try { token = JSON.parse(xu).token || ""; } catch {} }
    }
    const r = await fetch(H5 + "/subject/search", {
      method: "POST",
      headers: hdr({ "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }),
      body: JSON.stringify({ keyword: kw, page: 1, perPage: 10, subjectType: 0 }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => null);
    const items = (j && j.data && j.data.items) || [];
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
}
