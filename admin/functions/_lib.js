// כלים משותפים למרכז הניהול. כל המידע על המשפחות נשמר ב-KV (REGISTRY):
//   family:<slug>    - שם, ילדים, פיצ'רים, מגבלות, מצב, פרטי כניסה (סיסמה מגובבת בלבד)
//   template:default - ברירת המחדל למשפחה חדשה
export const FEATURES = [
  ["bank", "בנק: חיסכון, עו״ש וריבית"],
  ["bankPrint", "הדפסת דף בנק"],
  ["shop", "חנות כוכבים"],
  ["vouchers", "שוברים"],
  ["aiImages", "תמונות AI למשימות"],
  ["niqqud", "ניקוד טקסט"],
  ["campaigns", "אתגרים משפחתיים"]
];
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
export const json = (v, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
export const bad = (msg, s = 400) => json({ error: msg }, s);
const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function randomPassword(len = 12) {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const r = crypto.getRandomValues(new Uint8Array(len));
  return [...r].map((x) => abc[x % abc.length]).join("");
}
export async function hashPassword(password) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations: 100000 }, key, 256);
  return { salt: b64url(saltBytes), hash: b64url(bits), iter: 100000 };
}
export function normalizeFeatures(input, base) {
  const out = {};
  for (const [k] of FEATURES) out[k] = input && typeof input[k] === "boolean" ? input[k] : (base && typeof base[k] === "boolean" ? base[k] : true);
  return out;
}
export function normalizeLimits(input, base) {
  const v = input?.aiImagesPerDay ?? base?.aiImagesPerDay;
  return { aiImagesPerDay: Number.isInteger(v) && v >= 0 && v <= 1000 ? v : 20 };
}
// ילדים: שומרים מזהה קיים, ילד חדש מקבל kidN הבא
export function normalizeChildren(list, existing = []) {
  if (!Array.isArray(list)) return null;
  const used = new Set(existing.map((k) => k.id));
  let n = existing.reduce((m, k) => Math.max(m, Number(String(k.id).replace(/^kid/, "")) || 0), 0);
  const out = [];
  for (const k of list) {
    const name = String(k?.name || "").trim().slice(0, 40);
    if (!name) continue;
    const age = Math.max(0, Math.min(25, Number(k.age) || 0));
    let id = String(k.id || "");
    if (!id || !existing.some((e) => e.id === id)) { do { id = "kid" + (++n); } while (used.has(id)); used.add(id); }
    out.push({ id, name, age, emoji: age <= 2 ? "👶" : age >= 12 ? "🧑" : "🙂" });
  }
  return out.length ? out : null;
}
// מה שנשלח לדפדפן: בלי גיבוב הסיסמה ובלי תוכן הטמפלייט
export function publicFamily(f) {
  const { auth, seed, ...rest } = f;
  return { ...rest, username: auth?.username || "" };
}
export async function getFamily(env, slug) {
  return SLUG_RE.test(slug || "") ? await env.REGISTRY.get("family:" + slug, "json") : null;
}
export async function putFamily(env, f) {
  f.updatedAt = new Date().toISOString();
  await env.REGISTRY.put("family:" + f.slug, JSON.stringify(f));
}
export async function getTemplate(env) {
  return (await env.REGISTRY.get("template:default", "json")) || { features: normalizeFeatures({}), limits: normalizeLimits({}), state: {}, keys: [] };
}
// הפעלת תהליך ההקמה ב-GitHub Actions
export async function dispatchProvision(env, slug) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) return { ok: false, error: "GITHUB_TOKEN / GITHUB_REPO לא מוגדרים במרכז הניהול" };
  const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/new-family.yml/dispatches`, {
    method: "POST",
    headers: { authorization: "Bearer " + env.GITHUB_TOKEN, accept: "application/vnd.github+json", "user-agent": "beit-notzetz-admin", "content-type": "application/json" },
    body: JSON.stringify({ ref: env.GITHUB_REF || "main", inputs: { slug } })
  });
  return r.status === 204 ? { ok: true } : { ok: false, error: "GitHub החזיר " + r.status + ": " + (await r.text()).slice(0, 200) };
}
