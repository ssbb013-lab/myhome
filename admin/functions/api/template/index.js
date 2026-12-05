import { json, bad, getTemplate, normalizeFeatures, normalizeLimits, FEATURES } from "../../_lib.js";

export async function onRequestGet({ env }) {
  const t = await getTemplate(env);
  return json({ template: { features: t.features, limits: t.limits, keys: Object.keys(t.state || {}), source: t.source || null, updatedAt: t.updatedAt || null }, featureNames: FEATURES, sourceD1: env.SOURCE_D1_ID || "" });
}

// PUT: features, limits, ואופציונלית state חדש (מתוך import)
export async function onRequestPut({ request, env, data }) {
  let p;
  try { p = await request.json(); } catch { return bad("בקשה לא תקינה"); }
  const t = await getTemplate(env);
  t.features = normalizeFeatures(p.features, t.features);
  t.limits = normalizeLimits(p.limits, t.limits);
  if (p.state !== undefined) {
    if (!p.state || typeof p.state !== "object" || Array.isArray(p.state)) return bad("תוכן טמפלייט לא תקין");
    const s = JSON.stringify(p.state);
    if (s.length > 900000) return bad("הטמפלייט גדול מדי", 413);
    t.state = scrubChildren(p.state);
    t.source = p.source || null;
  }
  t.updatedAt = new Date().toISOString();
  t.updatedBy = data.admin;
  await env.REGISTRY.put("template:default", JSON.stringify(t));
  return json({ ok: true, keys: Object.keys(t.state || {}) });
}

// בטמפלייט אין שיוך לילדים מסוימים: כל שדה בשם children מתאפס
function scrubChildren(v) {
  if (Array.isArray(v)) return v.map(scrubChildren);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = k === "children" ? [] : scrubChildren(x);
    return o;
  }
  return v;
}
