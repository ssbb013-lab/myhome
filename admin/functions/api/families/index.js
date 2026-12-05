import { json, bad, SLUG_RE, randomPassword, hashPassword, normalizeFeatures, normalizeLimits, normalizeChildren, publicFamily, getTemplate, putFamily, dispatchProvision } from "../../_lib.js";

// GET: רשימת המשפחות
export async function onRequestGet({ env }) {
  const out = [];
  let cursor;
  do {
    const page = await env.REGISTRY.list({ prefix: "family:", cursor });
    for (const k of page.keys) {
      const f = await env.REGISTRY.get(k.name, "json");
      if (f) out.push(publicFamily(f));
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  out.sort((a, b) => String(a.name).localeCompare(String(b.name), "he"));
  return json({ families: out });
}

// POST: משפחה חדשה. יוצר רשומה + סיסמה, ומפעיל את תהליך ההקמה
export async function onRequestPost({ request, env, data }) {
  let p;
  try { p = await request.json(); } catch { return bad("בקשה לא תקינה"); }
  const slug = String(p.slug || "").trim().toLowerCase();
  if (!SLUG_RE.test(slug)) return bad("מזהה לא תקין: 3-30 תווים, אותיות קטנות באנגלית, מספרים ומקף");
  if (["myhome", "admin", "www", "api"].includes(slug)) return bad("המזהה הזה שמור");
  if (await env.REGISTRY.get("family:" + slug)) return bad("כבר קיימת משפחה עם המזהה הזה", 409);
  const name = String(p.name || "").trim().slice(0, 60);
  if (!name) return bad("חסר שם משפחה");
  const children = normalizeChildren(p.children);
  if (!children) return bad("צריך לפחות ילד אחד");
  const username = String(p.username || slug).trim().slice(0, 100);
  const domain = String(p.domain || "").trim().toLowerCase();
  if (domain && domain !== "none" && !/^[a-z0-9.-]{4,120}$/.test(domain)) return bad("כתובת לא תקינה");
  const tpl = await getTemplate(env);
  const password = randomPassword();
  const family = {
    slug, name, children, username,
    features: normalizeFeatures(p.features, tpl.features),
    limits: normalizeLimits(p.limits, tpl.limits),
    status: "provisioning",
    domain: domain || `${slug}.myhome.helpsec.net`,
    auth: { username, ...(await hashPassword(password)) },
    createdAt: new Date().toISOString(),
    createdBy: data.admin,
    notes: String(p.notes || "").slice(0, 500)
  };
  if (p.applyTemplate !== false && tpl.state && Object.keys(tpl.state).length) family.seed = { state: tpl.state };
  delete family.username;
  await putFamily(env, family);
  const d = await dispatchProvision(env, slug);
  if (!d.ok) { family.status = "error"; family.provisionError = d.error; await putFamily(env, family); }
  return json({ family: publicFamily(family), password, provision: d }, 201);
}
