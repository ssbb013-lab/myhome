import { json, bad, getFamily, putFamily, publicFamily, normalizeFeatures, normalizeLimits, normalizeChildren } from "../../_lib.js";

export async function onRequestGet({ env, params }) {
  const f = await getFamily(env, params.slug);
  return f ? json({ family: publicFamily(f) }) : bad("לא נמצא", 404);
}

// PUT: עדכון שם, ילדים, פיצ'רים, מגבלות, מצב (פעילה/מושהית), הערות. נכנס לתוקף אצל המשפחה תוך כחצי דקה.
export async function onRequestPut({ request, env, params }) {
  const f = await getFamily(env, params.slug);
  if (!f) return bad("לא נמצא", 404);
  let p;
  try { p = await request.json(); } catch { return bad("בקשה לא תקינה"); }
  if (p.name !== undefined) { const n = String(p.name).trim().slice(0, 60); if (!n) return bad("חסר שם"); f.name = n; }
  if (p.children !== undefined) { const c = normalizeChildren(p.children, f.children); if (!c) return bad("צריך לפחות ילד אחד"); f.children = c; }
  if (p.features !== undefined) f.features = normalizeFeatures(p.features, f.features);
  if (p.limits !== undefined) f.limits = normalizeLimits(p.limits, f.limits);
  if (p.status !== undefined) {
    if (!["active", "paused"].includes(p.status)) return bad("מצב לא תקין");
    if (f.status === "provisioning" || f.status === "error") return bad("אי אפשר לשנות מצב לפני שההקמה הסתיימה");
    f.status = p.status;
  }
  if (p.notes !== undefined) f.notes = String(p.notes).slice(0, 500);
  await putFamily(env, f);
  return json({ family: publicFamily(f) });
}
