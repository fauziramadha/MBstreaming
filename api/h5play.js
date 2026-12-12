export default async function handler(req, res) {
  // [129n] CORS terbuka: embed browser (zeestream.biz.id) memanggil relay LANGSUNG
  // sebagai sumber kedua playv2 (saat Worker/CF menantang request pengguna).
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  // [Task 129k / 129m] play/v2 full crypto via egress Vercel — FP PENUH
  // (akar masalah: fp "{}" = streams dikosongkan; fp penuh canvas/GPU = streams terisi).
  // Direkonstruksi dari resep terverifikasi 129k (node E2E: 4 MP4 + DASH, film utuh).
  const crypto = require("crypto");
  const { webcrypto } = crypto;
  const subtle = webcrypto.subtle;
  const enc = new TextEncoder();
  const b64u = (b) => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const b64u_dec = (s) => new Uint8Array(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64"));
  const H5 = "https://h5-api.aoneroom.com/wefeed-h5api-bff";
  const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1.1 Mobile/15E148 Safari/604.1";
  const subjectId = String(req.query.subjectId || "");
  const detailPath = String(req.query.detailPath || "");
  const pageUrl = `https://officialmoviebox.com/movies/${detailPath}?id=${subjectId}&type=/movie/detail&detailSe=&detailEp=&lang=en`;
  // FP penuh replika situs resmi (canvas-hash + GPU + layar + bahasa) — TERBUKTI
  // menghasilkan streams penuh (129k) vs fp "{}" yang membuat streams kosong.
  // [129h] fp BENTUK RESMI TERBARU — capture situs asli 129h: c[] canvas-hash,
  // a.b KOSONG (bukan HeadlessChrome!), t=UTC, l=["en-US","en"], pId=ssr-movieboxId.
  // Bukti probe egress sandbox: bentuk ini → TV streams=4 hasRes=true; bentuk
  // lama (a.b HeadlessChrome + pId kosong) → streams=0 utk TV (129g beacon).
  const se = String(req.query.se || "0");
  const ep = String(req.query.ep || "0");
  const epPageUrl = `https://officialmoviebox.com/movies/${detailPath}?id=&type=/movie/detail&detailSe=${se}&detailEp=${ep}&lang=en`;
  const FP = {
    v: 1,
    d: {
      g: ["Google Inc. (Google)", "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"],
      h: 2, m: 4, s: [390, 844], t: "UTC", l: ["en-US", "en"], p: "Linux x86_64", w: true,
      c: ["JXwO-B_M7hB2tXdcAO1UW8ez56-dFhhwMPD-pkYtTuA", true],
      a: { b: [], m: false, p: "", a: "", t: "", o: "", pv: "" },
    },
    url: epPageUrl,
    pId: "ssr-movieboxId",
  };
  const fp = b64u(Buffer.from(JSON.stringify(FP)));
  const hdr = (extra) => ({
    "Accept": "application/json",
    "User-Agent": UA,
    "Origin": "https://officialmoviebox.com",
    "Referer": se !== "0" || ep !== "0" ? epPageUrl : pageUrl,
    "X-Request-Lang": "en",
    "X-Client-Info": JSON.stringify({ timezone: "Asia/Jakarta" }),
    "X-Source": "",
    ...extra,
  });
  try {
    if (!/^\d+$/.test(subjectId) || !/^[a-z0-9-]+$/i.test(detailPath)) {
      return res.status(400).json({ ok: false, error: "param invalid" });
    }
    // 1) session
    const kp = await subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const pubRaw = new Uint8Array(await subtle.exportKey("raw", kp.publicKey));
    const sess = await (await fetch(H5 + "/play/crypto/session", {
      method: "POST", headers: hdr({ "Content-Type": "application/json" }),
      body: JSON.stringify({ v: 1, client_public_key: b64u(pubRaw) }),
      signal: AbortSignal.timeout(15000),
    })).json();
    if (!sess.crypto) return res.status(200).json({ ok: false, error: `session ${sess.code}` });
    const c = sess.crypto;
    // 2) derive
    const serverPub = await subtle.importKey("raw", b64u_dec(c.server_public_key), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: serverPub }, kp.privateKey, 256));
    const hk = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
    const salt = b64u_dec(c.salt);
    const signKey = await subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode(JSON.stringify(["wefeed-play-sign", 1, c.kid, c.site])) }, hk, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
    const aesKey = await subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: enc.encode(JSON.stringify(["wefeed-play", 1, c.kid, c.site])) }, hk, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    // 3) canonical sign
    const url = new URL(`${H5}/subject/play/v2?subjectId=${subjectId}&se=${se}&ep=${ep}&detailPath=${detailPath}&streamSignType=1`);
    const Y = (t) => decodeURIComponent(t.replaceAll("+", " "));
    const pairs = [];
    for (const a of url.search.slice(1).split("&")) { if (!a) continue; const o = a.indexOf("="); pairs.push([Y(o < 0 ? a : a.slice(0, o)), Y(o < 0 ? "" : a.slice(o + 1))]); }
    pairs.sort(([a], [o]) => (a < o ? -1 : a > o ? 1 : 0));
    const z = (t) => { const e = new Uint8Array(4); new DataView(e.buffer).setUint32(0, t, false); return e; };
    const P = (t) => { const e = enc.encode(t); const s = new Uint8Array(4 + e.length); s.set(z(e.length), 0); s.set(e, 4); return s; };
    const rnd = new Uint8Array(16); webcrypto.getRandomValues(rnd);
    const requestId = b64u(rnd);
    const timestamp = String(Math.floor(c.server_time || Date.now() / 1000));
    const parts = [enc.encode("wefeed-play-sign-v1"), z(pairs.length), ...pairs.flatMap(([a, o]) => [P(a), P(o)])];
    parts.push(P(c.kid), P(requestId), P("1"), P(timestamp));
    const total = parts.reduce((a, o) => a + o.length, 0);
    const buf = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { buf.set(p, off); off += p.length; }
    const sig = b64u(await subtle.sign("HMAC", signKey, buf));
    // 4) play/v2 dgn FP PENUH (Referer = URL episode; X-Client-Info UTC — bentuk resmi)
    const r = await fetch(url, {
      headers: hdr({
        "X-Play-Key-Id": c.kid, "X-Play-Request-Id": requestId, "X-Play-Sign-Version": "1",
        "X-Play-Timestamp": timestamp, "X-Play-Signature": sig, "X-Play-Fingerprint": fp,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const body = await r.json();
    if (!body || body.code !== 0) return res.status(200).json({ ok: false, error: `play/v2 ${r.status}/${body && body.code} ${body && body.message || ""}` });
    const data = body.data;
    try {
      const pt = new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: b64u_dec(data.iv), additionalData: enc.encode(JSON.stringify([1, c.kid, c.site, requestId])), tagLength: 128 }, aesKey, b64u_dec(data.ciphertext)));
      const payload = JSON.parse(new TextDecoder().decode(pt));
      // [129n] format respons DISAMAKAN dgn Worker playv2: streams/hls/dash di
      // TINGKAT ATAS (embed membaca j.streams; sebelumnya terbungkus j.payload).
      return res.status(200).json({ ok: true, egress: process.env.VERCEL_REGION || "?", streams: payload.streams || [], hls: payload.hls || [], dash: payload.dash || [], hasResource: payload.hasResource });
    } catch (e) {
      return res.status(200).json({ ok: false, error: "decrypt gagal" });
    }
  } catch (e) {
    return res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
}
