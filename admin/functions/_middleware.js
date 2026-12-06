// מרכז הניהול פתוח רק למנהלים, דרך Cloudflare Access.
// בודק את חתימת ה-JWT שמוסיף Access (ולא רק כותרת), כך שגם גישה ישירה לכתובת pages.dev נחסמת.
// משתנים: ACCESS_TEAM_DOMAIN (למשל helpsec.cloudflareaccess.com), ACCESS_AUD, ADMIN_EMAILS (מופרדים בפסיק)
const enc = new TextEncoder();
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
let certCache = { at: 0, keys: [] };
async function accessKeys(team) {
  if (Date.now() - certCache.at < 3600000 && certCache.keys.length) return certCache.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  const j = await r.json();
  certCache = { at: Date.now(), keys: j.keys || [] };
  return certCache.keys;
}
async function verify(request, env) {
  const token = request.headers.get("cf-access-jwt-assertion") || "";
  const parts = token.split(".");
  if (parts.length !== 3 || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
    const jwk = (await accessKeys(env.ACCESS_TEAM_DOMAIN)).find((k) => k.kid === header.kid);
    if (!jwk || header.alg !== "RS256") return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!ok || !aud.includes(env.ACCESS_AUD) || payload.exp * 1000 < Date.now() || payload.iss !== "https://" + env.ACCESS_TEAM_DOMAIN) return null;
    const allowed = String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
    const email = String(payload.email || "").toLowerCase();
    return allowed.includes(email) ? email : null;
  } catch { return null; }
}
export async function onRequest(context) {
  const email = await verify(context.request, context.env);
  if (!email) {
    const api = new URL(context.request.url).pathname.startsWith("/api/");
    return api
      ? new Response(JSON.stringify({ error: "אין הרשאה למרכז הניהול" }), { status: 403, headers: { "content-type": "application/json; charset=utf-8" } })
      : new Response('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>בית נוצץ - ניהול</title><body style="font:18px Arial;padding:40px;text-align:center"><h1>מרכז ניהול בית נוצץ</h1><p>הכניסה מותרת רק למנהלים מורשים, דרך הכתובת המאובטחת.</p></body></html>', { status: 403, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  if (!context.env.REGISTRY) return new Response(JSON.stringify({ error: "REGISTRY (KV) לא מחובר" }), { status: 503 });
  context.data.admin = email;
  const res = await context.next();
  const h = new Headers(res.headers);
  h.set("cache-control", "no-store"); h.set("x-frame-options", "DENY"); h.set("referrer-policy", "no-referrer");
  return new Response(res.body, { status: res.status, headers: h });
}
