// [Task 129h] /api/h5session — PEMBORONG session crypto play/v2 dari h5-api,
// utk dipakai BROWSER PENONTON (Origin zeestream = SITE_MISMATCH di h5-api
// langsung). Egress Vercel sin1/hkg1 lolos crypto/session (bukti: h5play
// berjalan bertahun-tahun dr egress ini; egress CF Worker 429).
// Private key TIDAK PERNAH keluar browser — endpoint ini hanya menukar
// client_public_key (publik) dgn param crypto server (kid/site/salt/
// server_public_key/server_time). Derive+sign+decrypt tetap di browser.
// CORS terbuka persis h5play (embed memanggil relay langsung).
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();

  const cpk = String(req.query.client_public_key || "");
  if (!cpk || cpk.length > 200 || !/^[A-Za-z0-9_-]+$/.test(cpk)) {
    return res.status(400).json({ ok: false, error: "client_public_key wajib (base64url)" });
  }
  const H5 = "https://h5-api.aoneroom.com/wefeed-h5api-bff";
  const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1.1 Mobile/15E148 Safari/604.1";
  // Origin/Referer resmi WAJIB — session di-gate per-site (SITE_MISMATCH bila
  // Origin bukan officialmoviebox). Egress Vercel dgn header resmi = 200 (bukti h5play).
  const hdr = {
    "Accept": "application/json",
    "User-Agent": UA,
    "Origin": "https://officialmoviebox.com",
    "Referer": "https://officialmoviebox.com/",
    "X-Request-Lang": "en",
    "X-Client-Info": JSON.stringify({ timezone: "Asia/Jakarta" }),
    "X-Source": "",
    "Content-Type": "application/json",
  };
  try {
    let sess = null, lastErr = "no-attempt";
    // retry 2x dgn jeda — h5-api transient 429/5xx (pola playV2SignedFetch)
    for (let i = 0; i < 3 && !sess; i++) {
      if (i) await new Promise((r) => setTimeout(r, 1500));
      const r = await fetch(H5 + "/play/crypto/session", {
        method: "POST",
        headers: hdr,
        body: JSON.stringify({ v: 1, client_public_key: cpk }),
        signal: AbortSignal.timeout(15000),
      }).catch(() => null);
      if (!r) { lastErr = "net"; continue; }
      if (r.status === 429 || r.status >= 500) { lastErr = `status ${r.status}`; continue; }
      const j = await r.json().catch(() => null);
      if (j && j.code === 0 && j.crypto) sess = j.crypto;
      else lastErr = `code ${j && j.code}/${r.status} ${j && j.reason || ""}`;
    }
    if (!sess) return res.status(200).json({ ok: false, error: "session " + lastErr });
    return res.status(200).json({
      ok: true,
      kid: sess.kid, site: sess.site, salt: sess.salt,
      server_public_key: sess.server_public_key, server_time: sess.server_time || 0,
      egress: process.env.VERCEL_REGION || "?",
    });
  } catch (e) {
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
}
