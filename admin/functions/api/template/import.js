import { json, bad } from "../../_lib.js";

// קורא את מצב המשחק של משפחה קיימת (למשל האתר המקורי) כדי לבחור ממנו מה ייכנס לטמפלייט.
// לא שומר כלום - רק מחזיר את המפתחות, עם המלצה מה להשאיר בחוץ (נתונים אישיים והיסטוריה).
const PERSONAL = /^(records|photos|kidPins|claims|pin|parentPin|bankedPoints|bankLedger|shopOrders|history|log|logs|completions|approvals)$|ledger|orders|records|photos|pins?$|claims|history|balances?$|transactions/i;

export async function onRequestPost({ request, env }) {
  let p;
  try { p = await request.json(); } catch { return bad("בקשה לא תקינה"); }
  const d1 = String(p.d1_id || env.SOURCE_D1_ID || "").trim();
  if (!/^[0-9a-f-]{36}$/.test(d1)) return bad("מזהה מסד נתונים (D1) לא תקין");
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID) return bad("CF_API_TOKEN / CF_ACCOUNT_ID לא מוגדרים במרכז הניהול", 503);
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/d1/database/${d1}/query`, {
    method: "POST",
    headers: { authorization: "Bearer " + env.CF_API_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ sql: "SELECT data FROM app_state WHERE id=1" })
  });
  const j = await r.json().catch(() => null);
  const raw = j?.result?.[0]?.results?.[0]?.data;
  if (!r.ok || !raw) return bad("לא הצלחתי לקרוא את מסד הנתונים: " + (j?.errors?.[0]?.message || r.status), 502);
  let state;
  try { state = JSON.parse(raw); } catch { return bad("מצב המשחק במסד אינו תקין", 502); }
  const keys = Object.entries(state).map(([key, v]) => ({
    key,
    type: Array.isArray(v) ? "list" : typeof v,
    count: Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : null,
    size: JSON.stringify(v ?? null).length,
    suggested: !PERSONAL.test(key)
  }));
  return json({ keys, state });
}
